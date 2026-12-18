/**
 * QUE Platform Control Plane — Wave 3 Tenants module.
 *
 * Server-paginated directory (fixes the plan-cell object-vs-array bug),
 * full tenant detail, and governed actions. Suspension / plan change go
 * through the Wave 2 atomic RPCs; while those migrations are unapplied
 * the action falls back to the legacy audited write and reports
 * `degraded: true` — it never silently pretends atomicity. Override and
 * onboarding writes require the Wave 3 migration and return an explicit
 * unavailable error until it is applied. Reads use the service client
 * only after assertSuperAdmin; every id is verified to exist.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import { ilikePattern, pageRange, paginatedResult } from "@/lib/control-plane/pagination";
import {
  isMissingSchemaError,
  measureSection,
  normalizeSubscription,
  tenantDirectoryInput,
  unavailableReason,
  unwrap,
  unwrapCount,
} from "@/lib/control-plane/wave3-shared";

type AnyClient = {
  from: (t: string) => never;
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
};

interface MemberRow {
  id: string;
  user_id: string;
  role: string;
  manager_scope: string | null;
  manager_location_id: string | null;
  created_at: string;
}

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const listTenantsDirectory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => tenantDirectoryInput.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    let q = db
      .from("companies")
      .select(
        "id, name, slug, owner_id, is_suspended, suspended_reason, is_published, timezone, created_at, subscriptions(id, plan_id, status, trial_ends_at, plans(code, name))",
        { count: "exact" },
      )
      .order("created_at", { ascending: false });
    const pattern = ilikePattern(data.search);
    if (pattern) q = q.or(`name.ilike.${pattern},slug.ilike.${pattern}`);
    if (data.status === "suspended") q = q.eq("is_suspended", true);
    if (data.status === "active") q = q.eq("is_suspended", false);
    if (data.status === "published") q = q.eq("is_published", true);
    if (data.status === "unpublished") q = q.eq("is_published", false);
    if (data.planId) {
      const subs = unwrap(
        await db.from("subscriptions").select("company_id").eq("plan_id", data.planId).limit(10000),
      );
      const ids = subs.map((s) => s.company_id);
      if (ids.length === 0) return paginatedResult([], 0, data);
      q = q.in("id", ids);
    }
    const { from, to } = pageRange(data);
    const { data: rows, count, error } = await q.range(from, to);
    if (error) throw new Response(error.message, { status: 500 });
    const mapped = (rows ?? []).map((t) => {
      const sub = normalizeSubscription(t.subscriptions as never) as {
        id: string;
        plan_id: string;
        status: string;
        trial_ends_at: string | null;
        plans: { code: string; name: string } | { code: string; name: string }[] | null;
      } | null;
      const plan = sub
        ? (normalizeSubscription(sub.plans as never) as { code: string; name: string } | null)
        : null;
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        ownerId: t.owner_id,
        isSuspended: t.is_suspended,
        suspendedReason: t.suspended_reason,
        isPublished: t.is_published,
        timezone: t.timezone,
        createdAt: t.created_at,
        subscription: sub
          ? {
              id: sub.id,
              planId: sub.plan_id,
              status: sub.status,
              trialEndsAt: sub.trial_ends_at,
              planCode: plan?.code ?? null,
              planName: plan?.name ?? null,
            }
          : null,
      };
    });
    return paginatedResult(mapped, count ?? mapped.length, data);
  });

export const getTenantDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const id = data.companyId;
    const company = unwrap(
      await db
        .from("companies")
        .select(
          "id, owner_id, slug, name, tagline, email, phone, address, is_published, timezone, default_currency, is_suspended, suspended_at, suspended_reason, notify_email_enabled, notify_from_email, notify_from_name, payments_enabled, kyc_status, quota_locked_at, custom_domain, custom_domain_status, created_at, updated_at",
        )
        .eq("id", id)
        .maybeSingle(),
    );
    if (!company) throw new Response("Tenant not found", { status: 404 });

    const [locations, staff, invitations, subscription, recentBookings, counts] = await Promise.all(
      [
        db
          .from("locations")
          .select("id, name, timezone, is_active")
          .eq("company_id", id)
          .order("sort_order")
          .then(unwrap),
        db
          .from("staff_members")
          .select("id, user_id, display_name, title, location_id, is_active")
          .eq("company_id", id)
          .order("sort_order")
          .then(unwrap),
        db
          .from("invite_tokens")
          .select("id, email, role, consumed, revoked, expires_at, created_at")
          .eq("company_id", id)
          .order("created_at", { ascending: false })
          .limit(50)
          .then(unwrap),
        db.from("subscriptions").select("*").eq("company_id", id).maybeSingle().then(unwrap),
        db
          .from("bookings")
          .select("id, customer_name, status, scheduled_at, created_at")
          .eq("company_id", id)
          .order("created_at", { ascending: false })
          .limit(10)
          .then(unwrap),
        Promise.all([
          db
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .eq("company_id", id)
            .then((r) => unwrapCount(r as never)),
          db
            .from("services")
            .select("id", { count: "exact", head: true })
            .eq("company_id", id)
            .then((r) => unwrapCount(r as never)),
          db
            .from("customer_accounts")
            .select("id", { count: "exact", head: true })
            .eq("company_id", id)
            .then((r) => unwrapCount(r as never)),
          db
            .from("platform_errors")
            .select("id", { count: "exact", head: true })
            .eq("company_id", id)
            .gte("occurred_at", new Date(Date.now() - 7 * 864e5).toISOString())
            .then((r) => unwrapCount(r as never)),
          db
            .from("tenant_tickets")
            .select("id", { count: "exact", head: true })
            .eq("company_id", id)
            .not("status", "in", '("closed","resolved")')
            .then((r) => unwrapCount(r as never)),
          db
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("company_id", id)
            .eq("channel", "email")
            .eq("status", "failed")
            .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString())
            .then((r) => unwrapCount(r as never)),
        ]),
      ],
    );
    const memberRows = unwrap(
      await (
        db.from("company_members") as never as {
          select: (s: string) => {
            eq: (
              c: string,
              v: string,
            ) => Promise<{ data: MemberRow[] | null; error: { message: string } | null }>;
          };
        }
      )
        .select("id, user_id, role, manager_scope, manager_location_id, created_at")
        .eq("company_id", id),
    ) as MemberRow[];

    const plan = subscription
      ? unwrap(
          await db
            .from("plans")
            .select(
              "id, code, name, price_cents, currency, billing_interval, trial_days, max_staff, max_bookings_per_month, max_locations, max_customers",
            )
            .eq("id", subscription.plan_id)
            .maybeSingle(),
        )
      : null;
    const audit = unwrap(
      await db
        .from("audit_log")
        .select("id, actor_id, action, created_at")
        .or(`target_id.eq.${id},metadata->>company_id.eq.${id}`)
        .order("created_at", { ascending: false })
        .limit(15),
    );
    const overridesSection = await measureSection("Entitlement overrides", async () => {
      const res = await (
        db as unknown as {
          from: (t: string) => {
            select: (s: string) => {
              eq: (
                c: string,
                v: string,
              ) => {
                order: (
                  c: string,
                  o: object,
                ) => Promise<{
                  data: unknown[] | null;
                  error: { code?: string; message: string } | null;
                }>;
              };
            };
          };
        }
      )
        .from("tenant_entitlement_overrides")
        .select("id, kind, justification, expires_at, revoked_at, revoke_reason, created_at")
        .eq("company_id", id)
        .order("created_at", { ascending: false });
      return unwrap(res as never) as {
        id: string;
        kind: string;
        justification: string;
        expires_at: string | null;
        revoked_at: string | null;
        revoke_reason: string | null;
        created_at: string;
      }[];
    });
    const onboardingSection = await measureSection("Onboarding record", async () => {
      const res = await (
        db as unknown as {
          from: (t: string) => {
            select: (s: string) => {
              eq: (
                c: string,
                v: string,
              ) => {
                maybeSingle: () => Promise<{
                  data: unknown;
                  error: { code?: string; message: string } | null;
                }>;
              };
            };
          };
        }
      )
        .from("tenant_onboarding_records")
        .select("id, status, notes, completed_at, updated_at")
        .eq("company_id", id)
        .maybeSingle();
      return unwrap(res as never) as {
        id: string;
        status: string;
        notes: string | null;
        completed_at: string | null;
        updated_at: string;
      } | null;
    });
    const subscriptionEvents = await measureSection("Subscription history", async () =>
      unwrap(
        await db
          .from("subscription_events")
          .select("id, event, from_status, to_status, reason, created_at")
          .eq("company_id", id)
          .order("created_at", { ascending: false })
          .limit(15),
      ),
    );
    const planVersion = subscription?.plan_version_id
      ? await measureSection("Plan version", async () =>
          unwrap(
            await db
              .from("plan_versions")
              .select("id, version, price_cents, currency, billing_interval, effective_from")
              .eq("id", subscription.plan_version_id as string)
              .maybeSingle(),
          ),
        )
      : null;

    return {
      company,
      ownerId: company.owner_id,
      locations,
      members: memberRows,
      staffProfiles: staff,
      invitations: invitations.map((i) => ({
        ...i,
        state: i.consumed
          ? "consumed"
          : i.revoked
            ? "revoked"
            : new Date(i.expires_at as string) < new Date()
              ? "expired"
              : "pending",
      })),
      subscription,
      plan,
      planVersion,
      subscriptionEvents,
      overrides: overridesSection,
      onboarding: onboardingSection,
      readiness: {
        hasService: counts[1] > 0,
        hasStaff: staff.length > 0,
        hasLocation: locations.length > 0,
        isPublished: company.is_published,
      },
      operational: {
        bookingsTotal: counts[0],
        servicesTotal: counts[1],
        customersTotal: counts[2],
        errors7d: counts[3],
        supportOpen: counts[4],
        emailFailures7d: counts[5],
        recentBookings,
      },
      auditRecent: audit,
    };
  });

export const adminSetTenantSuspension = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        suspended: z.boolean(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const rpc = await (context.supabase as unknown as AnyClient).rpc(
      "admin_set_tenant_suspension",
      {
        _company_id: data.companyId,
        _suspended: data.suspended,
        _reason: data.reason,
      },
    );
    if (!rpc.error) return { ok: true as const, via: "rpc" as const, degraded: false };
    if (!isMissingSchemaError(rpc.error)) throw new Response(rpc.error.message, { status: 500 });
    // Wave 2 migration unapplied: legacy audited write, honestly degraded.
    const db = await adminDb();
    const existing = unwrap(
      await db.from("companies").select("id").eq("id", data.companyId).maybeSingle(),
    );
    if (!existing) throw new Response("Tenant not found", { status: 404 });
    const { error } = await db
      .from("companies")
      .update({
        is_suspended: data.suspended,
        suspended_at: data.suspended ? new Date().toISOString() : null,
        suspended_reason: data.suspended ? data.reason : null,
      })
      .eq("id", data.companyId);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: data.suspended ? "tenant.suspend" : "tenant.unsuspend",
      targetType: "company",
      targetId: data.companyId,
      metadata: { company_id: data.companyId, reason: data.reason, via: "legacy-fallback" },
    });
    return { ok: true as const, via: "legacy-fallback" as const, degraded: true };
  });

export const adminSetTenantPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        planId: z.string().uuid(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const rpc = await (context.supabase as unknown as AnyClient).rpc("admin_set_tenant_plan", {
      _company_id: data.companyId,
      _plan_id: data.planId,
      _reason: data.reason,
    });
    if (!rpc.error) return { ok: true as const, via: "rpc" as const, degraded: false };
    if (!isMissingSchemaError(rpc.error)) throw new Response(rpc.error.message, { status: 500 });
    const db = await adminDb();
    const [company, plan] = await Promise.all([
      db.from("companies").select("id").eq("id", data.companyId).maybeSingle().then(unwrap),
      db.from("plans").select("id").eq("id", data.planId).maybeSingle().then(unwrap),
    ]);
    if (!company) throw new Response("Tenant not found", { status: 404 });
    if (!plan) throw new Response("Plan not found", { status: 404 });
    const { error } = await db
      .from("subscriptions")
      .upsert(
        { company_id: data.companyId, plan_id: data.planId, status: "active" },
        { onConflict: "company_id" },
      );
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "tenant.plan_change",
      targetType: "company",
      targetId: data.companyId,
      metadata: {
        company_id: data.companyId,
        plan_id: data.planId,
        reason: data.reason,
        via: "legacy-fallback",
      },
    });
    return { ok: true as const, via: "legacy-fallback" as const, degraded: true };
  });

export const adminUpdateTenantInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        name: z.string().trim().min(1).max(120).optional(),
        email: z.string().trim().email().max(254).nullable().optional(),
        phone: z.string().trim().max(40).nullable().optional(),
        timezone: z.string().trim().min(1).max(64).optional(),
        isPublished: z.boolean().optional(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const before = unwrap(
      await db
        .from("companies")
        .select("id, name, email, phone, timezone, is_published")
        .eq("id", data.companyId)
        .maybeSingle(),
    );
    if (!before) throw new Response("Tenant not found", { status: 404 });
    const patch: Record<string, unknown> = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.email !== undefined) patch.email = data.email;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.timezone !== undefined) patch.timezone = data.timezone;
    if (data.isPublished !== undefined) patch.is_published = data.isPublished;
    if (Object.keys(patch).length === 0) throw new Response("Nothing to update", { status: 400 });
    const { error } = await db
      .from("companies")
      .update(patch as never)
      .eq("id", data.companyId);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "tenant.info_update",
      targetType: "company",
      targetId: data.companyId,
      metadata: { company_id: data.companyId, reason: data.reason, before, after: patch },
    });
    return { ok: true as const };
  });

async function rpcOrUnavailable(
  context: { supabase: unknown },
  fn: string,
  args: Record<string, unknown>,
  what: string,
) {
  const rpc = await (context.supabase as AnyClient).rpc(fn, args);
  if (!rpc.error) return (rpc.data ?? {}) as Record<string, string | null>;
  if (isMissingSchemaError(rpc.error)) {
    throw new Response(unavailableReason(rpc.error, what), { status: 503 });
  }
  throw new Response(rpc.error.message, { status: 500 });
}

export const adminGrantEntitlementOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        kind: z.enum(["trial_extension", "quota", "feature", "price", "other"]),
        value: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
        justification: z.string().trim().min(3).max(2000),
        expiresAt: z.string().datetime().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const result = await rpcOrUnavailable(
      context,
      "admin_grant_entitlement_override",
      {
        _company_id: data.companyId,
        _kind: data.kind,
        _value: data.value,
        _justification: data.justification,
        _expires_at: data.expiresAt ?? null,
      },
      "Entitlement overrides",
    );
    return { ok: true as const, result };
  });

export const adminRevokeEntitlementOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ overrideId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const result = await rpcOrUnavailable(
      context,
      "admin_revoke_entitlement_override",
      {
        _override_id: data.overrideId,
        _reason: data.reason,
      },
      "Entitlement overrides",
    );
    return { ok: true as const, result };
  });

export const adminUpsertTenantOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        status: z.enum(["not_started", "in_progress", "blocked", "complete"]),
        checklist: z.record(z.string(), z.boolean()).default({}),
        notes: z.string().trim().max(4000).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const result = await rpcOrUnavailable(
      context,
      "admin_upsert_tenant_onboarding",
      {
        _company_id: data.companyId,
        _status: data.status,
        _checklist: data.checklist,
        _notes: data.notes ?? null,
      },
      "Onboarding records",
    );
    return { ok: true as const, result };
  });

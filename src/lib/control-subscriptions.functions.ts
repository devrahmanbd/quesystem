/**
 * QUE Platform Control Plane — Wave 4 Subscriptions & Billing.
 *
 * Directory + detail + manual beta operations. Status changes go
 * through the Wave 2 atomic RPC admin_set_subscription_status
 * (mutation + subscription_events + audit in one transaction); while
 * the migration is unapplied the action falls back to an audited
 * legacy write and reports degraded:true. Manual grants are labelled
 * manual — no provider confirms them, and invoices are truthfully
 * unavailable until a billing provider is connected.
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
  sectionUnavailable,
  unwrap,
} from "@/lib/control-plane/wave3-shared";
import {
  subscriptionActionGuard,
  subscriptionActionInput,
  subscriptionActionStatus,
  subscriptionDirectoryInput,
  subscriptionSource,
} from "@/lib/control-plane/wave4-shared";

type AnyClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
};

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const SUB_SELECT =
  "id, company_id, plan_id, status, current_period_start, current_period_end, trial_ends_at, cancel_at_period_end, stripe_subscription_id, stripe_customer_id, plan_version_id, price_cents_snapshot, currency_snapshot, billing_interval_snapshot, created_at, updated_at, companies(id, name, slug, is_suspended), plans(id, code, name, price_cents, currency, billing_interval)";

function mapSub(row: Record<string, unknown>) {
  const company = normalizeSubscription(row.companies as never) as {
    id: string;
    name: string;
    slug: string;
    is_suspended: boolean;
  } | null;
  const plan = normalizeSubscription(row.plans as never) as {
    id: string;
    code: string;
    name: string;
    price_cents: number;
    currency: string;
    billing_interval: string;
  } | null;
  const source = subscriptionSource(row as never);
  return {
    id: row.id as string,
    companyId: row.company_id as string,
    companyName: company?.name ?? null,
    companySlug: company?.slug ?? null,
    companySuspended: company?.is_suspended ?? null,
    planId: row.plan_id as string,
    planCode: plan?.code ?? null,
    planName: plan?.name ?? null,
    planCurrentPriceCents: plan?.price_cents ?? null,
    planCurrentCurrency: plan?.currency ?? null,
    status: row.status as string,
    currentPeriodStart: row.current_period_start as string | null,
    currentPeriodEnd: row.current_period_end as string | null,
    trialEndsAt: row.trial_ends_at as string | null,
    cancelAtPeriodEnd: row.cancel_at_period_end as boolean,
    planVersionId: (row.plan_version_id as string | null) ?? null,
    priceCentsSnapshot: (row.price_cents_snapshot as number | null) ?? null,
    currencySnapshot: (row.currency_snapshot as string | null) ?? null,
    billingIntervalSnapshot: (row.billing_interval_snapshot as string | null) ?? null,
    source,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export const listSubscriptionsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => subscriptionDirectoryInput.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    let companyIds: string[] | null = null;
    const pattern = ilikePattern(data.search);
    if (pattern) {
      const companies = unwrap(
        await db
          .from("companies")
          .select("id")
          .or(`name.ilike.${pattern},slug.ilike.${pattern}`)
          .limit(500),
      );
      companyIds = companies.map((c) => c.id);
      if (companyIds.length === 0)
        return { ...paginatedResult([], 0, data), snapshotColumnsAvailable: true };
    }
    let q = db
      .from("subscriptions")
      .select(SUB_SELECT, { count: "exact" })
      .order("created_at", { ascending: false });
    if (data.status !== "all") q = q.eq("status", data.status);
    if (data.planId) q = q.eq("plan_id", data.planId);
    if (companyIds) q = q.in("company_id", companyIds);
    const { from, to } = pageRange(data);
    const { data: rows, count, error } = await q.range(from, to);
    if (error) {
      // Snapshot columns arrive with the Wave 2 migration; before it is
      // applied, read the legacy column set and say so.
      if (isMissingSchemaError(error) || /snapshot|plan_version/.test(error.message)) {
        let legacy = db
          .from("subscriptions")
          .select(
            "id, company_id, plan_id, status, current_period_start, current_period_end, trial_ends_at, cancel_at_period_end, stripe_subscription_id, stripe_customer_id, created_at, updated_at, companies(id, name, slug, is_suspended), plans(id, code, name, price_cents, currency, billing_interval)",
            { count: "exact" },
          )
          .order("created_at", { ascending: false });
        if (data.status !== "all") legacy = legacy.eq("status", data.status);
        if (data.planId) legacy = legacy.eq("plan_id", data.planId);
        if (companyIds) legacy = legacy.in("company_id", companyIds);
        const r = await legacy.range(from, to);
        if (r.error) throw new Response(r.error.message, { status: 500 });
        return {
          ...paginatedResult(
            (r.data ?? []).map((row) => mapSub(row as unknown as Record<string, unknown>)),
            r.count ?? 0,
            data,
          ),
          snapshotColumnsAvailable: false,
        };
      }
      throw new Response(error.message, { status: 500 });
    }
    return {
      ...paginatedResult(
        (rows ?? []).map((row) => mapSub(row as unknown as Record<string, unknown>)),
        count ?? 0,
        data,
      ),
      snapshotColumnsAvailable: true,
    };
  });

export const getSubscriptionDetailAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ subscriptionId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const row = unwrap(
      await db.from("subscriptions").select(SUB_SELECT).eq("id", data.subscriptionId).maybeSingle(),
    ) as unknown as Record<string, unknown> | null;
    if (!row) throw new Response("Subscription not found", { status: 404 });
    const sub = mapSub(row);
    const events = await measureSection("Subscription events", async () =>
      unwrap(
        await db
          .from("subscription_events")
          .select("*")
          .eq("subscription_id", data.subscriptionId)
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    );
    const version = sub.planVersionId
      ? await measureSection("Plan version", async () =>
          unwrap(
            await db.from("plan_versions").select("*").eq("id", sub.planVersionId!).maybeSingle(),
          ),
        )
      : sectionUnavailable<
          | import("@/integrations/supabase/types").Database["public"]["Tables"]["plan_versions"]["Row"]
          | null
        >(
          "No plan version snapshot recorded for this subscription (pre-versioning or manual grant).",
        );
    return {
      subscription: sub,
      events,
      version,
      invoices: sectionUnavailable<string>(
        "Invoices unavailable: no billing provider is connected (Stripe parked). Manual beta access produces no invoice.",
      ),
    };
  });

export const adminSubscriptionAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => subscriptionActionInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const guard = subscriptionActionGuard(data);
    if (guard) throw new Response(guard, { status: 400 });
    const db = await adminDb();
    const before = unwrap(
      await db
        .from("subscriptions")
        .select(
          "id, company_id, plan_id, status, trial_ends_at, current_period_end, cancel_at_period_end, stripe_subscription_id",
        )
        .eq("id", data.subscriptionId)
        .maybeSingle(),
    );
    if (!before) throw new Response("Subscription not found", { status: 404 });

    // Plan override goes through the tenant-plan RPC (snapshot + event).
    if (data.action === "plan_override") {
      const rpc = await (context.supabase as unknown as AnyClient).rpc("admin_set_tenant_plan", {
        _company_id: before.company_id,
        _plan_id: data.planId,
        _reason: data.reason,
      });
      if (!rpc.error) return { ok: true as const, via: "rpc" as const, degraded: false };
      if (!isMissingSchemaError(rpc.error)) throw new Response(rpc.error.message, { status: 500 });
      const { error } = await db
        .from("subscriptions")
        .update({ plan_id: data.planId!, status: "active" })
        .eq("id", data.subscriptionId);
      if (error) throw new Response(error.message, { status: 500 });
      await recordAdminAudit(db, {
        actorId: context.userId,
        action: "subscription.plan_override",
        targetType: "subscription",
        targetId: data.subscriptionId,
        metadata: {
          company_id: before.company_id,
          reason: data.reason,
          before: { plan_id: before.plan_id, status: before.status },
          after: { plan_id: data.planId, status: "active" },
          via: "legacy-fallback",
          manual: true,
        },
      });
      return { ok: true as const, via: "legacy-fallback" as const, degraded: true };
    }

    const targetStatus = subscriptionActionStatus(data.action) ?? before.status;
    const trialEndsAt =
      data.action === "grant_trial" ||
      data.action === "extend_trial" ||
      data.action === "complimentary"
        ? (data.trialEndsAt ?? null)
        : null;
    const periodEnd =
      data.action === "complimentary" || data.action === "change_expiry"
        ? (data.currentPeriodEnd ?? data.trialEndsAt ?? null)
        : null;
    const cancelAtPeriodEnd = data.action === "cancel_at_period_end" ? true : null;

    const rpc = await (context.supabase as unknown as AnyClient).rpc(
      "admin_set_subscription_status",
      {
        _subscription_id: data.subscriptionId,
        _status: data.action === "cancel_at_period_end" ? before.status : targetStatus,
        _reason: data.reason,
        _cancel_at_period_end: cancelAtPeriodEnd,
        _trial_ends_at: trialEndsAt,
        _current_period_end: periodEnd,
      },
    );
    if (!rpc.error) {
      // The RPC audits status_change; record the specific manual action too.
      await recordAdminAudit(db, {
        actorId: context.userId,
        action: `subscription.${data.action}`,
        targetType: "subscription",
        targetId: data.subscriptionId,
        metadata: {
          company_id: before.company_id,
          reason: data.reason,
          before: {
            status: before.status,
            trial_ends_at: before.trial_ends_at,
            current_period_end: before.current_period_end,
          },
          after: {
            status: targetStatus,
            trial_ends_at: trialEndsAt,
            current_period_end: periodEnd,
          },
          manual: !before.stripe_subscription_id,
          via: "rpc",
        },
      });
      return { ok: true as const, via: "rpc" as const, degraded: false };
    }
    if (!isMissingSchemaError(rpc.error)) throw new Response(rpc.error.message, { status: 500 });

    const patch: Record<string, unknown> = {
      status: data.action === "cancel_at_period_end" ? before.status : targetStatus,
    };
    if (cancelAtPeriodEnd !== null) patch.cancel_at_period_end = cancelAtPeriodEnd;
    if (trialEndsAt) patch.trial_ends_at = trialEndsAt;
    if (periodEnd) patch.current_period_end = periodEnd;
    const { error } = await db
      .from("subscriptions")
      .update(patch as never)
      .eq("id", data.subscriptionId);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: `subscription.${data.action}`,
      targetType: "subscription",
      targetId: data.subscriptionId,
      metadata: {
        company_id: before.company_id,
        reason: data.reason,
        before: {
          status: before.status,
          trial_ends_at: before.trial_ends_at,
          current_period_end: before.current_period_end,
        },
        after: patch,
        manual: !before.stripe_subscription_id,
        via: "legacy-fallback",
      },
    });
    return { ok: true as const, via: "legacy-fallback" as const, degraded: true };
  });

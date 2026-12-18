/**
 * QUE Platform Control Plane — Wave 4 Plans & Entitlements.
 *
 * Create/edit/activate/deactivate/archive plans with versioned pricing:
 * a pricing-terms change (price/currency/interval/trial) closes the open
 * plan_versions row and opens a new one; existing subscriptions keep
 * their price snapshot (grandfathered) and are counted in the audit +
 * version history. Referenced plans archive, never hard-delete. While
 * the Wave 2 migration is unapplied, versioning reports degraded
 * honestly instead of pretending history was recorded.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import {
  isMissingSchemaError,
  measureSection,
  unwrap,
} from "@/lib/control-plane/wave3-shared";
import {
  PLAN_QUOTA_FIELDS,
  isPricingChange,
  planDeleteDecision,
  planInputSchema,
  pricingChangeGuard,
} from "@/lib/control-plane/wave4-shared";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type Db = Awaited<ReturnType<typeof adminDb>>;

async function subscriptionCounts(db: Db) {
  const rows = unwrap(await db.from("subscriptions").select("plan_id, status").limit(10000));
  const counts = new Map<string, { total: number; active: number }>();
  for (const r of rows) {
    const c = counts.get(r.plan_id) ?? { total: 0, active: 0 };
    c.total += 1;
    if (["active", "trialing", "past_due"].includes(r.status)) c.active += 1;
    counts.set(r.plan_id, c);
  }
  return counts;
}

export const listPlansAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const plans = unwrap(await db.from("plans").select("*").order("sort_order"));
    const counts = await subscriptionCounts(db);
    const versions = await measureSection("Plan version history", async () =>
      unwrap(
        await db
          .from("plan_versions")
          .select("*")
          .order("effective_from", { ascending: false })
          .limit(200),
      ),
    );
    return {
      plans: plans.map((p) => ({
        ...p,
        subscriptionCount: counts.get(p.id)?.total ?? 0,
        activeSubscriptionCount: counts.get(p.id)?.active ?? 0,
      })),
      versions,
    };
  });

export const listPlanVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ planId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    return measureSection("Plan version history", async () =>
      unwrap(
        await db
          .from("plan_versions")
          .select("*")
          .eq("plan_id", data.planId)
          .order("version", { ascending: false }),
      ),
    );
  });

/** Open a new plan version; returns degraded note when table absent. */
async function writePlanVersion(
  db: Db,
  input: {
    planId: string;
    actorId: string;
    priceCents: number;
    currency: string;
    billingInterval: string;
    trialDays: number;
    features: Record<string, unknown>;
    quotas: Record<string, unknown>;
  },
): Promise<{ versioned: boolean; version: number | null; detail?: string }> {
  const existing = await db
    .from("plan_versions")
    .select("id, version")
    .eq("plan_id", input.planId)
    .order("version", { ascending: false })
    .limit(1);
  if (existing.error) {
    if (isMissingSchemaError(existing.error))
      return {
        versioned: false,
        version: null,
        detail:
          "plan_versions table not applied yet: pricing change applied to the plan row and audited, but no version snapshot could be recorded.",
      };
    throw new Response(existing.error.message, { status: 500 });
  }
  const nextVersion = (existing.data?.[0]?.version ?? 0) + 1;
  const now = new Date().toISOString();
  const close = await db
    .from("plan_versions")
    .update({ effective_to: now })
    .eq("plan_id", input.planId)
    .is("effective_to", null);
  if (close.error) throw new Response(close.error.message, { status: 500 });
  const insert = await db.from("plan_versions").insert({
    plan_id: input.planId,
    version: nextVersion,
    price_cents: input.priceCents,
    currency: input.currency.toUpperCase(),
    billing_interval: input.billingInterval,
    trial_days: input.trialDays,
    features: input.features as never,
    quotas: input.quotas as never,
    effective_from: now,
    created_by: input.actorId,
  });
  if (insert.error) throw new Response(insert.error.message, { status: 500 });
  return { versioned: true, version: nextVersion };
}

export const upsertPlanAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => planInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const { reason, confirmPricingChange, ...planFields } = data;

    let before: {
      price_cents: number;
      currency: string;
      billing_interval: string;
      trial_days: number | null;
    } | null = null;
    let affected = 0;
    if (data.id) {
      before = unwrap(
        await db
          .from("plans")
          .select("price_cents, currency, billing_interval, trial_days")
          .eq("id", data.id)
          .maybeSingle(),
      );
      if (!before) throw new Response("Plan not found", { status: 404 });
      const counts = await subscriptionCounts(db);
      affected = counts.get(data.id)?.active ?? 0;
    }
    const pricingChanged = before
      ? isPricingChange(before, {
          price_cents: data.price_cents,
          currency: data.currency,
          billing_interval: data.billing_interval,
          trial_days: data.trial_days,
        })
      : false;
    const guard = pricingChangeGuard({
      isNewPlan: !data.id,
      pricingChanged,
      reason,
      confirmed: confirmPricingChange,
    });
    if (guard) throw new Response(guard, { status: 400 });

    const q = data.id
      ? db.from("plans").update(planFields).eq("id", data.id).select().single()
      : db.from("plans").insert(planFields).select().single();
    const { data: saved, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });

    let versioning: { versioned: boolean; version: number | null; detail?: string } = {
      versioned: false,
      version: null,
    };
    if (!data.id || pricingChanged) {
      const quotas: Record<string, unknown> = {};
      for (const f of PLAN_QUOTA_FIELDS) {
        if (f in saved) quotas[f] = (saved as Record<string, unknown>)[f];
      }
      quotas.allow_remove_branding = saved.allow_remove_branding;
      quotas.allow_custom_domain = saved.allow_custom_domain;
      quotas.allow_white_label = saved.allow_white_label;
      quotas.allow_priority_support = saved.allow_priority_support;
      versioning = await writePlanVersion(db, {
        planId: saved.id,
        actorId: context.userId,
        priceCents: saved.price_cents,
        currency: saved.currency,
        billingInterval: saved.billing_interval,
        trialDays: saved.trial_days ?? 0,
        features: (saved.features ?? {}) as Record<string, unknown>,
        quotas,
      });
    }

    await recordAdminAudit(db, {
      actorId: context.userId,
      action: data.id ? "plan.update" : "plan.create",
      targetType: "plan",
      targetId: saved.id,
      metadata: {
        code: saved.code,
        pricing_changed: pricingChanged,
        reason: reason ?? null,
        affected_active_subscriptions: affected,
        grandfathered: pricingChanged ? affected : 0,
        version: versioning.version,
        versioned: versioning.versioned,
        before_pricing: before,
        after_pricing: {
          price_cents: saved.price_cents,
          currency: saved.currency,
          billing_interval: saved.billing_interval,
          trial_days: saved.trial_days,
        },
      },
    });
    return { plan: saved, pricingChanged, affected, versioning };
  });

export const setPlanAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        planId: z.string().uuid(),
        action: z.enum(["activate", "deactivate", "archive"]),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const plan = unwrap(
      await db.from("plans").select("id, code, is_active").eq("id", data.planId).maybeSingle(),
    );
    if (!plan) throw new Response("Plan not found", { status: 404 });
    const isActive = data.action === "activate";
    const { error } = await db.from("plans").update({ is_active: isActive }).eq("id", data.planId);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action:
        data.action === "activate"
          ? "plan.activate"
          : data.action === "archive"
            ? "plan.archive"
            : "plan.deactivate",
      targetType: "plan",
      targetId: data.planId,
      metadata: { code: plan.code, reason: data.reason, was_active: plan.is_active },
    });
    return { ok: true as const, isActive };
  });

export const deletePlanAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ planId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const plan = unwrap(
      await db.from("plans").select("id, code").eq("id", data.planId).maybeSingle(),
    );
    if (!plan) throw new Response("Plan not found", { status: 404 });
    const counts = await subscriptionCounts(db);
    const versions = await measureSection("Plan versions", async () => {
      const r = await db
        .from("plan_versions")
        .select("id", { count: "exact", head: true })
        .eq("plan_id", data.planId);
      if (r.error) throw r.error;
      return r.count ?? 0;
    });
    const decision = planDeleteDecision({
      subscriptionCount: counts.get(data.planId)?.total ?? 0,
      versionCount: versions.state === "unavailable" ? null : versions.data,
    });
    if (decision.action === "archive") {
      const { error } = await db.from("plans").update({ is_active: false }).eq("id", data.planId);
      if (error) throw new Response(error.message, { status: 500 });
      await recordAdminAudit(db, {
        actorId: context.userId,
        action: "plan.archive",
        targetType: "plan",
        targetId: data.planId,
        metadata: { code: plan.code, reason: data.reason, delete_refused: decision.reason },
      });
      return { ok: true as const, action: "archived" as const, detail: decision.reason };
    }
    const { error } = await db.from("plans").delete().eq("id", data.planId);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "plan.delete",
      targetType: "plan",
      targetId: data.planId,
      metadata: { code: plan.code, reason: data.reason },
    });
    return { ok: true as const, action: "deleted" as const, detail: decision.reason };
  });

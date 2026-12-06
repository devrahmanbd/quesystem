import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";
import { requireCompanyAccess } from "./company-access";
import { COUNT_QUERY, LIMIT_COLUMN, type QuotaKey } from "./quota-shared";
import type { SupabaseClient } from "@supabase/supabase-js";
export type { QuotaKey };

export const getCompanyQuotaUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // COUNT_QUERY tables are dynamic; the typed client cannot express
    // a column filter over a union of tables, so these count queries
    // use the unparameterized client.
    const dynSupabase: SupabaseClient = supabase;
    await requireCompanyAccess(supabase, context.userId, data.companyId);
    // Resolve plan via subscription -> plan
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("plan_id, plans(*)")
      .eq("company_id", data.companyId)
      .maybeSingle();
    interface PlanLimits {
      name?: string | null;
      [key: string]: unknown;
    }
    const plan: PlanLimits | null = sub?.plans ?? null;

    const usage: Record<string, number> = {};
    const limits: Record<string, number | null> = {};
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    for (const [k, cfg] of Object.entries(COUNT_QUERY)) {
      let q = dynSupabase
        .from(cfg.table)
        .select("id", { count: "exact", head: true })
        .eq("company_id", data.companyId);
      if (cfg.scope === "monthly") q = q.gte("created_at", monthStart.toISOString());
      const { count } = await q;
      usage[k] = count ?? 0;
      const limitValue = plan?.[LIMIT_COLUMN[k as QuotaKey]];
      limits[k] = typeof limitValue === "number" ? limitValue : null;
    }
    return { usage, limits, plan_name: plan?.name ?? "Free" };
  });

export const assertQuota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; key: QuotaKey }) =>
    z.object({ companyId: z.string().uuid(), key: z.string() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const cfg = COUNT_QUERY[data.key as QuotaKey];
    if (!cfg) return { ok: true };
    const { supabase } = context;
    // COUNT_QUERY tables are dynamic; the typed client cannot express
    // a column filter over a union of tables, so these count queries
    // use the unparameterized client.
    const dynSupabase: SupabaseClient = supabase;
    await requireCompanyAccess(supabase, context.userId, data.companyId);
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("plan_id, plans(*)")
      .eq("company_id", data.companyId)
      .maybeSingle();
    interface PlanLimits {
      name?: string | null;
      [key: string]: unknown;
    }
    const plan: PlanLimits | null = sub?.plans ?? null;
    const limitRaw = plan?.[LIMIT_COLUMN[data.key as QuotaKey]];
    const limit = typeof limitRaw === "number" ? limitRaw : null;
    if (limit == null) return { ok: true };
    let q = dynSupabase
      .from(cfg.table)
      .select("id", { count: "exact", head: true })
      .eq("company_id", data.companyId);
    if (cfg.scope === "monthly") {
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      q = q.gte("created_at", monthStart.toISOString());
    }
    const { count } = await q;
    if ((count ?? 0) >= limit) {
      throw new Error(
        `Plan limit reached for ${data.key}: ${count}/${limit}. Upgrade to add more.`,
      );
    }
    return { ok: true, used: count, limit };
  });

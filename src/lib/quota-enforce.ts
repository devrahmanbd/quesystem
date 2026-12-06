import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { COUNT_QUERY, LIMIT_COLUMN, type QuotaKey } from "./quota-shared";

// In-process helper that other server fns can call directly (no HTTP round trip).
// Throws a 402-style Error when the plan limit is reached. Returns silently otherwise.
interface PlanLimits {
  name?: string | null;
  [key: string]: unknown;
}

export async function enforceQuota(
  supabase: SupabaseClient<Database>,
  companyId: string,
  key: QuotaKey,
): Promise<void> {
  const cfg = COUNT_QUERY[key];
  if (!cfg) return;
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id, plans(*)")
    .eq("company_id", companyId)
    .maybeSingle();
  const plan: PlanLimits | null = sub?.plans ?? null;
  const limitRaw = plan ? plan[LIMIT_COLUMN[key]] : null;
  const limit = typeof limitRaw === "number" ? limitRaw : null;
  if (limit == null) return;
  const dynSupabase: SupabaseClient = supabase;
  let q = dynSupabase
    .from(cfg.table)
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId);
  if (cfg.scope === "monthly") {
    const ms = new Date();
    ms.setUTCDate(1);
    ms.setUTCHours(0, 0, 0, 0);
    q = q.gte("created_at", ms.toISOString());
  }
  const { count } = await q;
  if ((count ?? 0) >= limit) {
    const err = new Error(
      `Plan limit reached for ${key}: ${count}/${limit}. Upgrade to add more.`,
    ) as Error & {
      status: number;
      code: string;
      quota: { key: QuotaKey; used: number | null; limit: number };
    };
    err.status = 402;
    err.code = "quota_exceeded";
    err.quota = { key, used: count, limit };
    throw err;
  }
}

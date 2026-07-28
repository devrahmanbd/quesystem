import { COUNT_QUERY, LIMIT_COLUMN, type QuotaKey } from "./quota-shared";

// In-process helper that other server fns can call directly (no HTTP round trip).
// Throws a 402-style Error when the plan limit is reached. Returns silently otherwise.
export async function enforceQuota(supabase: any, companyId: string, key: QuotaKey): Promise<void> {
  const cfg = COUNT_QUERY[key];
  if (!cfg) return;
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id, plans(*)")
    .eq("company_id", companyId)
    .maybeSingle();
  const plan: any = (sub as any)?.plans ?? null;
  const limit = plan ? plan[LIMIT_COLUMN[key]] : null;
  if (limit == null) return;
  let q = supabase
    .from(cfg.table as any)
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
    const err: any = new Error(
      `Plan limit reached for ${key}: ${count}/${limit}. Upgrade to add more.`,
    );
    err.status = 402;
    err.code = "quota_exceeded";
    err.quota = { key, used: count, limit };
    throw err;
  }
}

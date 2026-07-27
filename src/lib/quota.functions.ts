import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { requireCompanyAccess } from "./company-access";

export type QuotaKey =
  | "staff"
  | "branches"
  | "locations"
  | "pages"
  | "blog_posts"
  | "forms"
  | "customers"
  | "newsletter_subscribers"
  | "bookings_per_month"
  | "submissions_per_month";

const COUNT_QUERY: Record<QuotaKey, { table: string; scope: "company" | "monthly" }> = {
  staff: { table: "staff_members", scope: "company" },
  branches: { table: "locations", scope: "company" },
  locations: { table: "locations", scope: "company" },
  pages: { table: "pages", scope: "company" },
  blog_posts: { table: "cms_posts", scope: "company" },
  forms: { table: "forms", scope: "company" },
  customers: { table: "marketing_leads", scope: "company" },
  newsletter_subscribers: { table: "newsletter_subscribers", scope: "company" },
  bookings_per_month: { table: "bookings", scope: "monthly" },
  submissions_per_month: { table: "form_submissions", scope: "monthly" },
};

export const getCompanyQuotaUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    await requireCompanyAccess(supabase, context.userId, data.companyId);
    // Resolve plan via subscription -> plan
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("plan_id, plans(*)")
      .eq("company_id", data.companyId)
      .maybeSingle();
    const plan: any = (sub as any)?.plans ?? null;

    const usage: Record<string, number> = {};
    const limits: Record<string, number | null> = {};
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    for (const [k, cfg] of Object.entries(COUNT_QUERY)) {
      let q = supabase.from(cfg.table as any).select("id", { count: "exact", head: true }).eq("company_id", data.companyId);
      if (cfg.scope === "monthly") q = q.gte("created_at", monthStart.toISOString());
      const { count } = await q;
      usage[k] = count ?? 0;
      const colMap: Record<string, string> = {
        staff: "max_staff",
        branches: "max_branches",
        locations: "max_locations",
        pages: "max_pages",
        blog_posts: "max_blog_posts",
        forms: "max_forms",
        customers: "max_customers",
        newsletter_subscribers: "max_newsletter_subscribers",
        bookings_per_month: "max_bookings_per_month",
        submissions_per_month: "max_submissions_per_month",
      };
      limits[k] = plan ? (plan[colMap[k]] ?? null) : null;
    }
    return { usage, limits, plan_name: plan?.name ?? "Free" };
  });

export const assertQuota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; key: QuotaKey }) =>
    z.object({ companyId: z.string().uuid(), key: z.string() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const cfg = COUNT_QUERY[data.key as QuotaKey];
    if (!cfg) return { ok: true };
    const { supabase } = context;
    await requireCompanyAccess(supabase, context.userId, data.companyId);
    const { data: sub } = await supabase
      .from("subscriptions").select("plan_id, plans(*)").eq("company_id", data.companyId).maybeSingle();
    const plan: any = (sub as any)?.plans ?? null;
    const colMap: Record<string, string> = {
      staff: "max_staff", branches: "max_branches", locations: "max_locations",
      pages: "max_pages", blog_posts: "max_blog_posts", forms: "max_forms",
      customers: "max_customers", newsletter_subscribers: "max_newsletter_subscribers",
      bookings_per_month: "max_bookings_per_month", submissions_per_month: "max_submissions_per_month",
    };
    const limit = plan ? plan[colMap[data.key]] : null;
    if (limit == null) return { ok: true };
    let q = supabase.from(cfg.table as any).select("id", { count: "exact", head: true }).eq("company_id", data.companyId);
    if (cfg.scope === "monthly") {
      const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0,0,0,0);
      q = q.gte("created_at", monthStart.toISOString());
    }
    const { count } = await q;
    if ((count ?? 0) >= limit) {
      throw new Error(`Plan limit reached for ${data.key}: ${count}/${limit}. Upgrade to add more.`);
    }
    return { ok: true, used: count, limit };
  });

// In-process helper that other server fns can call directly (no HTTP round trip).
// Throws a 402-style Error when the plan limit is reached. Returns silently otherwise.
export async function enforceQuota(
  supabase: any,
  companyId: string,
  key: QuotaKey,
): Promise<void> {
  const cfg = COUNT_QUERY[key];
  if (!cfg) return;
  const { data: sub } = await supabase
    .from("subscriptions").select("plan_id, plans(*)").eq("company_id", companyId).maybeSingle();
  const plan: any = (sub as any)?.plans ?? null;
  const colMap: Record<QuotaKey, string> = {
    staff: "max_staff", branches: "max_branches", locations: "max_locations",
    pages: "max_pages", blog_posts: "max_blog_posts", forms: "max_forms",
    customers: "max_customers", newsletter_subscribers: "max_newsletter_subscribers",
    bookings_per_month: "max_bookings_per_month", submissions_per_month: "max_submissions_per_month",
  };
  const limit = plan ? plan[colMap[key]] : null;
  if (limit == null) return;
  let q = supabase.from(cfg.table as any).select("id", { count: "exact", head: true }).eq("company_id", companyId);
  if (cfg.scope === "monthly") {
    const ms = new Date(); ms.setUTCDate(1); ms.setUTCHours(0,0,0,0);
    q = q.gte("created_at", ms.toISOString());
  }
  const { count } = await q;
  if ((count ?? 0) >= limit) {
    const err: any = new Error(`Plan limit reached for ${key}: ${count}/${limit}. Upgrade to add more.`);
    err.status = 402; err.code = "quota_exceeded"; err.quota = { key, used: count, limit };
    throw err;
  }
}

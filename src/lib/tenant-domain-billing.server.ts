// Plan gating + add-on accounting for tenant custom domains (§3.3).
// Server-only: never imported from client code.
import { enforceQuota } from "./quota-enforce";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type DomainQuota = {
  allowed: boolean;
  used: number;
  included: number;
  addonPriceCents: number;
  planName: string | null;
};

async function loadPlan(supabase: SupabaseClient<Database>, companyId: string) {
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id, plans(*)")
    .eq("company_id", companyId)
    .maybeSingle();
  return sub?.plans ?? null;
}

export async function getDomainQuota(
  supabase: SupabaseClient<Database>,
  companyId: string,
): Promise<DomainQuota> {
  const plan = await loadPlan(supabase, companyId);
  const { count } = await supabase
    .from("tenant_domains")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId);
  return {
    allowed: plan ? Boolean(plan.allow_custom_domain) : false,
    used: count ?? 0,
    included: plan?.max_custom_domains ?? 0,
    addonPriceCents: plan?.domain_addon_price_cents ?? 0,
    planName: plan?.name ?? null,
  };
}

/**
 * Hard gate for adding a domain. Throws a 402-style error when the plan
 * disallows custom domains, or when the included count is exhausted and the
 * plan has no paid add-on SKU configured.
 */
export async function assertCanAddDomain(
  supabase: SupabaseClient<Database>,
  companyId: string,
): Promise<DomainQuota> {
  const q = await getDomainQuota(supabase, companyId);
  if (!q.allowed) {
    const err = Object.assign(
      new Error("Your plan does not include custom domains. Upgrade to connect one."),
      { status: 402, code: "feature_locked" },
    );
    throw err;
  }
  if (q.addonPriceCents > 0) return q; // extras are billable — allow, charge below
  await enforceQuota(supabase, companyId, "custom_domains");
  return q;
}

/** Record a per-domain add-on charge in the existing wallet ledger. */
export async function recordDomainAddonCharge(
  supabase: SupabaseClient<Database>,
  companyId: string,
  hostname: string,
  quota: DomainQuota,
): Promise<void> {
  if (quota.addonPriceCents <= 0) return;
  if (quota.used < quota.included) return; // still within the included allowance
  await supabase.from("wallet_ledger").insert({
    company_id: companyId,
    kind: "domain_addon",
    amount_cents: quota.addonPriceCents,
    platform_fee_cents: 0,
    currency: "usd",
    description: `Custom domain add-on: ${hostname}`,
    external_ref: hostname,
  });
}

/** Credit back a pro-rated amount when a billable domain is released. */
export async function recordDomainAddonCredit(
  supabase: SupabaseClient<Database>,
  companyId: string,
  hostname: string,
): Promise<void> {
  const q = await getDomainQuota(supabase, companyId);
  if (q.addonPriceCents <= 0) return;
  if (q.used <= q.included) return;
  const day = new Date().getUTCDate();
  const daysInMonth = new Date(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth() + 1,
    0,
  ).getUTCDate();
  const prorated = Math.round((q.addonPriceCents * (daysInMonth - day)) / daysInMonth);
  if (prorated <= 0) return;
  await supabase.from("wallet_ledger").insert({
    company_id: companyId,
    kind: "domain_addon_credit",
    amount_cents: -prorated,
    platform_fee_cents: 0,
    currency: "usd",
    description: `Pro-rated credit for released domain: ${hostname}`,
    external_ref: hostname,
  });
}

/**
 * QUE Platform Control Plane — Wave 4 shared contracts (pure, testable).
 *
 * Commercial + Governance + Operations modules share these shapes and
 * rules so the semantics are pinned in one place:
 *  - plan price changes are versioned; existing subscriptions keep
 *    their snapshot (grandfathering), never silently repriced;
 *  - platform promotions are QUE billing offers, distinct from tenant
 *    booking coupons;
 *  - finance summaries are per-currency and never summed across
 *    currencies; tenant wallet funds are not platform cash; no
 *    MRR/ARR/balance is fabricated without a settlement source;
 *  - subscription manual (beta) operations are distinguished from
 *    provider-confirmed state;
 *  - reconciliation transitions are guarded and forward-only.
 */
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

/* ------------------------------------------------------------------ */
/* Plans & entitlements                                                */
/* ------------------------------------------------------------------ */

/** Real plans quota columns (services limit, where used, is a features-jsonb entitlement — there is no max_services column). */
export const PLAN_QUOTA_FIELDS = [
  "max_bookings_per_month",
  "max_staff",
  "max_branches",
  "max_locations",
  "max_customers",
  "max_forms",
  "max_submissions_per_month",
  "max_pages",
  "max_blog_posts",
  "max_newsletter_subscribers",
  "media_storage_mb",
] as const;

const nInt = z.number().int().min(0).nullable().optional();

export const planInputSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/),
  name: z.string().trim().min(1).max(80),
  description: z.string().max(400).optional().nullable(),
  price_cents: z.number().int().min(0),
  currency: z
    .string()
    .length(3)
    .transform((c) => c.toLowerCase())
    .default("usd"),
  is_active: z.boolean().default(true),
  highlight: z.boolean().default(false),
  sort_order: z.number().int().default(0),
  max_bookings_per_month: nInt,
  max_staff: nInt,
  max_forms: nInt,
  max_submissions_per_month: nInt,
  max_pages: nInt,
  max_locations: nInt,
  max_customers: nInt,
  max_branches: nInt,
  max_blog_posts: nInt,
  max_newsletter_subscribers: nInt,
  media_storage_mb: nInt,
  allow_remove_branding: z.boolean().default(false),
  allow_custom_domain: z.boolean().default(false),
  allow_white_label: z.boolean().default(false),
  allow_priority_support: z.boolean().default(false),
  billing_interval: z.enum(["month", "year", "week", "one_time"]).default("month"),
  trial_days: z.number().int().min(0).default(0),
  stripe_price_id: z.string().max(120).nullable().optional(),
  features: z.record(z.string(), z.union([z.boolean(), z.string(), z.number()])).default({}),
  /** Required when pricing terms change on an existing plan. */
  reason: z.string().trim().min(3).max(500).optional(),
  /** Explicit operator confirmation for a pricing change. */
  confirmPricingChange: z.boolean().default(false),
});
export type PlanInput = z.infer<typeof planInputSchema>;

export interface PricingTerms {
  price_cents: number;
  currency: string;
  billing_interval: string;
  trial_days: number | null;
}

/** A pricing change is any change to what a new subscriber would pay. */
export function isPricingChange(before: PricingTerms, after: PricingTerms): boolean {
  return (
    before.price_cents !== after.price_cents ||
    before.currency.toLowerCase() !== after.currency.toLowerCase() ||
    before.billing_interval !== after.billing_interval ||
    (before.trial_days ?? 0) !== (after.trial_days ?? 0)
  );
}

/**
 * Guard: pricing change on an existing plan needs a reason and explicit
 * confirmation. Returns an error message or null. Existing subscriptions
 * are never repriced — they keep their snapshot; the confirmation copy
 * must say how many are affected (grandfathered).
 */
export function pricingChangeGuard(input: {
  isNewPlan: boolean;
  pricingChanged: boolean;
  reason?: string;
  confirmed: boolean;
}): string | null {
  if (input.isNewPlan || !input.pricingChanged) return null;
  if (!input.reason || input.reason.trim().length < 3)
    return "A reason is required for a pricing change (recorded in plan version history).";
  if (!input.confirmed)
    return "Pricing change requires explicit confirmation: existing subscriptions keep their current price snapshot; only new subscriptions get the new terms.";
  return null;
}

/** Referenced plans are archived, never hard-deleted. */
export function planDeleteDecision(input: {
  subscriptionCount: number;
  versionCount: number | null;
}): { action: "delete" | "archive"; reason: string } {
  if (input.subscriptionCount > 0)
    return {
      action: "archive",
      reason: `${input.subscriptionCount} subscription(s) reference this plan; archive (deactivate) instead of deleting.`,
    };
  if (input.versionCount !== null && input.versionCount > 0)
    return {
      action: "archive",
      reason: "Plan has version history; archive (deactivate) to preserve the pricing record.",
    };
  return { action: "delete", reason: "No subscriptions or versions reference this plan." };
}

/* ------------------------------------------------------------------ */
/* Subscriptions & billing                                             */
/* ------------------------------------------------------------------ */

export const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "paused",
  "cancelled",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const subscriptionDirectoryInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", ...SUBSCRIPTION_STATUSES]).default("all"),
  planId: z.string().uuid().optional(),
});

/**
 * Manual beta operations. Every one requires a reason and is audited
 * with before/after. `complimentary` = free access until an expiry;
 * it is a manual grant, never presented as a provider payment.
 */
export const subscriptionActionInput = z.object({
  subscriptionId: z.string().uuid(),
  action: z.enum([
    "pause",
    "cancel",
    "cancel_at_period_end",
    "reactivate",
    "mark_past_due",
    "mark_active",
    "grant_trial",
    "extend_trial",
    "complimentary",
    "change_expiry",
    "plan_override",
  ]),
  reason: z.string().trim().min(3).max(500),
  trialEndsAt: z.string().datetime().optional(),
  currentPeriodEnd: z.string().datetime().optional(),
  planId: z.string().uuid().optional(),
});
export type SubscriptionActionInput = z.infer<typeof subscriptionActionInput>;

/** Map an action to the status the atomic RPC should set (null = no status change). */
export function subscriptionActionStatus(
  action: SubscriptionActionInput["action"],
): SubscriptionStatus | null {
  switch (action) {
    case "pause":
      return "paused";
    case "cancel":
    case "cancel_at_period_end":
      return "cancelled";
    case "reactivate":
    case "mark_active":
    case "complimentary":
      return "active";
    case "mark_past_due":
      return "past_due";
    case "grant_trial":
    case "extend_trial":
      return "trialing";
    case "change_expiry":
    case "plan_override":
      return null;
  }
}

export function subscriptionActionGuard(input: SubscriptionActionInput): string | null {
  if (
    (input.action === "grant_trial" ||
      input.action === "extend_trial" ||
      input.action === "complimentary") &&
    !input.trialEndsAt &&
    !input.currentPeriodEnd
  )
    return "Trial/complimentary grants require an expiry date.";
  if (input.action === "change_expiry" && !input.currentPeriodEnd)
    return "Expiry change requires the new period end.";
  if (input.action === "plan_override" && !input.planId)
    return "Plan override requires the target plan.";
  return null;
}

/** Manual vs provider-confirmed: a subscription is provider-backed only
 * when a provider subscription reference genuinely exists. */
export function subscriptionSource(sub: {
  stripe_subscription_id?: string | null;
  stripe_customer_id?: string | null;
}): { kind: "provider" | "manual"; label: string; externalRef: string | null } {
  if (sub.stripe_subscription_id)
    return {
      kind: "provider",
      label: "Provider-confirmed (Stripe)",
      externalRef: sub.stripe_subscription_id,
    };
  return {
    kind: "manual",
    label: "Manual / beta — no payment provider confirms this subscription",
    externalRef: sub.stripe_customer_id ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Promotions & coupons                                                */
/* ------------------------------------------------------------------ */

export const promotionInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    code: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .transform((c) => c.toUpperCase())
      .refine((c) => /^[A-Z0-9_-]+$/.test(c), "Code: letters, digits, - and _ only"),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).nullable().optional(),
    kind: z.enum(["percent_discount", "fixed_discount", "trial_extension"]),
    discount_percent: z.number().gt(0).max(100).nullable().optional(),
    discount_cents: z.number().int().gt(0).nullable().optional(),
    trial_days: z.number().int().gt(0).nullable().optional(),
    currency: z.string().length(3).nullable().optional(),
    applies_to_plan_id: z.string().uuid().nullable().optional(),
    max_redemptions: z.number().int().gt(0).nullable().optional(),
    per_company_limit: z.number().int().gt(0).default(1),
    starts_at: z.string().datetime().nullable().optional(),
    ends_at: z.string().datetime().nullable().optional(),
    is_active: z.boolean().default(true),
    reason: z.string().trim().min(3).max(500),
  })
  .refine(
    (d) =>
      (d.kind === "percent_discount" && d.discount_percent != null) ||
      (d.kind === "fixed_discount" && d.discount_cents != null) ||
      (d.kind === "trial_extension" && d.trial_days != null),
    { message: "Discount/trial value must match the promotion kind" },
  )
  .refine((d) => !d.starts_at || !d.ends_at || d.ends_at > d.starts_at, {
    message: "Promotion end must be after its start",
  });
export type PromotionInput = z.infer<typeof promotionInputSchema>;

/** Computed discount against a price snapshot; null when unknowable. */
export function promotionDiscountCents(input: {
  kind: string;
  discount_percent?: number | null;
  discount_cents?: number | null;
  priceCentsSnapshot: number | null;
}): number | null {
  if (input.kind === "fixed_discount") return input.discount_cents ?? null;
  if (input.kind === "percent_discount") {
    if (input.priceCentsSnapshot === null || input.discount_percent == null) return null;
    return Math.round((input.priceCentsSnapshot * input.discount_percent) / 100);
  }
  return null;
}

export function promotionState(
  p: {
    is_active: boolean;
    starts_at: string | null;
    ends_at: string | null;
    max_redemptions: number | null;
    redemption_count: number;
  },
  now = new Date(),
): "active" | "inactive" | "scheduled" | "expired" | "exhausted" {
  if (!p.is_active) return "inactive";
  if (p.starts_at && new Date(p.starts_at) > now) return "scheduled";
  if (p.ends_at && new Date(p.ends_at) <= now) return "expired";
  if (p.max_redemptions !== null && p.redemption_count >= p.max_redemptions) return "exhausted";
  return "active";
}

/* ------------------------------------------------------------------ */
/* Finance & reconciliation                                            */
/* ------------------------------------------------------------------ */

export const LEDGER_ENTRY_TYPES = [
  "subscription_charge",
  "subscription_refund",
  "promotion_discount",
  "credit_grant",
  "credit_consumption",
  "commission",
  "payout",
  "adjustment",
  "reversal",
] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

/** Owner-brief finance categories mapped onto ledger entry types.
 * Categories with no ledger source stay explicitly unavailable —
 * they are never shown as zero. */
export const FINANCE_CATEGORIES: {
  key: string;
  label: string;
  entryTypes: LedgerEntryType[];
  source: "platform_ledger" | "tenant_wallet" | "unavailable";
  note: string;
}[] = [
  {
    key: "subscription_collections",
    label: "Subscription collections",
    entryTypes: ["subscription_charge"],
    source: "platform_ledger",
    note: "Recorded platform ledger charges only; no provider settlement feed is connected.",
  },
  {
    key: "refunds",
    label: "Refunds",
    entryTypes: ["subscription_refund"],
    source: "platform_ledger",
    note: "Platform subscription refunds recorded in the ledger.",
  },
  {
    key: "promotions_credits",
    label: "Promotion discounts & credits",
    entryTypes: ["promotion_discount", "credit_grant", "credit_consumption"],
    source: "platform_ledger",
    note: "Discount/credit value granted, from ledger entries.",
  },
  {
    key: "platform_fees",
    label: "Platform fees (commission)",
    entryTypes: ["commission"],
    source: "platform_ledger",
    note: "Commission recorded in the platform ledger; tenant wallet commission is shown separately.",
  },
  {
    key: "payouts",
    label: "Payouts",
    entryTypes: ["payout"],
    source: "platform_ledger",
    note: "Payout entries in the platform ledger.",
  },
  {
    key: "adjustments",
    label: "Adjustments & reversals",
    entryTypes: ["adjustment", "reversal"],
    source: "platform_ledger",
    note: "Manual corrections; originals are immutable, corrections are reversal entries.",
  },
  {
    key: "gross_booking_volume",
    label: "Gross booking volume",
    entryTypes: [],
    source: "tenant_wallet",
    note: "Tenant booking money (wallet ledger) — tenant funds, not platform cash.",
  },
  {
    key: "tenant_owed",
    label: "Owed to tenants",
    entryTypes: [],
    source: "tenant_wallet",
    note: "Net tenant earnings not yet paid out — tenant funds, not platform cash.",
  },
  {
    key: "disputes",
    label: "Disputes / chargebacks",
    entryTypes: [],
    source: "unavailable",
    note: "No payment provider is connected, so dispute data does not exist.",
  },
  {
    key: "provider_fees",
    label: "Provider fees",
    entryTypes: [],
    source: "unavailable",
    note: "No payment provider is connected, so provider fees do not exist.",
  },
  {
    key: "opex",
    label: "Operating expenses",
    entryTypes: [],
    source: "unavailable",
    note: "QUE operating expenses are not recorded in this system.",
  },
  {
    key: "verified_cash",
    label: "Verified cash / bank balance",
    entryTypes: [],
    source: "unavailable",
    note: "No bank/provider feed is connected; a balance is never fabricated.",
  },
];

export interface LedgerEntryLike {
  entry_type: string;
  amount_cents: number;
  currency: string;
  reconciliation_state: string;
}

export interface CurrencyFinanceSummary {
  currency: string;
  /** Signed total of all ledger entries in this currency. */
  netCents: number;
  entryCount: number;
  byCategory: Record<string, number>;
  byReconciliation: Record<string, { count: number; netCents: number }>;
  /** Unreconciled net = the reconciliation difference still to clear. */
  unreconciledNetCents: number;
}

/**
 * Summarize ledger entries strictly per currency. Amounts in different
 * currencies are NEVER summed together.
 */
export function summarizeLedgerByCurrency(entries: LedgerEntryLike[]): CurrencyFinanceSummary[] {
  const byCurrency = new Map<string, CurrencyFinanceSummary>();
  for (const e of entries) {
    const currency = e.currency.toUpperCase();
    let s = byCurrency.get(currency);
    if (!s) {
      s = {
        currency,
        netCents: 0,
        entryCount: 0,
        byCategory: {},
        byReconciliation: {},
        unreconciledNetCents: 0,
      };
      byCurrency.set(currency, s);
    }
    s.netCents += e.amount_cents;
    s.entryCount += 1;
    const cat = FINANCE_CATEGORIES.find((c) => c.entryTypes.includes(e.entry_type as never));
    const catKey = cat?.key ?? "adjustments";
    s.byCategory[catKey] = (s.byCategory[catKey] ?? 0) + e.amount_cents;
    const rec = (s.byReconciliation[e.reconciliation_state] ??= { count: 0, netCents: 0 });
    rec.count += 1;
    rec.netCents += e.amount_cents;
    if (e.reconciliation_state === "unreconciled") s.unreconciledNetCents += e.amount_cents;
  }
  return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export const RECONCILIATION_STATES = [
  "unreconciled",
  "reconciled",
  "disputed",
  "written_off",
] as const;

/** Forward-only from unreconciled; final states are corrected by reversal. */
export function reconciliationTransitionGuard(from: string, to: string): string | null {
  if (!RECONCILIATION_STATES.includes(to as never)) return `Unknown reconciliation state: ${to}`;
  if (from === to) return "Entry is already in that reconciliation state.";
  if (from !== "unreconciled")
    return `Entry is ${from} (final); correct it with a reversal entry instead of changing state.`;
  return null;
}

export const manualLedgerEntryInput = z.object({
  entryType: z.enum(LEDGER_ENTRY_TYPES),
  amountCents: z
    .number()
    .int()
    .refine((v) => v !== 0, "Amount must be non-zero (signed cents)"),
  currency: z.string().length(3),
  companyId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(3).max(500),
  externalRef: z.string().trim().max(200).nullable().optional(),
  reversesEntryId: z.string().uuid().nullable().optional(),
});

/* ------------------------------------------------------------------ */
/* Activity & audit                                                    */
/* ------------------------------------------------------------------ */

export const ACTIVITY_SOURCES = [
  "audit",
  "security",
  "errors",
  "subscription",
  "promotion",
  "finance",
  "support",
] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export const activityInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(160).optional(),
  source: z.enum(["all", ...ACTIVITY_SOURCES]).default("all"),
  category: z.string().trim().max(80).optional(),
  severity: z.enum(["all", "critical", "high", "medium", "low", "info"]).default("all"),
  companyId: z.string().uuid().optional(),
  actorId: z.string().uuid().optional(),
  correlation: z.string().trim().max(160).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
export type ActivityInput = z.infer<typeof activityInput>;

export interface ActivityEvent {
  id: string;
  source: ActivitySource;
  occurredAt: string;
  category: string;
  title: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  actorId: string | null;
  companyId: string | null;
  correlation: string | null;
  targetType: string | null;
  targetId: string | null;
  metadata: { [key: string]: Json | undefined };
}

/** security_events.severity is numeric; map defensively. */
export function securitySeverityLabel(sev: number | null | undefined): ActivityEvent["severity"] {
  if (sev === null || sev === undefined) return "info";
  if (sev >= 4) return "critical";
  if (sev === 3) return "high";
  if (sev === 2) return "medium";
  if (sev === 1) return "low";
  return "info";
}

export function errorSeverityLabel(level: string | null | undefined): ActivityEvent["severity"] {
  switch ((level ?? "").toLowerCase()) {
    case "fatal":
    case "critical":
      return "critical";
    case "error":
      return "high";
    case "warn":
    case "warning":
      return "medium";
    default:
      return "info";
  }
}

/** Category = prefix before the first dot (tenant.suspend → tenant). */
export function activityCategory(action: string): string {
  const dot = action.indexOf(".");
  return dot > 0 ? action.slice(0, dot) : action;
}

export function mergeActivityEvents(
  events: ActivityEvent[],
  input: Pick<ActivityInput, "page" | "pageSize" | "severity" | "category">,
): { rows: ActivityEvent[]; total: number } {
  const filtered = events
    .filter((e) => input.severity === "all" || e.severity === input.severity)
    .filter((e) => !input.category || e.category === input.category)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  const from = (input.page - 1) * input.pageSize;
  return { rows: filtered.slice(from, from + input.pageSize), total: filtered.length };
}

/* ------------------------------------------------------------------ */
/* Support                                                             */
/* ------------------------------------------------------------------ */

export const SUPPORT_TICKET_STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export const SUPPORT_TICKET_CATEGORIES = [
  "account_recovery",
  "billing",
  "technical",
  "other",
] as const;

/** support_tickets.priority is numeric: 1 = highest. */
export function ticketPriorityLabel(priority: number): string {
  if (priority <= 1) return "urgent";
  if (priority === 2) return "high";
  if (priority === 3) return "normal";
  return "low";
}

export const supportQueueInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(160).optional(),
  status: z.enum(["all", "open", "in_progress", "resolved", "closed"]).default("all"),
  category: z.enum(["all", ...SUPPORT_TICKET_CATEGORIES]).default("all"),
  priority: z.number().int().min(1).max(5).optional(),
  assignedTo: z.string().uuid().optional(),
  unassignedOnly: z.boolean().default(false),
});

/* ------------------------------------------------------------------ */
/* Operations / incidents                                              */
/* ------------------------------------------------------------------ */

export const INCIDENT_STATUSES = ["open", "investigating", "resolved", "closed"] as const;

export function incidentTransitionGuard(from: string, to: string): string | null {
  if (!INCIDENT_STATUSES.includes(to as never)) return `Unknown incident status: ${to}`;
  if (from === "closed" && to !== "open")
    return "A closed incident can only be reopened, not moved to another state.";
  if (from === to) return "Incident is already in that status.";
  return null;
}

/** Freshness: stale evidence reads Degraded/Unknown, never Healthy. */
export function freshnessState(
  latestIso: string | null,
  maxAgeHours: number,
  now = new Date(),
): { state: "healthy" | "degraded" | "stale" | "unavailable"; ageHours: number | null } {
  if (!latestIso) return { state: "unavailable", ageHours: null };
  const ageHours = (now.getTime() - new Date(latestIso).getTime()) / 3_600_000;
  if (Number.isNaN(ageHours)) return { state: "unavailable", ageHours: null };
  if (ageHours <= maxAgeHours) return { state: "healthy", ageHours };
  if (ageHours <= maxAgeHours * 2) return { state: "degraded", ageHours };
  return { state: "stale", ageHours };
}

/** Test alias: category catalogue is part of the finance contract. */
export const financeCategoriesForTest = FINANCE_CATEGORIES;

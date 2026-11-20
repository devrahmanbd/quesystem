/**
 * Plan feature labels for the billing page.
 *
 * Plan rows carry `features` as a JSON map of snake_case keys to booleans
 * (`plans.features`). Rendering the raw keys ("ai: —", "page_builder: —")
 * is a UI defect: the keys are storage vocabulary, not operator copy.
 * This module owns the key → human label mapping, with a humanizing
 * fallback so a future key can never render as raw snake_case again.
 *
 * Labels use the product's own wording where it already exists:
 * "Page builder" matches the shipped copy (the banned "visual page
 * builder" claim stays banned — this label is the shipped product name),
 * and the label set matches the approved dashboard design direction
 * ("AI assistant", "Page builder", "Custom domain", "SSO", "White label").
 */
export const PLAN_FEATURE_LABELS: Record<string, string> = {
  ai: "AI assistant",
  page_builder: "Page builder",
  custom_domain: "Custom domain",
  sso: "SSO",
  white_label: "White label",
  analytics: "Analytics",
  team_capacity: "Team capacity",
  branding: "Custom branding",
};

/** Humanize an unknown feature key: "some_key" → "Some key". Never returns raw snake_case. */
export function humanizeFeatureKey(key: string): string {
  const words = String(key ?? "")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "Feature";
  return words
    .map((word, index) =>
      index === 0
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word,
    )
    .join(" ");
}

/** Human-readable label for a plan feature key. */
export function planFeatureLabel(key: string): string {
  return PLAN_FEATURE_LABELS[key] ?? humanizeFeatureKey(key);
}

/**
 * Descriptive copy for each plan feature: what the feature does, in words.
 * Billing renders "Label — description", never "Key: value" ("Bookings: 50",
 * "AI assistant: —"). The copy describes the shipped capability only;
 * unknown keys fall back to a plain included / not-included line so a
 * future key can never render as a bare "Key: ✓".
 */
export const PLAN_FEATURE_DESCRIPTIONS: Record<string, string> = {
  ai: "Answers booking questions and handles routine requests for you",
  page_builder: "Design booking pages without writing code",
  custom_domain: "Clients book on your own web address",
  sso: "Team sign-in through your identity provider",
  white_label: "Your branding only, no QUE branding on client pages",
  analytics: "Bookings, demand, and no-show trends at a glance",
  team_capacity: "Room for more staff members to take bookings",
  branding: "Your logo and colours on booking pages",
};

/** Descriptive line for a plan feature key, given whether the plan includes it. */
export function planFeatureDescription(key: string, included: boolean): string {
  return (
    PLAN_FEATURE_DESCRIPTIONS[key] ??
    (included ? "Included in this plan" : "Not included in this plan")
  );
}

/** Descriptive line for a plan's monthly booking allowance. */
export function planBookingsLine(maxBookingsPerMonth: number | null | undefined): string {
  return maxBookingsPerMonth == null
    ? "Unlimited bookings a month"
    : `Up to ${maxBookingsPerMonth} bookings a month`;
}

/**
 * Canonical feature order for the billing page. Every plan card renders
 * the SAME rows in the SAME order — the union of keys across all plans —
 * so the ✓/— marks line up card to card and a plan is comparable at a
 * glance. A key present in no plan never renders; an unknown key sorts
 * after the known ones, alphabetically, so a future key can never
 * silently reorder the list.
 */
export const PLAN_FEATURE_ORDER: ReadonlyArray<string> = [
  "ai",
  "page_builder",
  "custom_domain",
  "sso",
  "white_label",
  "analytics",
  "team_capacity",
  "branding",
];

/** Union of feature keys across plans, in canonical order. */
export function orderedPlanFeatureKeys(
  // `features` is a Supabase Json column, not a typed record: accept any
  // JSON value and only read keys off a plain object.
  plans: ReadonlyArray<{ features?: unknown }>,
): string[] {
  const seen = new Set<string>();
  for (const plan of plans) {
    const features = plan.features;
    if (features && typeof features === "object" && !Array.isArray(features)) {
      for (const key of Object.keys(features)) seen.add(key);
    }
  }
  const known = PLAN_FEATURE_ORDER.filter((key) => seen.has(key));
  const unknown = [...seen].filter((key) => !PLAN_FEATURE_ORDER.includes(key)).sort();
  return [...known, ...unknown];
}

/** Descriptive line for a plan's staff allowance. */
export function planStaffLine(maxStaff: number | null | undefined): string {
  return maxStaff == null
    ? "Unlimited staff members"
    : `Up to ${maxStaff} staff members`;
}

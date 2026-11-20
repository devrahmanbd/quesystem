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

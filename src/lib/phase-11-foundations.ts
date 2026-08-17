export const PHASE_11_PUBLIC_ROUTES = [
  "/",
  "/features",
  "/why-que",
  "/solutions",
  "/pricing",
  "/documentation",
  "/docs",
  "/resources",
  "/blog",
  "/contact",
  "/security",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
  "/sitemap.xml",
  "/rss.xml",
] as const;

export type PublicRoute = (typeof PHASE_11_PUBLIC_ROUTES)[number];

export const INDEXABLE_SCHEMA_CANDIDATES = [
  "Organization",
  "WebSite",
  "WebPage",
  "Article",
  "FAQPage",
  "BreadcrumbList",
  "SoftwareApplication",
  "ContactPage",
] as const;

export const FORBIDDEN_UNSUPPORTED_SCHEMA = [
  "Review",
  "AggregateRating",
  "Offer",
  "Event",
] as const;

export const CONSENT_SAFE_EVENTS = [
  "page_view",
  "cta_impression",
  "cta_activation",
  "form_start",
  "form_validation_error",
  "form_submit_attempt",
  "form_success",
  "form_failure",
  "document_discovery",
] as const;

export const LEAD_STATES = [
  "idle",
  "editing",
  "validating",
  "submitting",
  "success",
  "rate_limited",
  "unavailable",
  "provider_failure",
  "consent_blocked",
] as const;

export const CONTENT_LIFECYCLE = [
  "draft",
  "review-required",
  "approved",
  "published",
  "superseded",
  "archived",
  "withdrawn",
] as const;

export const PERFORMANCE_BUDGETS = {
  publicJavaScriptKb: 350,
  firstViewportImageKb: 250,
  layoutShift: 0.1,
  longTaskCount: 3,
  optionalAnalyticsMustBeDeferred: true,
} as const;

export interface PageMetadataInput {
  route: PublicRoute;
  title: string;
  description: string;
  canonical: string;
  indexable: boolean;
  schema: readonly string[];
  owner: string;
  contentId: string;
  status: (typeof CONTENT_LIFECYCLE)[number];
  lastReviewedAt: string;
  nextReviewAt: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validatePageMetadata(input: PageMetadataInput): ValidationResult {
  const errors: string[] = [];
  if (!PHASE_11_PUBLIC_ROUTES.includes(input.route))
    errors.push(`Route is not in the public inventory: ${input.route}`);
  if (!input.title.trim() || input.title.length > 70)
    errors.push("Title must be present and no longer than 70 characters.");
  if (!input.description.trim() || input.description.length > 170)
    errors.push("Description must be present and no longer than 170 characters.");
  if (!/^https?:\/\/[^\s]+$/.test(input.canonical))
    errors.push("Canonical must be an absolute HTTP(S) URL.");
  if (!input.canonical.endsWith(input.route === "/" ? "/" : input.route))
    errors.push("Canonical must end with the approved route.");
  if (!input.owner.trim()) errors.push("Content owner is required.");
  if (!input.contentId.trim()) errors.push("Content ID is required.");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.lastReviewedAt) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.nextReviewAt)
  )
    errors.push("Review dates must use YYYY-MM-DD.");
  for (const schema of input.schema)
    if (
      !INDEXABLE_SCHEMA_CANDIDATES.includes(schema as (typeof INDEXABLE_SCHEMA_CANDIDATES)[number])
    )
      errors.push(`Unsupported schema candidate: ${schema}`);
  if (!input.indexable && input.schema.includes("Article"))
    errors.push("Non-indexable pages cannot declare Article schema in this contract.");
  return { ok: errors.length === 0, errors };
}

export function isConsentSafeEvent(
  event: string,
  properties: Record<string, unknown> = {},
): boolean {
  if (!CONSENT_SAFE_EVENTS.includes(event as (typeof CONSENT_SAFE_EVENTS)[number])) return false;
  const forbiddenKeys =
    /email|phone|message|body|token|secret|password|payment|account|tenant|customer|ip/i;
  return !Object.keys(properties).some((key) => forbiddenKeys.test(key));
}

export function isValidLeadState(state: string): state is (typeof LEAD_STATES)[number] {
  return LEAD_STATES.includes(state as (typeof LEAD_STATES)[number]);
}

export function validateSchemaCandidates(schema: readonly string[]): ValidationResult {
  const errors = schema
    .filter((item) =>
      FORBIDDEN_UNSUPPORTED_SCHEMA.includes(item as (typeof FORBIDDEN_UNSUPPORTED_SCHEMA)[number]),
    )
    .map((item) => `Unsupported evidence claim in schema: ${item}`);
  return { ok: errors.length === 0, errors };
}

/**
 * SEO-suite contract — TODO.md step 6 (2026-09-04).
 *
 * One closed source of truth for the Rank Math/Yoast-class SEO suite (§U6): the
 * analyzer's check groups, SERP length budgets, the JSON-LD types the schema builder
 * may emit, redirect semantics, and the score scale. Pinned by
 * `tests/unit/mvp-content-contracts.test.ts`.
 *
 * Layering note: this contract governs the *suite surface*. The existing
 * `PUBLIC_SEO_CONTRACT_VERSION` (public-seo.ts) keeps governing what the public web
 * actually receives (metadata/robots/canonical); `seo_meta`/`seo_redirects`/
 * `seo_settings` remain the data layer (mvp-content-schema.md).
 */
export const SEO_SUITE_CONTRACT_VERSION = "1.0.0" as const;

/** Analyzer check groups — must stay equal to `src/lib/seo/analyzer.ts` `SeoCheck["group"]`. */
export const SEO_CHECK_GROUPS = [
  "basic",
  "title",
  "description",
  "content",
  "media",
  "schema",
  "technical",
  "modern",
] as const;
export type SeoCheckGroup = (typeof SEO_CHECK_GROUPS)[number];

/** §U6.2 SERP budgets; the snippet preview truncates and colors at these limits. */
export const SERP_LIMITS = {
  titleChars: 60,
  titlePixels: 580,
  descriptionChars: 160,
  descriptionPixels: 990,
} as const;

/** §U6.7 schema builder output types (schema.org). Site-wide Organization/WebSite JSON-LD is owned by public-seo, not per-object entries. */
export const SEO_SCHEMA_TYPES = [
  "Article",
  "Service",
  "LocalBusiness",
  "FAQPage",
  "HowTo",
  "BreadcrumbList",
] as const;
export type SeoSchemaType = (typeof SEO_SCHEMA_TYPES)[number];

/** Redirect semantics — matches `seo_redirects.status_code` and TODO.md step 36. */
export const SEO_REDIRECT_STATUS_CODES = [301, 302, 410] as const;

/** §U6.3 score circle scale. */
export const SEO_SCORE_MIN = 0;
export const SEO_SCORE_MAX = 100;

/** Per-object robots vocabulary — matches `seo_meta.robots_index` / `robots_follow`. */
export const SEO_ROBOTS_KEYS = ["index", "follow"] as const;

/**
 * SEO edit-authority split (TODO.md step 18, 2026-09-04).
 *
 * Per-object SEO meta (title, description, focus keyword, canonical, robots,
 * schema overrides on a specific page or post) is CONTENT work: it rides the
 * same capability as editing the object itself — `pages.edit` or `posts.edit`
 * — so a content_editor keeps the Yoast-style metabox without gaining platform
 * authority. Global SEO surfaces (title/description templates, social profiles,
 * sitemap toggles, redirects, the 404 monitor, SEO settings center) are
 * configuration: `seo.manage` only, which the Phase B grant matrix withholds
 * from content_editor by construction.
 */
export const SEO_EDIT_AUTHORITY = {
  perObject: ["pages.edit", "posts.edit"],
  perObjectMode: "any",
  global: ["seo.manage"],
} as const;

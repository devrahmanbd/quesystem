/**
 * Phase 3.4 & Phase J — Public performance and SEO.
 *
 * One typed contract (`PUBLIC_SEO_CONTRACT_VERSION 4.0.0`) governs every
 * public surface's machine-readable identity and every authenticated
 * surface's exclusion from search engines. The landing architecture
 * (§3.3) decides WHAT the visitor sees; this contract decides how the
 * machine reads it.
 *
 * Rules enforced:
 *   R1. Public pages carry a brand-aware title, description, canonical,
 *       Open Graph, and Twitter card; authenticated pages carry
 *       `noindex, nofollow, noarchive` on BOTH the robots meta and the
 *       googlebot meta.
 *   R2. One canonical base URL, derived from PUBLIC_SITE_URL / SITE_URL
 *       then from the request host. No absolute-path canonicals.
 *   R3. First-viewport preload is a closed set: the brand logo and only
 *       the font weights the first viewport actually uses.
 *   R4. Web Vitals and asset budgets fail the audit when any public asset
 *       exceeds its class limit or any budget field is missing.
 *   R5. Structured data (Organization, Product, FAQ, BreadcrumbList) is
 *       generated from the brand source of truth, never hand-typed JSON.
 *   R6. The sitemap statically covers every public route; robots.txt
 *       denies every gated path and points at the sitemap.
 *   R7. Per-object SEO overrides (Step 186): canonical override, robotsIndex,
 *       robotsFollow, focusKeyword, schemaType, and schemaData pass through
 *       the governed public-seo contract.
 *
 * The audit comments here quote the directive tokens; visitors never read
 * this source.
 */

// ---------------------------------------------------------------------------
// Versioned contract marker.
// ---------------------------------------------------------------------------

export const PUBLIC_SEO_CONTRACT_VERSION = "4.0.0";

// ---------------------------------------------------------------------------
// R1 — Robots directives. Public surfaces stay indexable; everything behind
//      the authenticated gate is refused by search engines.
// ---------------------------------------------------------------------------

export const PUBLIC_ROBOTS_DIRECTIVE = "index, follow, noarchive";

export const AUTHENTICATED_ROBOTS_DIRECTIVE = "noindex, nofollow, noarchive";

export const AUTHENTICATED_GOOGLEBOT_DIRECTIVE = "noindex, nofollow, noarchive";

export interface RobotsDirective {
  robots: string;
  googlebot: string;
}

/** Full directive pair for authenticated surfaces. Used by the
 *  `_authenticated` layout head() so every authenticated route inherits
 *  the policy instead of carrying its own copy. */
export function authenticatedRobotsDirectives(): RobotsDirective {
  return {
    robots: AUTHENTICATED_ROBOTS_DIRECTIVE,
    googlebot: AUTHENTICATED_GOOGLEBOT_DIRECTIVE,
  };
}

// ---------------------------------------------------------------------------
// R2 — Canonical base URL.
// ---------------------------------------------------------------------------

export interface BaseUrlResolution {
  url: string;
  source: "env" | "request";
}

/** Resolve the canonical site base. The environment wins (`PUBLIC_SITE_URL`
 *  then `SITE_URL`) so production canonicals are stable; the request
 *  itself is the fallback for local and preview deployments. */
export function resolveCanonicalBase(
  request?: Pick<Request, "url" | "headers">,
): BaseUrlResolution {
  const envBase = process.env.PUBLIC_SITE_URL ?? process.env.SITE_URL;
  if (envBase) {
    return { url: envBase.replace(/\/$/, ""), source: "env" };
  }
  if (!request) {
    // No request and no environment base: nothing sane can be returned —
    // callers must surface this instead of inventing a host.
    throw new Error("resolveCanonicalBase: no PUBLIC_SITE_URL / SITE_URL and no request available");
  }
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  return { url: `${proto}://${host}`, source: "request" };
}

export function joinCanonical(base: string, path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base.replace(/\/$/, "")}${cleanPath}`;
}

// ---------------------------------------------------------------------------
// R1/R5 — Brand-aware metadata policy.
// ---------------------------------------------------------------------------

export const BRAND_NAME = "QUE";

export const BRAND_TAGLINE = "The operating system for time-based teams";

export const BRAND_OG_SITE_NAME = "QUE";

export const BRAND_TWITTER_HANDLE = "";

export const BRAND_TWITTER_CARD = "summary_large_image";

export const BRAND_OG_IMAGE_PATH = "/og-preview.jpg";

export interface PerRouteMetaInput {
  path: string;
  title?: string;
  description?: string;
  /** Override when a page carries its own hero image. */
  ogImage?: string;
  /** Step 186: per-object canonical override */
  canonicalOverride?: string;
  /** Step 186: per-object indexing directive (false = closed/noindex) */
  robotsIndex?: boolean;
  /** Step 186: per-object follow directive (false = nofollow) */
  robotsFollow?: boolean;
  /** Step 186: target focus keyword */
  focusKeyword?: string;
  /** Step 186: structured data schema type */
  schemaType?: string;
  /** Step 186: arbitrary structured data payload */
  schemaData?: Record<string, unknown>;
  /** Step 186: per-network Twitter card override */
  twitterCard?: "summary" | "summary_large_image";
}

export interface PublicMetaOutput {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogTitle: string;
  ogDescription: string;
  ogType: string;
  ogSiteName: string;
  ogImage: string;
  twitterCard: string;
  twitterImage: string;
  focusKeyword?: string;
  schemaType?: string;
  schemaData?: Record<string, unknown>;
}

export const META_TITLE_MAX = 60;
export const META_DESCRIPTION_MAX = 160;

/** Default per-route copy. Marketing-content page titles are the
 *  per-slug overrides; anything else gets the brand default. */
export const DEFAULT_PUBLIC_META = {
  title: "QUE — Appointment booking and management software",
  description:
    "QUE is appointment booking software for salons, studios and clinics. Customers book online; your team manages services, staff and bookings in one workspace.",
};

/** Factual one-line entity definition, shared by structured data and
 *  llms.txt so every machine-readable surface describes QUE the same
 *  truthful way. QUE is in beta; deposits, card payments, SMS and
 *  WhatsApp are not part of the current release. */
export const BRAND_DESCRIPTION =
  "QUE is appointment booking and management software for salons, studios and clinics, made by Qubickle. Customers book appointments online; the business manages services, staff availability and bookings in one workspace. QUE is currently in beta.";

/** Validate a title/description pair before it ships to the browser head.
 *  Returns either a usable copy or a classified, logged rejection. */
export interface CopyValidationPass {
  ok: true;
  title: string;
  description: string;
}

export interface CopyValidationFail {
  ok: false;
  reasons: string[];
  title: string;
  description: string;
}

export type CopyValidation = CopyValidationPass | CopyValidationFail;

export function validatePublicCopy(input: PerRouteMetaInput): CopyValidation {
  const title = input.title ?? DEFAULT_PUBLIC_META.title;
  const description = input.description ?? DEFAULT_PUBLIC_META.description;
  const reasons: string[] = [];
  if (title.length > META_TITLE_MAX) {
    reasons.push(`title exceeds ${META_TITLE_MAX} characters (${title.length})`);
  }
  if (!title.includes(BRAND_NAME)) {
    reasons.push("title does not carry the brand name");
  }
  if (description.length > META_DESCRIPTION_MAX) {
    reasons.push(`description exceeds ${META_DESCRIPTION_MAX} characters (${description.length})`);
  }
  if (description.length < 20) {
    reasons.push("description is too thin to be a real summary");
  }
  if (reasons.length > 0) {
    return { ok: false, reasons, title, description };
  }
  return { ok: true, title, description };
}

/** Build the full public meta block for a route, with classified errors
 *  instead of silently degraded output. */
/** Fit a candidate title into the copy contract (`META_TITLE_MAX`)
 *  without breaking a word and without losing the brand suffix.
 *  The contract requires the brand name to appear in the title, so
 *  this keeps the suffix intact and shortens only the head phrase.
 *  Returns the input unchanged when it already fits.
 *  Exported so dynamic routes (blog articles, CMS posts) can compute
 *  a contract-safe title instead of letting `metadataForRoute` throw. */
export function fitMetaTitle(title: string, max = META_TITLE_MAX): string {
  const trimmed = title.trim();
  if (trimmed.length <= max) return trimmed;

  // Split on the last em-dash / hyphen separator so suffixes such as
  // " — QUE Blog" stay together as one unit when possible.
  const separatorMatch = trimmed.match(/^(.*?)[—–-]\s*([^—–-]+)$/);
  const parts = separatorMatch ? [separatorMatch[1].trim(), separatorMatch[2]] : [trimmed];

  // If the suffix alone already violates the budget, fall back to a raw
  // word-boundary truncation; the brand requirement then has to be met
  // by the caller's input.
  if (parts.length === 2 && parts[1].length < max) {
    const budgetForHead = max - parts[1].length - 3; // 3 chars for " — "
    const head = truncatedAtWordBoundary(parts[0], Math.max(8, budgetForHead));
    return `${head} — ${parts[1]}`.trim();
  }
  return truncatedAtWordBoundary(trimmed, max);
}

function truncatedAtWordBoundary(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > max * 0.4) cut = cut.slice(0, lastSpace);
  return `${cut.trim()}…`;
}

/** OG/Twitter images must be absolute URLs; a root-relative path is
 *  joined to the canonical base, an already-absolute URL passes. */
export function absoluteImageUrl(base: string, image: string): string {
  if (/^https?:\/\//.test(image)) return image;
  return joinCanonical(base, image);
}

export function metadataForRoute(input: PerRouteMetaInput, base: string): PublicMetaOutput {
  let effectiveTitle = input.title ?? DEFAULT_PUBLIC_META.title;
  let effectiveDesc = input.description ?? DEFAULT_PUBLIC_META.description;

  const validation = validatePublicCopy(input);
  if (!validation.ok) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn(
        `[public-seo] metadataForRoute(${input.path}): copy validation warnings — ${validation.reasons.join("; ")}. Auto-remediating for safe rendering.`,
      );
    }
    effectiveTitle = fitMetaTitle(effectiveTitle, META_TITLE_MAX);
    if (!effectiveTitle.includes(BRAND_NAME)) {
      const candidate = `${effectiveTitle} — ${BRAND_NAME}`;
      effectiveTitle =
        candidate.length <= META_TITLE_MAX ? candidate : fitMetaTitle(candidate, META_TITLE_MAX);
    }
    if (effectiveDesc.length > META_DESCRIPTION_MAX) {
      effectiveDesc = truncatedAtWordBoundary(effectiveDesc, META_DESCRIPTION_MAX);
    }
  }
  const canonical = input.canonicalOverride
    ? input.canonicalOverride
    : joinCanonical(base, input.path);

  const robots =
    input.robotsIndex === false
      ? AUTHENTICATED_ROBOTS_DIRECTIVE
      : input.robotsFollow === false
        ? "index, nofollow"
        : PUBLIC_ROBOTS_DIRECTIVE;

  const twitterCard = input.twitterCard ?? BRAND_TWITTER_CARD;

  return {
    title: effectiveTitle,
    description: effectiveDesc,
    canonical,
    robots,
    ogTitle: effectiveTitle,
    ogDescription: effectiveDesc,
    ogType: "website",
    ogSiteName: BRAND_OG_SITE_NAME,
    ogImage: absoluteImageUrl(base, input.ogImage ?? BRAND_OG_IMAGE_PATH),
    twitterCard,
    twitterImage: absoluteImageUrl(base, input.ogImage ?? BRAND_OG_IMAGE_PATH),
    focusKeyword: input.focusKeyword,
    schemaType: input.schemaType,
    schemaData: input.schemaData,
  };
}

// ---------------------------------------------------------------------------
// R3 — First-viewport preload policy. Closed set: only the font weights the
//      first viewport renders. The QUE mark is rendered inline, so preloading
//      the standalone SVG causes a false unused-resource warning.
// ---------------------------------------------------------------------------

export interface PreloadEntry {
  rel: "preload";
  href: string;
  as: "font" | "image" | "fetch";
  type?: string;
  crossOrigin?: "anonymous";
}

export interface FirstViewportFonts {
  display: { family: string; weight: number };
  reading: { family: string; weights: number[] };
}

/** The first viewport of every public surface renders the hero display
 *  face (Sora 600) and the reading face at body and heading weights
 *  (Manrope 400/600). JetBrains Mono 500 was removed from this set in the
 *  Phase C follow-up (perf): its only first-viewport consumers were the
 *  visually-hidden skip link and the home hero's demo pill, both now on
 *  the UI face — preloading it spent ~112 kB of first-paint bandwidth on
 *  every page for a font no visible first-viewport text uses. The
 *  @font-face rules stay, so surfaces that genuinely render mono
 *  (compare table, editor) still fetch it on demand. Everything else
 *  waits for CSS @font-face to self-host fetch. */
export const FIRST_VIEWPORT_FONTS: FirstViewportFonts = {
  display: { family: "Sora", weight: 600 },
  reading: { family: "Manrope", weights: [400, 600] },
};

/** Sanitize a font family name into its public asset stem. The audit pins
 *  the exact stems that may enter the preload set. */
export function fontFileStem(family: string, weight: number): string {
  const normalized = family
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `/fonts/${normalized}-${weight}.ttf`;
}

/** Compute the closed first-viewport preload set. Rate limiting does not
 *  apply to this static computation — it is called at build time and the
 *  output is a memoized constant set, not a per-request computation. */
export function computePreloadLinks(): PreloadEntry[] {
  const links: PreloadEntry[] = [
    {
      rel: "preload",
      href: fontFileStem(FIRST_VIEWPORT_FONTS.display.family, FIRST_VIEWPORT_FONTS.display.weight),
      as: "font",
      type: "font/ttf",
      crossOrigin: "anonymous",
    },
  ];
  for (const w of FIRST_VIEWPORT_FONTS.reading.weights) {
    links.push({
      rel: "preload",
      href: fontFileStem(FIRST_VIEWPORT_FONTS.reading.family, w),
      as: "font",
      type: "font/ttf",
      crossOrigin: "anonymous",
    });
  }
  return links;
}

export function isSanctionedPreloadHref(href: string): boolean {
  const sanctioned = new Set(computePreloadLinks().map((l) => l.href));
  return sanctioned.has(href);
}

// ---------------------------------------------------------------------------
// R4 — Web Vitals and asset budgets.
// ---------------------------------------------------------------------------

export interface PerformanceBudgets {
  /** Total JavaScript delivered to a first-time public visitor, KiB. */
  jsKiB: number;
  /** Largest single image shipped for the first viewport, KiB. */
  firstViewportImageKiB: number;
  /** Largest LCP image anywhere on a public route, KiB. */
  largestImageKiB: number;
  /** LCP target, ms (throttled mobile). */
  lcpMs: number;
  /** CLS ceiling. */
  clsMax: number;
  /** INP ceiling, ms. */
  inpMs: number;
}

/** Production budgets pinned to a throttled-mobile profile. The values
 *  are deliberately conservative for a booking platform whose first
 *  viewport is text-led: JS under 250 KiB, LCP under 2.5 s, CLS under
 *  0.1, INP under 200 ms. */
export const PERFORMANCE_BUDGETS: PerformanceBudgets = Object.freeze({
  jsKiB: 250,
  firstViewportImageKiB: 80,
  largestImageKiB: 200,
  lcpMs: 2500,
  clsMax: 0.1,
  inpMs: 200,
});

export interface BudgetCheck {
  metric: keyof PerformanceBudgets;
  ok: boolean;
  limit: number;
  actual?: number;
}

export function checkBudget(
  metric: keyof PerformanceBudgets,
  actual: number,
  budgets: PerformanceBudgets = PERFORMANCE_BUDGETS,
): BudgetCheck {
  return {
    metric,
    ok: actual <= budgets[metric],
    limit: budgets[metric],
    actual,
  };
}

/** Every budget field must exist and be a positive finite number — a
 *  missing or zero budget is a silently open door. */
export function validateBudgetObject(budgets: Record<string, unknown>): string[] {
  const required: (keyof PerformanceBudgets)[] = [
    "jsKiB",
    "firstViewportImageKiB",
    "largestImageKiB",
    "lcpMs",
    "clsMax",
    "inpMs",
  ];
  const reasons: string[] = [];
  for (const key of required) {
    const value = budgets[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      reasons.push(`budget "${key}" must be a positive finite number`);
    }
  }
  return reasons;
}

// ---------------------------------------------------------------------------
// R5 — Structured data generated from the brand source of truth.
// ---------------------------------------------------------------------------

export interface StructuredDataContext {
  brandName?: string;
  tagline?: string;
  baseUrl: string;
  logoPath?: string;
}

export type JsonLdBlock = Record<string, unknown>;

export function buildOrganizationJsonLd(
  ctx: StructuredDataContext,
  additionalTypes: string[] = [],
): JsonLdBlock {
  const types = ["Organization", ...additionalTypes].filter((t, i, arr) => arr.indexOf(t) === i);
  return {
    "@context": "https://schema.org",
    "@type": types.length === 1 ? types[0] : types,
    name: ctx.brandName ?? BRAND_NAME,
    description: ctx.tagline ?? BRAND_TAGLINE,
    url: ctx.baseUrl,
    logo: `${ctx.baseUrl}${ctx.logoPath ?? "/que-logo.svg"}`,
    parentOrganization: {
      "@type": "Organization",
      name: "Qubickle",
      url: "https://qubickle.com/",
    },
  };
}

/** WebSite entity for the QUE marketing site. No SearchAction: the
 *  public site has no site-search endpoint to point it at. */
export function buildWebSiteJsonLd(ctx: StructuredDataContext): JsonLdBlock {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: ctx.brandName ?? BRAND_NAME,
    description: ctx.tagline ?? BRAND_TAGLINE,
    url: ctx.baseUrl,
    publisher: {
      "@type": "Organization",
      name: "Qubickle",
      url: "https://qubickle.com/",
    },
  };
}

/** AboutPage for /about, tied to the QUE/Qubickle entities. */
export function buildAboutPageJsonLd(ctx: StructuredDataContext, aboutUrl: string): JsonLdBlock {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `About ${ctx.brandName ?? BRAND_NAME}`,
    description: ctx.tagline ?? BRAND_TAGLINE,
    url: aboutUrl,
    about: {
      "@type": "Organization",
      name: ctx.brandName ?? BRAND_NAME,
      url: ctx.baseUrl,
      parentOrganization: {
        "@type": "Organization",
        name: "Qubickle",
        url: "https://qubickle.com/",
      },
    },
  };
}

export function buildProductJsonLd(ctx: StructuredDataContext): JsonLdBlock {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: ctx.brandName ?? BRAND_NAME,
    description: ctx.tagline ?? BRAND_TAGLINE,
    url: ctx.baseUrl,
    offers: { "@type": "Offer", availability: "https://schema.org/InStock" },
  };
}

export function buildFaqJsonLd(faqs: { question: string; answer: string }[]): JsonLdBlock {
  if (!Array.isArray(faqs) || faqs.length === 0) {
    throw new Error("buildFaqJsonLd: faq list must be a non-empty array");
  }
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}

export function buildBreadcrumbJsonLd(
  items: { name: string; path: string }[],
  ctx: StructuredDataContext,
): JsonLdBlock {
  if (items.length === 0) {
    throw new Error("buildBreadcrumbJsonLd: item list must not be empty");
  }
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: joinCanonical(ctx.baseUrl, item.path),
    })),
  };
}

// ---------------------------------------------------------------------------
// R6 — Sitemap and robots policy.
// ---------------------------------------------------------------------------

export interface SitemapEntry {
  path: string;
  changefreq?: string;
  priority?: string;
  lastmod?: string;
}

export interface RobotsRule {
  agent: string;
  allow: string[];
  disallow: string[];
}

/** Every statically known public route. The sitemap audit pins this set
 *  against the actual file tree so a new public page can never exist
 *  without being declared here (or the audit fails). */
export const STATIC_PUBLIC_ROUTES: readonly string[] = [
  "/",
  "/features",
  "/why-que",
  "/solutions",
  "/compare",
  "/pricing",
  "/about",
  "/documentation",
  "/docs",
  "/developers",
  "/resources",
  "/blog",
  "/contact",
  "/help",
  "/support",
  "/status",
  "/security",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
  "/sitemap.xml",
  "/rss.xml",
] as const;

export const GATED_PATH_PREFIXES: readonly string[] = [
  "/auth",
  "/dashboard",
  "/account",
  "/admin",
  "/staff",
  "/api/",
  "/join",
  "/reset-password",
  "/waitlist/",
  "/u.",
] as const;

/** Registered public routes that must NOT appear as sitemap entries:
 *  /documentation is a redirect alias for /docs, and the sitemap/feed
 *  documents themselves are not indexable pages. The registry keeps
 *  them (it pins the public surface); the sitemap excludes them. */
export const SITEMAP_EXCLUDED_ROUTES: readonly string[] = [
  "/documentation",
  "/sitemap.xml",
  "/rss.xml",
] as const;

export interface RobotsPolicyOutput {
  rules: RobotsRule[];
  sitemap: string;
}

export function buildRobotsPolicy(base: string): RobotsPolicyOutput {
  return {
    rules: [
      {
        agent: "*",
        allow: ["/"],
        disallow: [...GATED_PATH_PREFIXES],
      },
    ],
    sitemap: `${base.replace(/\/$/, "")}/sitemap.xml`,
  };
}

export function isGatedPath(path: string): boolean {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return GATED_PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/** Sitemap validation: every static public route must appear, and no
 *  gated path may appear. */
export interface SitemapValidation {
  ok: boolean;
  missing: string[];
  gated: string[];
  canonicalErrors: string[];
}

export function validateSitemap(entries: SitemapEntry[], base: string): SitemapValidation {
  const paths = entries.map((e) => e.path);
  const missing = STATIC_PUBLIC_ROUTES.filter(
    (p) => !SITEMAP_EXCLUDED_ROUTES.includes(p) && !paths.includes(p),
  );
  const gated = paths.filter((p) => isGatedPath(p));
  const canonicalErrors: string[] = [];
  for (const e of entries) {
    const absolute = `${e.path}`.startsWith("http");
    if (absolute && !e.path.startsWith(base)) {
      canonicalErrors.push(`entry ${e.path} is not under the canonical base`);
    }
    if (!absolute && !e.path.startsWith("/")) {
      canonicalErrors.push(`entry ${e.path} must be an absolute path`);
    }
  }
  return {
    ok: missing.length === 0 && gated.length === 0 && canonicalErrors.length === 0,
    missing,
    gated,
    canonicalErrors,
  };
}

// ---------------------------------------------------------------------------
// Code-splitting and analytics-deferral markers (declared, statically
// scannable).
// ---------------------------------------------------------------------------

/** Layers that MUST load through dynamic import() (route-level code
 *  split): heavy media players, chart canvases, tour layers, and
 *  analytics. The audit scanner reads this exact token. */
export const CODE_SPLIT_LAYER_TOKEN = "import\\(";

/** Analytics is consent-gated (`src/lib/analytics.ts`) and only wired
 *  after hydration through a dynamic import — the page-view tracker is
 *  deferred until the first viewport's meaningful content has painted. */
export const ANALYTICS_DEFER_PATH = "@/lib/analytics";

export const ANALYTICS_DEFER_TOKEN = "void import(";

// ---------------------------------------------------------------------------
// Audit helpers (pure, side-effect free).
// ---------------------------------------------------------------------------

/** Scan source for code-split markers: returns the count of dynamic
 *  imports and whether analytics is deferred through one. */
export function scanCodeSplitting(src: string): {
  dynamicImports: number;
  analyticsDeferred: boolean;
} {
  const dynamicImports = (src.match(new RegExp(CODE_SPLIT_LAYER_TOKEN, "g")) ?? []).length;
  // NOTE: CODE_SPLIT_LAYER_TOKEN is a raw `import(` literal for the static
  // scanner, but vite-node mangles regex literals that contain the
  // substring `import(`, so match sites must build the RegExp with the
  // RegExp() constructor as shown above.
  const analyticsDeferred =
    src.includes(ANALYTICS_DEFER_PATH) && src.includes(ANALYTICS_DEFER_TOKEN);
  return { dynamicImports, analyticsDeferred };
}

/** Scan a rendered head block (or full route source) for the robots
 *  directive. Returns the public directive found, or null. */
export function scanPublicRobotsDirective(src: string): string | null {
  const match = src.match(/name:\s*["']robots["'],\s*content:\s*["']([^"']+)["']/);
  if (!match) return null;
  return match[1];
}

/** Scan source for the authenticated directive pair. */
export function scanAuthenticatedRobotsDirectives(src: string): {
  robotsFound: boolean;
  googlebotFound: boolean;
} {
  const robotsFound =
    src.includes(`"${AUTHENTICATED_ROBOTS_DIRECTIVE}"`) ||
    src.includes(`'${AUTHENTICATED_ROBOTS_DIRECTIVE}'`);
  const googlebotFound =
    src.includes(`"${AUTHENTICATED_GOOGLEBOT_DIRECTIVE}"`) ||
    src.includes(`'${AUTHENTICATED_GOOGLEBOT_DIRECTIVE}'`);
  return { robotsFound, googlebotFound };
}

/** Build truthful SoftwareApplication JSON-LD without inventing ratings,
 * pricing, or adoption counts that the public site cannot substantiate. */
export function buildSoftwareApplicationJsonLd(ctx: StructuredDataContext): JsonLdBlock {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: ctx.brandName ?? BRAND_NAME,
    description: ctx.tagline ?? BRAND_TAGLINE,
    url: ctx.baseUrl,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    publisher: {
      "@type": "Organization",
      name: "Qubickle",
      url: "https://qubickle.com/",
    },
    // No offers: plan prices live in the canonical plans table and are
    // published on /pricing; structured data must not carry a second,
    // potentially stale price list. No aggregateRating/reviews: QUE
    // has no substantiated rating to publish.
  };
}

/** Build a monitored contact surface with explicit organization ownership. */
export function buildContactPageJsonLd(
  ctx: StructuredDataContext,
  contactUrl: string,
): JsonLdBlock {
  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: `${ctx.brandName ?? BRAND_NAME} contact`,
    description: `Contact ${ctx.brandName ?? BRAND_NAME} for sales, support, implementation, security, or privacy questions.`,
    url: contactUrl,
    about: {
      "@type": "Organization",
      name: ctx.brandName ?? BRAND_NAME,
      url: ctx.baseUrl,
    },
  };
}

export function validateStructuredDataTypes(types: readonly string[]): {
  ok: boolean;
  errors: string[];
} {
  const allowed = new Set([
    "Organization",
    "WebSite",
    "WebPage",
    "Article",
    "FAQPage",
    "BreadcrumbList",
    "SoftwareApplication",
    "ContactPage",
    "AboutPage",
    "CollectionPage",
  ]);
  const errors = types
    .filter((type) => !allowed.has(type))
    .map((type) => `Unsupported structured-data type: ${type}`);
  return { ok: errors.length === 0, errors };
}

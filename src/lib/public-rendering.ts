/**
 * §193 Social Image Defaults — static per-site OG image + featured-image fallback.
 *
 * Resolution order (first non-null wins):
 *  1. Explicit seo_meta.og_image (per-object override)
 *  2. Per-post featuredImageUrl / per-page seoOgImage
 *  3. seoSettings.default_og_image (tenant-wide OG default)
 *  4. company.hero_image_url (hero fallback)
 *  5. Platform-generated SVG: /api/public/og/<slug>.svg
 *
 * The platform SVG (slot 5) is ALWAYS an absolute URL because it uses the
 * request origin or a hardcoded platform apex. Dynamic OG image generation
 * (canvas/png) is explicitly deferred per ADR.
 *
 * §194 Index Hygiene — noindex guards.
 *
 * `buildRobotsDirective` computes the final robots string based on:
 *  - Post/page status: only `published` may be indexed
 *  - Maintenance mode → noindex,nofollow
 *  - per-object seo_meta.robots_index / robots_follow overrides
 *  - Global PUBLIC_ROBOTS_DIRECTIVE (contract from public-seo.ts)
 *
 * `consistencyCheckSitemap` verifies that every URL in the sitemap:
 *  - Has a page/post with status=published and robots_index != false
 *  - Warns (does not throw) on inconsistencies — the audit report surfaces them
 */

import { PUBLIC_ROBOTS_DIRECTIVE, AUTHENTICATED_ROBOTS_DIRECTIVE } from "@/lib/public-seo";

// ---------------------------------------------------------------------------
// §193 — Social image resolution
// ---------------------------------------------------------------------------

export interface SocialImageOptions {
  /** Per-object OG image override (from seo_meta) */
  seoMetaOgImage?: string | null;
  /** Post featured image or page OG image */
  contentImage?: string | null;
  /** Tenant-wide default OG image (from seo_settings) */
  defaultOgImage?: string | null;
  /** Company hero image fallback */
  heroImage?: string | null;
  /** Company slug — used to build the platform SVG fallback URL */
  companySlug: string;
  /** Absolute origin (e.g. https://que-clinic.qubickle.com) */
  origin?: string;
}

/**
 * Resolves the best available OG/social image for a page or post.
 * Always returns an absolute URL or null.
 */
export function resolveSocialImage(opts: SocialImageOptions): string | null {
  const {
    seoMetaOgImage,
    contentImage,
    defaultOgImage,
    heroImage,
    companySlug,
    origin = "",
  } = opts;

  const toAbsolute = (url: string | null | undefined): string | null => {
    if (!url) return null;
    if (/^https?:\/\//i.test(url)) return url;
    // Relative path: prepend origin
    if (origin) return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
    return null; // Can't make absolute without origin — skip
  };

  // Priority chain
  const candidates = [
    toAbsolute(seoMetaOgImage),
    toAbsolute(contentImage),
    toAbsolute(defaultOgImage),
    toAbsolute(heroImage),
  ];

  for (const candidate of candidates) {
    if (candidate) return candidate;
  }

  // Final fallback: platform-generated SVG (always resolvable)
  const svgBase = origin || `https://${companySlug}.qubickle.com`;
  return `${svgBase}/api/public/og/${encodeURIComponent(companySlug)}.svg`;
}

// ---------------------------------------------------------------------------
// §193 — Twitter card type resolution
// ---------------------------------------------------------------------------

export type TwitterCardType = "summary" | "summary_large_image" | "app" | "player";

/**
 * Resolves the appropriate Twitter card type. If a large image is available,
 * prefer `summary_large_image`; otherwise fall back to `summary`.
 */
export function resolveTwitterCard(override?: string | null, hasImage?: boolean): TwitterCardType {
  if (override === "summary_large_image" || override === "app" || override === "player") {
    return override as TwitterCardType;
  }
  if (override === "summary") return "summary";
  return hasImage ? "summary_large_image" : "summary";
}

// ---------------------------------------------------------------------------
// §194 — Robots directive builder
// ---------------------------------------------------------------------------

export interface RobotsOptions {
  /** Content status: only "published" is indexable */
  contentStatus?: "published" | "draft" | "review" | "trashed" | "scheduled" | null;
  /** Whether the site is in maintenance mode */
  isMaintenanceMode?: boolean;
  /** Per-object robots_index override from seo_meta */
  robotsIndex?: boolean | null;
  /** Per-object robots_follow override from seo_meta */
  robotsFollow?: boolean | null;
  /** True for preview routes (/preview/:token) */
  isPreviewRoute?: boolean;
  /** True for routes that should always be noindexed (auth, dashboard, account) */
  isPrivateRoute?: boolean;
}

/**
 * Computes the final robots meta directive.
 *
 * - Preview routes → noindex,nofollow (always)
 * - Private/auth routes → noindex,nofollow (always)
 * - Maintenance mode → noindex,nofollow
 * - Non-published content → noindex,follow
 * - Explicit per-object override → respected
 * - Default → PUBLIC_ROBOTS_DIRECTIVE ("index,follow")
 */
export function buildRobotsDirective(opts: RobotsOptions = {}): string {
  const {
    contentStatus,
    isMaintenanceMode = false,
    robotsIndex,
    robotsFollow,
    isPreviewRoute = false,
    isPrivateRoute = false,
  } = opts;

  // Hard gates — these override everything
  if (isPreviewRoute || isPrivateRoute) return AUTHENTICATED_ROBOTS_DIRECTIVE;
  if (isMaintenanceMode) return "noindex,nofollow";

  // Content status gate — trashed / draft / review / scheduled → noindex
  if (contentStatus && contentStatus !== "published") {
    const follow = robotsFollow === false ? "nofollow" : "follow";
    return `noindex,${follow}`;
  }

  // Per-object override
  if (robotsIndex === false || robotsFollow === false) {
    const indexPart = robotsIndex === false ? "noindex" : "index";
    const followPart = robotsFollow === false ? "nofollow" : "follow";
    return `${indexPart},${followPart}`;
  }

  // Explicit noindex via seo_meta (set by user in SEO settings)
  if (robotsIndex === false) return `noindex,follow`;

  return PUBLIC_ROBOTS_DIRECTIVE;
}

// ---------------------------------------------------------------------------
// §194 — Sitemap / robots consistency check (used by crawl audit)
// ---------------------------------------------------------------------------

export interface SitemapConsistencyIssue {
  url: string;
  issue: "noindex_in_sitemap" | "unpublished_in_sitemap" | "trashed_in_sitemap";
  severity: "warning" | "error";
}

export interface PageForConsistency {
  url: string;
  status?: string | null;
  robotsIndex?: boolean | null;
}

/**
 * Checks that all URLs in the provided sitemap list are consistent:
 *  - Must be published
 *  - Must not have robots_index = false
 *
 * Returns issues array. Empty array = fully consistent.
 */
export function consistencyCheckSitemap(
  sitemapUrls: string[],
  pages: PageForConsistency[],
): SitemapConsistencyIssue[] {
  const pageByUrl = new Map<string, PageForConsistency>();
  for (const p of pages) pageByUrl.set(p.url, p);

  const issues: SitemapConsistencyIssue[] = [];
  const urlSet = new Set(sitemapUrls);

  for (const url of urlSet) {
    const page = pageByUrl.get(url);
    if (!page) continue;

    if (page.status === "trashed") {
      issues.push({ url, issue: "trashed_in_sitemap", severity: "error" });
    } else if (page.status && page.status !== "published") {
      issues.push({ url, issue: "unpublished_in_sitemap", severity: "warning" });
    } else if (page.robotsIndex === false) {
      issues.push({ url, issue: "noindex_in_sitemap", severity: "error" });
    }
  }

  return issues;
}

// ---------------------------------------------------------------------------
// §194 — Canonical host redirect detector
// ---------------------------------------------------------------------------

export interface CanonicalHostIssue {
  type: "www_without_redirect" | "apex_without_redirect" | "mixed_host";
  host: string;
  expectedHost: string;
  message: string;
}

/**
 * Verifies that the incoming request host matches the company's canonical host.
 * Used by middleware to detect www ↔ apex inconsistencies.
 *
 * Returns null if the host is canonical, or an issue descriptor if a redirect
 * is needed. The actual redirect is performed at the edge (Cloudflare Worker /
 * nginx), but this function provides the application-level signal.
 */
export function checkCanonicalHost(host: string, canonicalHost: string): CanonicalHostIssue | null {
  const clean = host.split(":")[0].toLowerCase();
  const expected = canonicalHost.split(":")[0].toLowerCase();

  if (clean === expected) return null;

  // www → apex redirect needed
  if (clean === `www.${expected}`) {
    return {
      type: "www_without_redirect",
      host: clean,
      expectedHost: expected,
      message: `www.${expected} should redirect 301 to ${expected}`,
    };
  }

  // apex → www redirect needed (if site prefers www)
  if (expected.startsWith("www.") && clean === expected.replace(/^www\./, "")) {
    return {
      type: "apex_without_redirect",
      host: clean,
      expectedHost: expected,
      message: `${clean} should redirect 301 to ${expected}`,
    };
  }

  return {
    type: "mixed_host",
    host: clean,
    expectedHost: expected,
    message: `Unexpected host ${clean} — expected ${expected}`,
  };
}

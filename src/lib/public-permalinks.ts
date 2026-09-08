/**
 * §189 Public permalinks engine — parent-nested permalinks, trailing-slash policy,
 * and hierarchy resolution.
 *
 * Implements:
 *  - Parent-nested permalink construction: walks the parent_id chain to build
 *    hierarchical URLs (e.g. /u/acme/services/massage/deep-tissue).
 *  - Permalinks resolution: matches arbitrary depth paths against tenant pages.
 *  - Trailing-slash policy: normalizes pathnames, strips redundant slashes,
 *    and produces consistent canonical URLs across all public routes.
 *  - Reserved route collision guard: protects system sub-routes (book, blog,
 *    login, account, booking).
 */

export interface PageHierarchyItem {
  id: string;
  slug: string;
  parent_id?: string | null;
  title?: string;
  status?: string;
}

/**
 * Reserved public route slugs under `/u/$slug/` that cannot be hijacked by a page.
 */
export const RESERVED_TENANT_SLUGS = new Set([
  "book",
  "blog",
  "login",
  "account",
  "booking",
  "feed",
  "rss",
  "sitemap",
  "404",
  "api",
]);

/**
 * Checks if a given path segment or initial segment is a reserved system route.
 */
export function isReservedTenantPath(path: string): boolean {
  if (!path) return false;
  const firstSegment = path.replace(/^\/+/, "").split("/")[0]?.toLowerCase() ?? "";
  return RESERVED_TENANT_SLUGS.has(firstSegment);
}

/**
 * Normalizes a URL pathname according to QUE's trailing-slash policy:
 *  - Root `/` is preserved as `/`.
 *  - Multi-slashes are collapsed (`//` -> `/`).
 *  - Trailing slashes are stripped on all sub-routes (`/about/` -> `/about`).
 *  - Leading slash is guaranteed.
 */
export function normalizePath(rawPath: string): string {
  if (!rawPath || rawPath === "/") return "/";
  // Collapse duplicate slashes
  let cleaned = rawPath.replace(/\/+/g, "/");
  // Ensure leading slash
  if (!cleaned.startsWith("/")) cleaned = "/" + cleaned;
  // Strip trailing slash if longer than 1 character
  if (cleaned.length > 1 && cleaned.endsWith("/")) {
    cleaned = cleaned.slice(0, -1);
  }
  return cleaned;
}

/**
 * Normalizes a canonical URL: guarantees an absolute URL with valid origin
 * and applies the trailing-slash policy to the pathname portion.
 */
export function normalizeCanonicalUrl(origin: string, path: string): string {
  const normPath = normalizePath(path);
  if (!origin) return normPath;
  const cleanOrigin = origin.replace(/\/+$/, "");
  return `${cleanOrigin}${normPath}`;
}

/**
 * Resolves the parent-nested permalink for a specific page by walking up its
 * `parent_id` chain. Guards against infinite cycles and excessive depth (max 10).
 */
export function buildPagePermalink(
  pageId: string,
  pagesById: Map<string, PageHierarchyItem>,
): string | null {
  const target = pagesById.get(pageId);
  if (!target) return null;

  const segments: string[] = [target.slug];
  const visited = new Set<string>([pageId]);
  let currentParentId = target.parent_id;
  let depth = 0;

  while (currentParentId && depth < 10) {
    if (visited.has(currentParentId)) {
      // Cycle detected — fallback to leaf slug
      break;
    }
    visited.add(currentParentId);
    const parent = pagesById.get(currentParentId);
    if (!parent) break;

    segments.unshift(parent.slug);
    currentParentId = parent.parent_id;
    depth++;
  }

  return segments.join("/");
}

/**
 * Computes the full parent-nested permalinks map for a list of pages.
 * Returns a map of `pageId -> fullPermalinkPath` (e.g. "services/massage").
 */
export function buildAllPagePermalinks(
  pages: PageHierarchyItem[],
): Map<string, string> {
  const pagesById = new Map<string, PageHierarchyItem>();
  for (const page of pages) {
    pagesById.set(page.id, page);
  }

  const result = new Map<string, string>();
  for (const page of pages) {
    const permalink = buildPagePermalink(page.id, pagesById);
    if (permalink) {
      result.set(page.id, permalink);
    }
  }
  return result;
}

export interface PermalinkResolutionResult<T extends PageHierarchyItem = PageHierarchyItem> {
  page: T;
  /** True if the requested path matches the canonical nested permalink exactly */
  isExactMatch: boolean;
  /** The canonical parent-nested permalink path (e.g. "services/massage") */
  canonicalPermalink: string;
  /** Segments of the breadcrumb chain from root ancestor to leaf */
  breadcrumbs: Array<{ id: string; slug: string; title: string; permalink: string }>;
}

/**
 * Resolves a requested page path against a tenant's pages.
 * Handles:
 *  1. Exact parent-nested path match (e.g. "services/massage")
 *  2. Single-segment leaf slug match (e.g. "massage") — flags `isExactMatch: false`
 *     if the page has parents, so caller can redirect to the canonical path!
 *  3. Computes breadcrumbs for the full ancestor hierarchy.
 */
export function resolvePageByPermalink<T extends PageHierarchyItem = PageHierarchyItem>(
  requestedPath: string,
  pages: T[],
): PermalinkResolutionResult<T> | null {
  if (!requestedPath || pages.length === 0) return null;

  // Clean requested path: strip leading/trailing slashes
  const cleanPath = requestedPath.replace(/^\/+|\/+$/g, "");
  const pagesById = new Map<string, T>();
  for (const p of pages) pagesById.set(p.id, p);

  const permalinks = buildAllPagePermalinks(pages);

  // 1. Try exact permalink match first (highest priority)
  for (const [pageId, permalink] of permalinks.entries()) {
    if (permalink.toLowerCase() === cleanPath.toLowerCase()) {
      const page = pagesById.get(pageId)!;
      return {
        page,
        isExactMatch: true,
        canonicalPermalink: permalink,
        breadcrumbs: buildBreadcrumbsForPage(page, pagesById, permalinks),
      };
    }
  }

  // 2. Fallback: match by bare slug (e.g. user requested "massage" directly)
  const pathSegments = cleanPath.split("/").filter(Boolean);
  const leafSlug = pathSegments[pathSegments.length - 1]?.toLowerCase();

  for (const page of pages) {
    if (page.slug.toLowerCase() === leafSlug) {
      const canonical = permalinks.get(page.id) ?? page.slug;
      return {
        page,
        isExactMatch: cleanPath.toLowerCase() === canonical.toLowerCase(),
        canonicalPermalink: canonical,
        breadcrumbs: buildBreadcrumbsForPage(page, pagesById, permalinks),
      };
    }
  }

  return null;
}

/**
 * Helper: generates structured breadcrumb chain from root ancestor down to current page.
 */
function buildBreadcrumbsForPage<T extends PageHierarchyItem>(
  page: T,
  pagesById: Map<string, T>,
  permalinks: Map<string, string>,
): Array<{ id: string; slug: string; title: string; permalink: string }> {
  const chain: T[] = [page];
  const visited = new Set<string>([page.id]);
  let parentId = page.parent_id;

  while (parentId && chain.length < 10) {
    if (visited.has(parentId)) break;
    visited.add(parentId);
    const parent = pagesById.get(parentId);
    if (!parent) break;
    chain.unshift(parent);
    parentId = parent.parent_id;
  }

  return chain.map((item) => ({
    id: item.id,
    slug: item.slug,
    title: item.title ?? item.slug,
    permalink: permalinks.get(item.id) ?? item.slug,
  }));
}

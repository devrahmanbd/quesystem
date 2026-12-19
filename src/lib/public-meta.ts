/**
 * Phase 3.4 — Shared per-route head metadata helper.
 *
 * Every public route that wants the governed meta block imports
 * `publicMetaFor(path, overrides?)` and spreads the result into its
 * `head()` meta array. This keeps titles decentralized (each route owns
 * its copy) while canonicals, robots directives, and Open Graph blocks
 * are produced by the public-seo contract and validated before they ship.
 *
 * Authenticated routes do NOT use this helper: they inherit
 * `noindex, nofollow, noarchive` from the `_authenticated` layout head
 * (`src/routes/_authenticated.tsx`).
 */

import {
  BRAND_DESCRIPTION,
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  metadataForRoute,
  resolveCanonicalBase,
  type PublicMetaOutput,
} from "@/lib/public-seo";

export interface PublicMetaOverrides {
  title?: string;
  description?: string;
  ogImage?: string;
  /** Optional keyword list. Emitted as a single `keywords` meta tag, joined
   *  with ", ". Pages that do not declare keywords render none — see the
   *  site-wide keyword map in `src/lib/seo-keywords.ts`. */
  keywords?: string[];
}

/** Canonical link entry for a route head() links array. This must be
 *  a real <link rel="canonical">: putting rel/href in the meta array
 *  renders <meta rel="canonical">, which search engines ignore. */
export function canonicalLink(path: string): { rel: string; href: string } {
  let base = "https://que.qubickle.com";
  try {
    base = resolveCanonicalBase().url;
  } catch {
    // Production origin fallback, matching publicMetaFor.
  }
  const clean = path.startsWith("/") ? path : `/${path}`;
  return { rel: "canonical", href: `${base.replace(/\/$/, "")}${clean}` };
}

export interface PublicMetaHeadMeta {
  title?: string;
  name?: string;
  property?: string;
  content?: string;
  rel?: string;
  href?: string;
}

/** Build the TanStack head meta array for a public route. Over-length
 *  titles or descriptions throw here (classified in
 *  `validatePublicCopy`) so the audit catches bad copy instead of the
 *  browser silently truncating it. */
export function publicMetaFor(
  path: string,
  overrides: PublicMetaOverrides = {},
): PublicMetaHeadMeta[] {
  let base = "";
  try {
    base = resolveCanonicalBase().url;
  } catch {
    // No env/request base (local run): canonicals and OG URLs still
    // point at the production origin rather than rendering relative
    // URLs that search engines and social scrapers cannot use.
    base = "https://que.qubickle.com";
  }
  const meta: PublicMetaOutput = metadataForRoute(
    {
      path,
      title: overrides.title,
      description: overrides.description,
      ogImage: overrides.ogImage,
    },
    base,
  );
  const keywords = overrides.keywords?.filter(Boolean).join(", ") ?? "";
  const out: PublicMetaHeadMeta[] = [
    { title: meta.title },
    { name: "description", content: meta.description },
    ...(keywords ? [{ name: "keywords", content: keywords }] : []),
    { name: "robots", content: meta.robots },
    { property: "og:title", content: meta.ogTitle },
    { property: "og:description", content: meta.ogDescription },
    { property: "og:type", content: meta.ogType },
    { property: "og:site_name", content: meta.ogSiteName },
    { property: "og:image", content: meta.ogImage },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    {
      property: "og:image:alt",
      content: "QUE — appointment booking software for salons, studios and clinics",
    },
    { property: "og:url", content: meta.canonical },
    { name: "twitter:card", content: meta.twitterCard },
    { name: "twitter:title", content: meta.ogTitle },
    { name: "twitter:description", content: meta.ogDescription },
    { name: "twitter:image", content: meta.twitterImage },
    {
      name: "twitter:image:alt",
      content: "QUE — appointment booking software for salons, studios and clinics",
    },
  ];
  return out;
}

/** BreadcrumbList JSON-LD script entry for a nested public page.
 *  SSR only: the client head re-run would otherwise append a second
 *  copy on navigation. Items are [name, path] pairs from Home. */
export function breadcrumbScripts(
  items: Array<[string, string]>,
): Array<{ type: string; children: string }> {
  if (typeof window !== "undefined") return [];
  const data = buildBreadcrumbJsonLd(
    items.map(([name, path]) => ({ name, path })),
    { baseUrl: "https://que.qubickle.com" },
  );
  return [
    ...siteStructuredDataScripts(),
    { type: "application/ld+json", children: JSON.stringify(data) },
  ];
}

/** Site-wide Organization + SoftwareApplication JSON-LD, SSR only.
 *  TanStack child-route head scripts replace the root head scripts, so
 *  every public route that declares its own scripts must carry these
 *  explicitly or they silently never render. */
export function siteStructuredDataScripts(): Array<{ type: string; children: string }> {
  if (typeof window !== "undefined") return [];
  const ctx = { baseUrl: "https://que.qubickle.com", tagline: BRAND_DESCRIPTION };
  return jsonLdScripts([buildOrganizationJsonLd(ctx), buildSoftwareApplicationJsonLd(ctx)]);
}

/** One JSON-LD script entry, SSR only (see breadcrumbScripts). */
export function jsonLdScripts(
  blocks: Array<Record<string, unknown>>,
): Array<{ type: string; children: string }> {
  if (typeof window !== "undefined") return [];
  return blocks.map((data) => ({
    type: "application/ld+json",
    children: JSON.stringify(data),
  }));
}

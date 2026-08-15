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

import { metadataForRoute, resolveCanonicalBase, type PublicMetaOutput } from "@/lib/public-seo";

export interface PublicMetaOverrides {
  title?: string;
  description?: string;
  ogImage?: string;
}

export interface PublicMetaHeadMeta {
  title?: string;
  name?: string;
  property?: string;
  content?: string;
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
    // No canonical base available (local run without env): render the
    // rest of the block without a canonical link.
    base = "";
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
  const out: PublicMetaHeadMeta[] = [
    { title: meta.title },
    { name: "description", content: meta.description },
    { name: "robots", content: meta.robots },
    { property: "og:title", content: meta.ogTitle },
    { property: "og:description", content: meta.ogDescription },
    { property: "og:type", content: meta.ogType },
    { property: "og:site_name", content: meta.ogSiteName },
    { property: "og:image", content: meta.ogImage },
    { property: "og:url", content: meta.canonical },
    { name: "twitter:card", content: meta.twitterCard },
    { name: "twitter:image", content: meta.twitterImage },
  ];
  return out;
}

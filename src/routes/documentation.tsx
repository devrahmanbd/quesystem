import { createFileRoute, redirect } from "@tanstack/react-router";
import { canonicalLink, publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

/**
 * /documentation — legacy hub, unified into the governed /docs surface.
 *
 * Redirect semantics:
 * - /documentation?doc=webhooks → /docs/webhooks
 * - /documentation?doc=getting-started → /docs/introduction (legacy alias)
 * - /documentation                → /docs
 *
 * Kept as a route (rather than deleted) so existing bookmarks and search
 * indexes that still point at /documentation land somewhere sensible under
 * the new canonical documentation product.
 */
export const Route = createFileRoute("/documentation")({
  validateSearch: (search: Record<string, unknown>) => ({
    doc: typeof search.doc === "string" ? search.doc : undefined,
  }),
  beforeLoad: ({ search }) => {
    const doc = search.doc ?? undefined;
    // Legacy alias: the old "getting started" page now lives at
    // /docs/introduction under the governed documentation product.
    if (doc === "getting-started") {
      throw redirect({ to: "/docs/$slug", params: { slug: "introduction" }, replace: true });
    }
    if (doc) {
      throw redirect({ to: "/docs/$slug", params: { slug: doc } });
    }
    throw redirect({ to: "/docs" });
  },
  head: () => ({
    // Redirect alias: canonical points at /docs, the real surface.
    meta: publicMetaFor("/docs", {
      keywords: keywordsFor("/docs"),
      title: "QUE documentation — setup, booking pages and API",
      description:
        "Set up your QUE workspace, publish a booking page, embed the booker, wire webhooks and call the public API.",
    }),
    links: [canonicalLink("/docs")],
  }),
  component: DocumentationRedirect,
});

function DocumentationRedirect() {
  return null;
}

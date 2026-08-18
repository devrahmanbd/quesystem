import { createFileRoute, redirect } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";

/**
 * /documentation — legacy hub, unified into the governed /docs surface.
 *
 * Redirect semantics:
 * - /documentation?doc=webhooks → /docs/webhooks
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
    if (search.doc) {
      throw redirect({ to: "/docs/$slug", params: { slug: search.doc } });
    }
    throw redirect({ to: "/docs" });
  },
  head: () => ({
    meta: publicMetaFor("/documentation", {
      title: "Documentation — QUE",
      description:
        "Task-oriented QUE documentation for booking operations, reminders, workflows, calendar sync, payments, webhooks, embeds, API, security, and self-hosting.",
    }),
    links: [{ rel: "canonical", href: "/docs" }],
  }),
  component: DocumentationRedirect,
});

function DocumentationRedirect() {
  return null;
}

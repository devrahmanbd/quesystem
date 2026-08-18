import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { QueDocsPage } from "@/components/que-docs-app";
import { keywordsFor } from "@/lib/seo-keywords";

const DOCS_ORIGIN = "https://que.qubickle.com";

/**
 * /docs — governed documentation home.
 *
 * Mirrors the solutions page pattern: the route file renders the flagship
 * shell (PublicSiteNav / QueSiteFooter) and the docs product renders
 * between them. There is no parent route file so /docs/$slug is matched
 * independently by docs.$slug.tsx.
 */
export const Route = createFileRoute("/docs/")({
  head: () => {
    const keywords = keywordsFor("/docs").join(", ");
    return {
      meta: [
        { title: "QUE Documentation — Setup, APIs and guides" },
        {
          name: "description",
          content:
            "Set up your QUE tenant, embed the booker, wire webhooks, and call the public API. Twenty-seven pages verified against the implementation.",
        },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: "Documentation — QUE" },
        {
          property: "og:description",
          content:
            "Set up your tenant, embed the booker, wire webhooks and call the public API.",
        },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: `${DOCS_ORIGIN}/og-preview.jpg` },
        { property: "og:url", content: `${DOCS_ORIGIN}/docs` },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: `${DOCS_ORIGIN}/og-preview.jpg` },
      ],
      links: [{ rel: "canonical", href: `${DOCS_ORIGIN}/docs` }],
    };
  },
  component: DocsHomeRoute,
});

function DocsHomeRoute() {
  return (
    <section className="que-flagship que-docs-shell" data-que-page="docs-shell">
      <PublicSiteNav />
      <QueDocsPage />
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}

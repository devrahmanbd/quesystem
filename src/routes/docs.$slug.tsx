import { createFileRoute, notFound } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { QueDocsPage } from "@/components/que-docs-app";
import { findPage } from "@/lib/que-docs-app";

/**
 * /docs/$slug — governed documentation article.
 *
 * Mirrors the solutions page pattern: the route file renders the flagship
 * shell (PublicSiteNav / QueSiteFooter) and the docs product renders
 * between them. The typed route tree requires this file for /docs/$slug
 * to be a first-class typed path. Unknown slugs fall through to the
 * shared 404 flow rather than rendering a misleading article.
 */
export const Route = createFileRoute("/docs/$slug")({
  loader: ({ params }) => {
    const page = findPage(params.slug);
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE Docs" }] };
    const url = `/docs/${params.slug}`;
    return {
      meta: [
        { title: `${loaderData.seo.title} — QUE` },
        { name: "description", content: loaderData.seo.description },
        { property: "og:title", content: `${loaderData.seo.title} — QUE` },
        { property: "og:description", content: loaderData.seo.description },
        { property: "og:url", content: url },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: DocsArticleRoute,
});

function DocsArticleRoute() {
  const { slug } = Route.useParams();
  return (
    <section className="que-flagship que-docs-shell" data-que-page="docs-shell">
      <PublicSiteNav />
      <QueDocsPage articleSlug={slug} />
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}

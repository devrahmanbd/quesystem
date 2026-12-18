import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { QueDocsPage } from "@/components/que-docs-app";
import { findPage } from "@/lib/que-docs-app";
import { keywordsFor } from "@/lib/seo-keywords";

const DOCS_ORIGIN = "https://que.qubickle.com";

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
    // Legacy alias: the old "getting started" URL now lives at
    // /docs/introduction under the governed documentation product.
    if (params.slug === "getting-started") {
      throw redirect({ to: "/docs/$slug", params: { slug: "introduction" }, replace: true });
    }
    // Legacy alias: the embedding guide was renamed "embeds" in the
    // governed documentation product; the old slug is still seeded in
    // cms_posts and advertised by the sitemap, so it must resolve
    // rather than 404 (same treatment as getting-started above).
    if (params.slug === "embedding") {
      throw redirect({ to: "/docs/$slug", params: { slug: "embeds" }, replace: true });
    }
    const page = findPage(params.slug);
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE Docs" }] };
    const url = `${DOCS_ORIGIN}/docs/${params.slug}`;
    const keywords = keywordsFor("/docs").join(", ");
    return {
      meta: [
        { title: `${loaderData.seo.title} — QUE` },
        { name: "description", content: loaderData.seo.description },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: `${loaderData.seo.title} — QUE` },
        { property: "og:description", content: loaderData.seo.description },
        { property: "og:url", content: url },
        { property: "og:type", content: "article" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: `${DOCS_ORIGIN}/og-preview.jpg` },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${loaderData.seo.title} — QUE` },
        { name: "twitter:description", content: loaderData.seo.description },
        { name: "twitter:image", content: `${DOCS_ORIGIN}/og-preview.jpg` },
      ],
      links: [
        { rel: "stylesheet", href: marketingCss },
        { rel: "canonical", href: url },
      ],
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

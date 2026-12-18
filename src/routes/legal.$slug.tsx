import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { getCmsPost } from "@/lib/content.public.functions";
import { renderMarkdown } from "@/lib/markdown";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export const Route = createFileRoute("/legal/$slug")({
  loader: async ({ params }) => {
    const post = await getCmsPost({ data: { kind: "legal", slug: params.slug } });
    if (!post) throw notFound();
    return post;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const title = loaderData.seo_title ?? `${loaderData.title} — QUE`;
    const description =
      loaderData.seo_description ?? loaderData.excerpt ?? "QUE legal information.";
    const url = `/legal/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
      ],
      links: [
        { rel: "stylesheet", href: marketingCss },
        { rel: "canonical", href: url },
      ],
    };
  },
  notFoundComponent: () => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-3xl">Page not found</h1>
      <Link to="/" className="mt-6 inline-block underline">
        Home
      </Link>
    </main>
  ),
  errorComponent: ({ error }) => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center text-destructive">
      {error.message}
    </main>
  ),
  component: LegalPage,
});

function LegalPage() {
  const post = Route.useLoaderData();
  return (
    <main id="que-main-content" tabIndex={-1} className="que-marketing-page">
      <PublicSiteNav />
      <div className="mx-auto max-w-2xl px-6 py-24">
        <h1 className="font-display text-4xl tracking-tight">{post.title}</h1>
        <article
          className="prose prose-neutral mt-10 max-w-none dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body_md) }}
        />
        <p className="mt-12 border-t border-hairline pt-6 text-sm text-ink-subtle">
          Que is a product of Qubickle, Inc. All trademarks and legal notices in this document apply
          to Qubickle, Inc. and its Que product line.
        </p>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

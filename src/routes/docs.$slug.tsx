import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getCmsPost } from "@/lib/content.public.functions";
import { renderMarkdown } from "@/lib/markdown";

export const Route = createFileRoute("/docs/$slug")({
  loader: async ({ params }) => {
    const post = await getCmsPost({ data: { kind: "doc", slug: params.slug } });
    if (!post) throw notFound();
    return post;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const title = loaderData.seo_title ?? `${loaderData.title} — QUE Docs`;
    const description =
      loaderData.seo_description ?? loaderData.excerpt ?? "QUE documentation.";
    const url = `/docs/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  notFoundComponent: () => (
    <div className="py-12 text-center">
      <h1 className="font-display text-3xl">Doc not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We couldn't find that page.
      </p>
      <Link to="/docs" className="mt-6 inline-block text-sm underline">
        ← Back to docs
      </Link>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="py-12 text-center text-destructive">{error.message}</div>
  ),
  component: DocPage,
});

function DocPage() {
  const post = Route.useLoaderData();
  return (
    <article className="min-w-0">
      <nav className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <Link to="/docs" className="hover:text-foreground">
          Docs
        </Link>
        <span>/</span>
        <span className="text-foreground">{post.title}</span>
      </nav>
      <h1 className="font-display mt-4 text-4xl tracking-tight lg:text-5xl">
        {post.title}
      </h1>
      {post.excerpt && (
        <p className="mt-4 text-lg text-muted-foreground">{post.excerpt}</p>
      )}
      <div
        className="prose prose-neutral mt-10 max-w-none dark:prose-invert prose-headings:font-display prose-headings:tracking-tight prose-a:underline-offset-4 prose-code:rounded prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:text-sm prose-code:before:content-none prose-code:after:content-none prose-pre:rounded-lg prose-pre:border prose-pre:border-border prose-pre:bg-muted"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body_md) }}
      />
      <div className="mt-16 border-t border-border pt-8">
        <Link
          to="/docs"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← All docs
        </Link>
      </div>
    </article>
  );
}

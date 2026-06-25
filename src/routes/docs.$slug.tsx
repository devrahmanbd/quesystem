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
    const description = loaderData.seo_description ?? loaderData.excerpt ?? "QUE documentation.";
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
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-3xl">Doc not found</h1>
      <Link to="/docs" className="mt-6 inline-block underline">Back to docs</Link>
    </main>
  ),
  errorComponent: ({ error }) => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center text-destructive">{error.message}</main>
  ),
  component: DocPage,
});

function DocPage() {
  const post = Route.useLoaderData();
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <Link to="/docs" className="text-xs uppercase tracking-widest text-muted-foreground">← Docs</Link>
      <h1 className="mt-6 font-display text-4xl tracking-tight">{post.title}</h1>
      <article
        className="prose prose-neutral mt-10 max-w-none dark:prose-invert"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body_md) }}
      />
    </main>
  );
}

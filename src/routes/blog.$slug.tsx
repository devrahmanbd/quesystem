import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getCmsPost } from "@/lib/content.public.functions";
import { renderMarkdown } from "@/lib/markdown";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const post = await getCmsPost({ data: { kind: "blog", slug: params.slug } });
    if (!post) throw notFound();
    return post;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const title = loaderData.seo_title ?? `${loaderData.title} — QUE Blog`;
    const description = loaderData.seo_description ?? loaderData.excerpt ?? "QUE blog post.";
    const url = `/blog/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        ...(loaderData.cover_url
          ? [{ property: "og:image" as const, content: loaderData.cover_url }]
          : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: loaderData.title,
            description,
            datePublished: loaderData.published_at,
            dateModified: loaderData.published_at,
            image: loaderData.cover_url ?? undefined,
            mainEntityOfPage: { "@type": "WebPage", "@id": url },
            author: { "@type": "Organization", name: "QUE" },
            publisher: {
              "@type": "Organization",
              name: "QUE",
              logo: { "@type": "ImageObject", url: "/que-logo.svg" },
            },
          }),
        },
      ],
    };
  },
  notFoundComponent: () => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-3xl">Post not found</h1>
      <Link to="/blog" className="mt-6 inline-block underline">
        Back to blog
      </Link>
    </main>
  ),
  errorComponent: ({ error }) => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center text-destructive">
      {error.message}
    </main>
  ),
  component: BlogPost,
});

function BlogPost() {
  const post = Route.useLoaderData();
  return (
    <main className="mx-auto max-w-2xl px-6 py-24">
      <Link to="/blog" className="text-xs uppercase tracking-widest text-muted-foreground">
        ← Blog
      </Link>
      <h1 className="mt-6 font-display text-4xl tracking-tight">{post.title}</h1>
      {post.published_at && (
        <p className="mt-3 text-xs uppercase tracking-widest text-muted-foreground">
          {new Date(post.published_at).toLocaleDateString()}
        </p>
      )}
      <article
        className="prose prose-neutral mt-10 max-w-none dark:prose-invert"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body_md) }}
      />
    </main>
  );
}

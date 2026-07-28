import { createFileRoute, Link } from "@tanstack/react-router";
import { listCmsPosts } from "@/lib/content.public.functions";

export const Route = createFileRoute("/blog")({
  loader: () => listCmsPosts({ data: { kind: "blog" } }),
  head: ({ loaderData }) => {
    const posts = (loaderData ?? []) as Array<{
      slug: string;
      title: string;
      excerpt: string | null;
      published_at: string | null;
    }>;
    return {
      meta: [
        { title: "Blog — QUE" },
        {
          name: "description",
          content: "Product updates, customer stories, and notes from the QUE team.",
        },
        { property: "og:title", content: "Blog — QUE" },
        {
          property: "og:description",
          content: "Product updates, customer stories, and notes from the QUE team.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: "/blog" },
      ],
      links: [{ rel: "canonical", href: "/blog" }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Blog",
            name: "QUE Blog",
            url: "/blog",
            blogPost: posts.slice(0, 20).map((p) => ({
              "@type": "BlogPosting",
              headline: p.title,
              description: p.excerpt ?? undefined,
              datePublished: p.published_at ?? undefined,
              mainEntityOfPage: { "@type": "WebPage", "@id": `/blog/${p.slug}` },
            })),
          }),
        },
      ],
    };
  },
  component: BlogIndex,
});

function BlogIndex() {
  const posts = Route.useLoaderData();
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <h1 className="font-display text-5xl tracking-tight">Blog</h1>
      <p className="mt-3 text-muted-foreground">Updates and stories from the QUE team.</p>
      <ul className="mt-12 space-y-8">
        {posts.length === 0 && <li className="text-sm text-muted-foreground">No posts yet.</li>}
        {posts.map(
          (p: {
            slug: string;
            title: string;
            excerpt: string | null;
            published_at: string | null;
            cover_url: string | null;
          }) => (
            <li key={p.slug} className="border-b border-border pb-8">
              <Link to="/blog/$slug" params={{ slug: p.slug }} className="block group">
                <h2 className="font-display text-2xl group-hover:underline">{p.title}</h2>
                {p.excerpt && <p className="mt-2 text-muted-foreground">{p.excerpt}</p>}
                {p.published_at && (
                  <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">
                    {new Date(p.published_at).toLocaleDateString()}
                  </p>
                )}
              </Link>
            </li>
          ),
        )}
      </ul>
    </main>
  );
}

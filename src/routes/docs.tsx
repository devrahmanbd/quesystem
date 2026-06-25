import { createFileRoute, Link } from "@tanstack/react-router";
import { listCmsPosts } from "@/lib/content.public.functions";

export const Route = createFileRoute("/docs")({
  loader: () => listCmsPosts({ data: { kind: "doc" } }),
  head: () => ({
    meta: [
      { title: "Docs — QUE" },
      { name: "description", content: "Documentation, guides, and API references for QUE." },
      { property: "og:title", content: "Docs — QUE" },
      { property: "og:description", content: "Documentation, guides, and API references for QUE." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/docs" },
    ],
    links: [{ rel: "canonical", href: "/docs" }],
  }),
  component: DocsIndex,
});

function DocsIndex() {
  const docs = Route.useLoaderData();
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <h1 className="font-display text-5xl tracking-tight">Documentation</h1>
      <p className="mt-3 text-muted-foreground">Get up and running with QUE.</p>
      <ul className="mt-12 space-y-4">
        {docs.length === 0 && <li className="text-sm text-muted-foreground">No docs yet.</li>}
        {docs.map((d: { slug: string; title: string; excerpt: string | null; published_at: string | null; cover_url: string | null }) => (
          <li key={d.slug}>
            <Link to="/docs/$slug" params={{ slug: d.slug }} className="block rounded-lg border border-border p-5 hover:bg-muted">
              <h2 className="font-display text-xl">{d.title}</h2>
              {d.excerpt && <p className="mt-1 text-sm text-muted-foreground">{d.excerpt}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

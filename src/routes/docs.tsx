import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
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
  component: DocsLayout,
});

type DocItem = {
  slug: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  cover_url: string | null;
};

function DocsLayout() {
  const docs = Route.useLoaderData() as DocItem[];
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const currentSlug = pathname.startsWith("/docs/") ? pathname.slice(6) : null;

  return (
    <main className="mx-auto max-w-7xl px-6 py-16 lg:py-24">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Link
            to="/docs"
            className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
          >
            Documentation
          </Link>
          <h2 className="font-display mt-2 text-2xl tracking-tight">Guides</h2>
          <nav className="mt-6 space-y-1">
            {docs.length === 0 && (
              <p className="text-sm text-muted-foreground">No docs yet.</p>
            )}
            {docs.map((d) => {
              const active = currentSlug === d.slug;
              return (
                <Link
                  key={d.slug}
                  to="/docs/$slug"
                  params={{ slug: d.slug }}
                  className={`block rounded-md border-l-2 px-3 py-2 text-sm transition ${
                    active
                      ? "border-foreground bg-muted font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground"
                  }`}
                >
                  {d.title}
                </Link>
              );
            })}
          </nav>
        </aside>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </main>
  );
}

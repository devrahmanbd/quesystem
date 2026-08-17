import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listCmsPosts } from "@/lib/content.public.functions";
import { DocsCommandPalette } from "@/components/docs-command-palette";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export const Route = createFileRoute("/docs")({
  loader: async () => {
    let docs: DocItem[] = [];
    try {
      docs = (await listCmsPosts({ data: { kind: "doc" } })) as DocItem[];
    } catch (error) {
      console.warn("[docs] CMS list unavailable; rendering governed documentation hub", {
        message: error instanceof Error ? error.message : "unknown error",
      });
    }
    return docs;
  },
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
  const docs = (Route.useLoaderData() ?? []) as DocItem[];
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const currentSlug = pathname.startsWith("/docs/") ? pathname.slice(6) : null;
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile nav on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const nav = (
    <nav className="mt-4 space-y-1" aria-label="Documentation">
      {docs.length === 0 && (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          Published doc posts arrive here from the CMS. Until then, open{" "}
          <Link to="/documentation" className="underline hover:text-foreground">
            Documentation
          </Link>{" "}
          for the task-oriented operating guide.
        </p>
      )}
      {docs.map((d) => {
        const active = currentSlug === d.slug;
        return (
          <Link
            key={d.slug}
            to="/docs/$slug"
            params={{ slug: d.slug }}
            aria-current={active ? "page" : undefined}
            className={`block rounded-md border-l-2 px-3 py-2 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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
  );

  return (
    <main id="main" className="que-marketing-page">
      <PublicSiteNav />
      <div className="mx-auto max-w-7xl px-6 py-10 lg:py-24">
        {/* Mobile: collapsible nav */}
        <div className="lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/docs"
              className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
            >
              Documentation
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="docs-mobile-nav"
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {mobileOpen ? "Hide" : "Browse"} docs
            </button>
          </div>
          <DocsCommandPalette />
          {mobileOpen && (
            <div id="docs-mobile-nav" className="mt-4 rounded-lg border border-border bg-card p-4">
              {nav}
            </div>
          )}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-12 lg:mt-0 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <Link
              to="/docs"
              className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            >
              Documentation
            </Link>
            <h2 className="font-display mt-2 text-2xl tracking-tight">Guides</h2>
            <DocsCommandPalette />
            {nav}
          </aside>
          <div className="min-w-0">
            <Outlet />
          </div>
        </div>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

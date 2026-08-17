import { createFileRoute, Link } from "@tanstack/react-router";
import { listCmsPosts } from "@/lib/content.public.functions";

export const Route = createFileRoute("/docs/")({
  head: () => ({
    meta: [
      { title: "Documentation — QUE" },
      {
        name: "description",
        content: "Set up your QUE tenant, embed the booker, wire webhooks and call the public API.",
      },
      { property: "og:title", content: "Documentation — QUE" },
      {
        property: "og:description",
        content: "Set up your tenant, embed the booker, wire webhooks and call the public API.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async () => {
    let docs: DocItem[] = [];
    try {
      docs = (await listCmsPosts({ data: { kind: "doc" } })) as DocItem[];
    } catch (error) {
      console.warn("[docs/index] CMS list unavailable; rendering governed fallback", {
        message: error instanceof Error ? error.message : "unknown error",
      });
    }
    return docs;
  },
  component: DocsIndex,
});

type DocItem = {
  slug: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  cover_url: string | null;
};

function DocsIndex() {
  const docs = (Route.useLoaderData() ?? []) as DocItem[];
  return (
    <div>
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Welcome</p>
      <h1 className="font-display mt-3 text-4xl tracking-tight lg:text-5xl">
        Build, embed, and ship with QUE.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Everything you need to set up your tenant, embed the booker, wire webhooks, and call the
        public API.
      </p>

      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        {docs.map((d) => (
          <Link
            key={d.slug}
            to="/docs/$slug"
            params={{ slug: d.slug }}
            className="group rounded-xl border border-border bg-card p-6 transition hover:border-foreground/40 hover:shadow-sm"
          >
            <h2 className="font-display text-xl tracking-tight">{d.title}</h2>
            {d.excerpt && <p className="mt-2 text-sm text-muted-foreground">{d.excerpt}</p>}
            <span className="mt-4 inline-block text-xs uppercase tracking-widest text-muted-foreground group-hover:text-foreground">
              Read →
            </span>
          </Link>
        ))}
        {docs.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Published doc posts arrive here from the CMS. In the meantime, the{" "}
            <Link to="/documentation" className="underline hover:text-foreground">
              task-oriented Documentation guide
            </Link>{" "}
            covers bookings, scheduling, customers, teams, forms, integrations, embeds, API,
            webhooks, security, and self-hosting.
          </p>
        )}
      </div>
    </div>
  );
}

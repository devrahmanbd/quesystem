import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { getTenantPage } from "@/lib/pages.public.functions";
import { metadataForRoute } from "@/lib/public-seo";
import { buildFaviconChain } from "@/lib/builder-site-identity";
import { BlockRenderer } from "@/cms/renderer";

type Fetcher = (args: {
  data: { slug: string; pageSlug?: string };
}) => Promise<Awaited<ReturnType<typeof getTenantPage>>>;

const childPageQuery = (slug: string, pageSlug: string, fetcher: Fetcher) =>
  queryOptions({
    queryKey: ["tenant-page", slug, pageSlug],
    queryFn: () => fetcher({ data: { slug, pageSlug } }),
    staleTime: 60_000,
    gcTime: 30 * 60_000,
  });

export const Route = createFileRoute("/u/$slug/$pageSlug")({
  loader: async ({ params, context }) => {
    // The "book" and "blog" sub-routes are owned by dedicated files — let those match instead.
    if (params.pageSlug === "book" || params.pageSlug === "blog") throw notFound();
    const data = await getTenantPage({ data: { slug: params.slug, pageSlug: params.pageSlug } });
    if (!data || !data.hasPage) throw notFound();
    context.queryClient.setQueryData(["tenant-page", params.slug, params.pageSlug], data);
    return data;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { company, page, seoMeta, seoSettings } = loaderData;
    const baseTitle = page?.seoTitle ?? `${page?.title ?? "Page"} — ${company.name}`;
    const tpl = seoSettings?.title_template ?? null;
    const title = tpl
      ? tpl.replace("%title%", baseTitle).replace("%site%", seoSettings?.site_name ?? company.name)
      : baseTitle;
    const description = page?.seoDescription ?? company.tagline ?? `${company.name}`;
    const ogImage = page?.seoOgImage ?? seoSettings?.default_og_image ?? company.hero_image_url;
    const url = seoMeta?.canonical ?? `/u/${params.slug}/${params.pageSlug}`;
    // Phase 3.4: robots directives pass through the public-seo contract
    // builder so the canonical gate stays in one place.
    const baseRobots = metadataForRoute(
      { path: `/u/${params.slug}/${params.pageSlug}`, title, description },
      "",
    ).robots;
    const robotsParts: string[] = [];
    if (seoMeta && seoMeta.robots_index === false) robotsParts.push("noindex");
    if (seoMeta && seoMeta.robots_follow === false) robotsParts.push("nofollow");
    const robots = robotsParts.length ? robotsParts.join(",") : baseRobots;
    const schemaLd = seoMeta?.schema_json as Record<string, unknown> | null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: robots },
        { property: "og:title", content: seoMeta?.og_title ?? title },
        { property: "og:description", content: seoMeta?.og_description ?? description },
        { property: "og:url", content: url },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
        ...(seoMeta?.twitter_card
          ? [{ name: "twitter:card" as const, content: seoMeta.twitter_card }]
          : []),
      ],
      links: [
        { rel: "canonical", href: url },
        ...buildFaviconChain(),
      ],
      scripts: schemaLd
        ? [{ type: "application/ld+json", children: JSON.stringify(schemaLd) }]
        : [],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">404</p>
        <h1 className="mt-4 font-display text-4xl">Page not found</h1>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Back home
        </Link>
      </div>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="container-editorial py-20 text-center text-sm text-destructive" role="alert">
      Failed to load: {error.message}
    </div>
  ),
  component: ChildPage,
});

function ChildPage() {
  const { slug, pageSlug } = Route.useParams();
  const fetcher = useServerFn(getTenantPage) as Fetcher;
  const { data } = useSuspenseQuery(childPageQuery(slug, pageSlug, fetcher));
  if (!data) return null;
  const { company, blocks, services, staff, gallery } = data;
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <nav className="container-editorial flex h-20 items-center justify-between">
          <Link
            to="/u/$slug"
            params={{ slug }}
            className="font-display text-2xl font-bold tracking-tight"
          >
            {company.name}
          </Link>
          <Link
            to="/u/$slug/book"
            params={{ slug }}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Book Appointment
          </Link>
        </nav>
      </header>
      <BlockRenderer
        blocks={blocks}
        tenant={{
          company: {
            id: company.id,
            slug: company.slug,
            name: company.name,
            accent_color: company.accent_color,
          },
          services,
          staff,
          gallery,
        }}
      />
      <footer className="container-editorial py-12 text-sm text-muted-foreground">
        © {new Date().getFullYear()} {company.name} · Powered by{" "}
        <Link to="/" className="underline">
          Que
        </Link>
      </footer>
    </div>
  );
}

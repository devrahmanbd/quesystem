import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { getTenantPage } from "@/lib/pages.public.functions";
import { BlockRenderer } from "@/cms/renderer";

type Fetcher = (args: { data: { slug: string; pageSlug?: string } }) => Promise<Awaited<ReturnType<typeof getTenantPage>>>;

const childPageQuery = (slug: string, pageSlug: string, fetcher: Fetcher) =>
  queryOptions({
    queryKey: ["tenant-page", slug, pageSlug],
    queryFn: () => fetcher({ data: { slug, pageSlug } }),
    staleTime: 60_000,
    gcTime: 30 * 60_000,
  });

export const Route = createFileRoute("/u/$slug/$pageSlug")({
  loader: async ({ params, context }) => {
    // The "book" sub-route is owned by u.$slug.book.tsx — let that file match instead.
    if (params.pageSlug === "book") throw notFound();
    const data = await getTenantPage({ data: { slug: params.slug, pageSlug: params.pageSlug } });
    if (!data || !data.hasPage) throw notFound();
    context.queryClient.setQueryData(["tenant-page", params.slug, params.pageSlug], data);
    return data;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { company, page } = loaderData;
    const title = page?.seoTitle ?? `${page?.title ?? "Page"} — ${company.name}`;
    const description = page?.seoDescription ?? company.tagline ?? `${company.name}`;
    const ogImage = page?.seoOgImage ?? company.hero_image_url;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
      ],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">404</p>
        <h1 className="mt-4 font-display text-4xl">Page not found</h1>
        <Link to="/" className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">Back home</Link>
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
          <Link to="/u/$slug" params={{ slug }} className="font-display text-2xl font-bold tracking-tight">{company.name}</Link>
          <Link to="/u/$slug/book" params={{ slug }} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
            Book Appointment
          </Link>
        </nav>
      </header>
      <BlockRenderer
        blocks={blocks}
        tenant={{
          company: { id: company.id, slug: company.slug, name: company.name, accent_color: company.accent_color },
          services, staff, gallery,
        }}
      />
      <footer className="container-editorial py-12 text-sm text-muted-foreground">
        © {new Date().getFullYear()} {company.name} · Powered by <Link to="/" className="underline">Que</Link>
      </footer>
    </div>
  );
}

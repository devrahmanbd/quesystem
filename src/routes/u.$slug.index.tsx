import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQuery, queryOptions } from "@tanstack/react-query";
import { getTenantPage } from "@/lib/pages.public.functions";
import { listPublicReviews } from "@/lib/reviews.functions";
import { BlockRenderer } from "@/cms/renderer";
import { BrandStyle } from "@/components/brand-style";


type Fetcher = (args: { data: { slug: string; pageSlug?: string } }) => Promise<Awaited<ReturnType<typeof getTenantPage>>>;

const tenantHomeQuery = (slug: string, fetcher: Fetcher) =>
  queryOptions({
    queryKey: ["tenant-page", slug, "home"],
    queryFn: () => fetcher({ data: { slug } }),
    staleTime: 60_000,
    gcTime: 30 * 60_000,
  });

export const Route = createFileRoute("/u/$slug/")({
  loader: async ({ params, context }) => {
    const data = await getTenantPage({ data: { slug: params.slug } });
    if (!data) throw notFound();
    context.queryClient.setQueryData(["tenant-page", params.slug, "home"], data);
    return data;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { company, page } = loaderData;
    const title = page?.seoTitle ?? `${company.name} — Que`;
    const description = page?.seoDescription ?? company.tagline ?? company.description ?? `${company.name} on Que.`;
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
  notFoundComponent: NotFound,
  errorComponent: ({ error }) => (
    <div className="container-editorial py-20 text-center text-sm text-destructive" role="alert">
      Failed to load: {error.message}
    </div>
  ),
  component: TenantHome,
});

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">404</p>
        <h1 className="mt-4 font-display text-4xl">No profile here</h1>
        <p className="mt-3 text-sm text-muted-foreground">This slug isn't claimed yet.</p>
        <Link to="/" className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">Back home</Link>
      </div>
    </div>
  );
}

function TenantHome() {
  const { slug } = Route.useParams();
  const fetcher = useServerFn(getTenantPage) as Fetcher;
  const { data } = useSuspenseQuery(tenantHomeQuery(slug, fetcher));
  if (!data) return null;
  const { company, blocks, services, staff, gallery, hasPage } = data;
  const accent = company.accent_color || "#af3003";
  const c = company as typeof company & {
    secondary_color?: string | null; font_heading?: string | null; font_body?: string | null;
    custom_css?: string | null; template_key?: string | null;
  };
  return (
    <div className="que-brand min-h-screen bg-background">
      <BrandStyle
        accent={c.accent_color}
        secondary={c.secondary_color}
        fontHeading={c.font_heading}
        fontBody={c.font_body}
        customCss={c.custom_css}
      />
      <header className="border-b border-border bg-background">
        <nav className="container-editorial flex h-20 items-center justify-between">
          <Link to="/u/$slug" params={{ slug }} className="font-display text-2xl font-bold tracking-tight">{company.name}</Link>
          <Link to="/u/$slug/book" params={{ slug }} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
            Book Appointment
          </Link>
        </nav>
      </header>

      {hasPage ? (
        <BlockRenderer blocks={blocks} tenant={{ company: { id: company.id, slug: company.slug, name: company.name, accent_color: company.accent_color }, services, staff, gallery }} />
      ) : (
        <>
          <section className="container-editorial py-24 text-center md:py-32">
            <h1 className="mx-auto max-w-4xl font-display text-5xl leading-[1.05] tracking-tight md:text-7xl">
              {company.tagline ?? "Editorial Standards for Your Daily Schedule."}
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
              {company.description ?? "Experience a booking interface that respects clarity, structure, and your time."}
            </p>
            <Link to="/u/$slug/book" params={{ slug }} className="mt-10 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
              Book an Appointment
            </Link>
          </section>

          <section className="container-editorial pb-24">
            <div className="rounded-2xl border border-border bg-muted p-8 md:p-12">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Reservation details</p>
              <h2 className="mt-3 font-display text-3xl md:text-4xl">Available services</h2>
              {services.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">No services published yet.</p>
              ) : (
                <ul className="mt-6 grid gap-3 md:grid-cols-2">
                  {services.map((s) => (
                    <li key={s.id} className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-5">
                      <div>
                        <h3 className="font-display text-xl">{s.name}</h3>
                        {s.description && <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>}
                        <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">{s.duration_minutes} min</p>
                      </div>
                      <span className="font-display text-2xl tabular-nums">${(s.price_cents / 100).toFixed(0)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {staff.length > 0 && (
            <section className="container-editorial pb-24">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">The Collective</p>
              <h2 className="mt-3 font-display text-4xl">Meet the staff</h2>
              <div className="mt-10 grid gap-x-8 gap-y-16 md:grid-cols-2 lg:grid-cols-3">
                {staff.map((m) => (
                  <article key={m.id} className="group">
                    <div className="aspect-[4/5] overflow-hidden border border-border bg-muted">
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt={m.display_name} loading="lazy" className="h-full w-full object-cover grayscale transition-all duration-500 group-hover:grayscale-0" />
                      ) : (
                        <div className="flex h-full items-center justify-center font-display text-6xl text-muted-foreground/40">
                          {m.display_name.slice(0, 1)}
                        </div>
                      )}
                    </div>
                    <div className="mt-4">
                      {m.title && <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>{m.title}</span>}
                      <h3 className="font-display text-2xl">{m.display_name}</h3>
                      {m.bio && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.bio}</p>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {gallery.length > 0 && (
            <section className="container-editorial pb-24">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Gallery</p>
              <h2 className="mt-3 font-display text-4xl">Selected work</h2>
              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {gallery.map((g) => (
                  <figure key={g.id} className="overflow-hidden rounded-lg border border-border bg-muted">
                    <img src={g.image_url} alt={g.title ?? ""} loading="lazy" className="h-72 w-full object-cover" />
                    {g.caption && <figcaption className="p-4 text-sm text-muted-foreground">{g.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            </section>
          )}
          <ReviewsSection slug={slug} />


          <section className="bg-signature-coral text-white">
            <div className="container-editorial py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">Get in touch</p>
              <h2 className="mt-3 font-display text-4xl">{company.name}</h2>
              <div className="mt-6 grid gap-6 md:grid-cols-3 text-sm">
                {company.phone && <p><span className="block text-white/70 text-xs uppercase tracking-widest">Phone</span>{company.phone}</p>}
                {company.email && <p><span className="block text-white/70 text-xs uppercase tracking-widest">Email</span>{company.email}</p>}
                {company.address && <p><span className="block text-white/70 text-xs uppercase tracking-widest">Address</span>{company.address}</p>}
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="container-editorial py-12 text-sm text-muted-foreground">
        © {new Date().getFullYear()} {company.name} · Powered by <Link to="/" className="underline">Que</Link>
      </footer>
    </div>
  );
}

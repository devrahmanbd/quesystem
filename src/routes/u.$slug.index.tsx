import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQuery, queryOptions } from "@tanstack/react-query";
import { getTenantPage } from "@/lib/pages.public.functions";
import { listPublicReviews } from "@/lib/reviews.functions";
import { BlockRenderer } from "@/cms/renderer";
import { metadataForRoute } from "@/lib/public-seo";
import { BrandStyle } from "@/components/brand-style";
import { buildFaviconChain } from "@/lib/builder-site-identity";
import { normalizeBuilderTree } from "@/lib/builder-normalize";

type Fetcher = (args: {
  data: { slug: string; pageSlug?: string; previewToken?: string };
}) => Promise<Awaited<ReturnType<typeof getTenantPage>>>;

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
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { company, page, seoMeta, seoSettings, origin, isMaintenanceMode } = loaderData;
    const baseTitle = page?.seoTitle ?? `${company.name} — Que`;
    const tpl = seoSettings?.title_template ?? null;
    const title = tpl
      ? tpl.replace("%title%", baseTitle).replace("%site%", seoSettings?.site_name ?? company.name)
      : baseTitle;
    const rawDesc = page?.seoDescription || company.tagline || company.description || "";
    const description =
      rawDesc && rawDesc.length >= 10
        ? rawDesc
        : `${company.name} — bookings, services and updates on Que.`;
    const ogImageRaw = page?.seoOgImage ?? seoSettings?.default_og_image ?? company.hero_image_url;
    // Always emit absolute URLs — the host the visitor used (custom domain,
    // subdomain or platform) is the canonical surface for crawlers/social.
    const base = origin || "";
    const path = seoMeta?.canonical ?? (base ? "/" : `/u/${params.slug}`);
    const absoluteUrl = /^https?:\/\//i.test(path) ? path : `${base}${path}`;
    const ogImage =
      ogImageRaw && !/^https?:\/\//i.test(ogImageRaw) && base ? `${base}${ogImageRaw}` : ogImageRaw;
    // Phase 3.4: robots directives pass through the public-seo contract
    // builder so the canonical gate (indexable only for published tenants)
    // stays in one place.
    const robots = metadataForRoute(
      { path: `/u/${params.slug}`, title, description },
      "",
    ).robots;
    const robotsParts: string[] = [];
    if (isMaintenanceMode || (seoMeta && seoMeta.robots_index === false)) robotsParts.push("noindex");
    if (isMaintenanceMode || (seoMeta && seoMeta.robots_follow === false)) robotsParts.push("nofollow");
    const tenantRobots = robotsParts.length ? robotsParts.join(",") : robots;
    const ld: Record<string, unknown> = (seoMeta?.schema_json as Record<
      string,
      unknown
    > | null) ?? {
      "@context": "https://schema.org",
      "@type": seoMeta?.schema_type ?? "LocalBusiness",
      name: company.name,
      description,
      url: absoluteUrl,
      ...(ogImage ? { image: ogImage } : {}),
      ...((company as { phone?: string | null }).phone
        ? { telephone: (company as { phone?: string | null }).phone }
        : {}),
      ...((company as { email?: string | null }).email
        ? { email: (company as { email?: string | null }).email }
        : {}),
      ...((company as { address?: string | null }).address
        ? { address: (company as { address?: string | null }).address }
        : {}),
    };
    const orgLd = seoSettings?.organization_json ?? null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: tenantRobots },
        { property: "og:title", content: seoMeta?.og_title ?? title },
        { property: "og:description", content: seoMeta?.og_description ?? description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: absoluteUrl },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
        ...(seoMeta?.twitter_card
          ? [{ name: "twitter:card" as const, content: seoMeta.twitter_card }]
          : []),
        ...(seoSettings?.twitter_handle
          ? [{ name: "twitter:site" as const, content: seoSettings.twitter_handle }]
          : []),
      ],
      links: [
        { rel: "canonical", href: absoluteUrl },
        ...buildFaviconChain(),
      ],
      scripts: [
        { type: "application/ld+json", children: JSON.stringify(ld) },
        ...(orgLd ? [{ type: "application/ld+json", children: JSON.stringify(orgLd) }] : []),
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
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Back home
        </Link>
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
    secondary_color?: string | null;
    font_heading?: string | null;
    font_body?: string | null;
    custom_css?: string | null;
    template_key?: string | null;
  };
  if (data.isMaintenanceMode) {
    return (
      <div className="que-brand min-h-screen bg-background text-foreground flex flex-col justify-between">
        <BrandStyle
          accent={c.accent_color}
          secondary={c.secondary_color}
          fontHeading={c.font_heading}
          fontBody={c.font_body}
          customCss={c.custom_css}
        />
        {data.themeCss && <style dangerouslySetInnerHTML={{ __html: data.themeCss }} />}
        <main className="flex-1 flex items-center justify-center p-6">
          <BlockRenderer
            blocks={blocks}
            tenant={{
              company: {
                id: company.id,
                slug: company.slug,
                name: company.name,
                accent_color: company.accent_color,
              },
              services: [],
              staff: [],
              gallery: [],
            }}
          />
        </main>
      </div>
    );
  }

  const customHeaderBlocks = data.siteHeader ? normalizeBuilderTree(data.siteHeader) : null;
  const customFooterBlocks = data.siteFooter ? normalizeBuilderTree(data.siteFooter) : null;

  return (
    <div className="que-brand min-h-screen bg-background">
      <BrandStyle
        accent={c.accent_color}
        secondary={c.secondary_color}
        fontHeading={c.font_heading}
        fontBody={c.font_body}
        customCss={c.custom_css}
      />
      {data.themeCss && <style dangerouslySetInnerHTML={{ __html: data.themeCss }} />}

      {customHeaderBlocks ? (
        <BlockRenderer
          blocks={customHeaderBlocks}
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
      ) : (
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
      )}

      {hasPage ? (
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
      ) : (
        <>
          <section className="container-editorial py-24 text-center md:py-32">
            <h1 className="mx-auto max-w-4xl font-display text-5xl leading-[1.05] tracking-tight md:text-7xl">
              {company.tagline ?? "Editorial Standards for Your Daily Schedule."}
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
              {company.description ??
                "Experience a booking interface that respects clarity, structure, and your time."}
            </p>
            <Link
              to="/u/$slug/book"
              params={{ slug }}
              className="mt-10 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Book an Appointment
            </Link>
          </section>

          <section className="container-editorial pb-24">
            <div className="rounded-2xl border border-border bg-muted p-8 md:p-12">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Reservation details
              </p>
              <h2 className="mt-3 font-display text-3xl md:text-4xl">Available services</h2>
              {services.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">No services published yet.</p>
              ) : (
                <ul className="mt-6 grid gap-3 md:grid-cols-2">
                  {services.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-5"
                    >
                      <div>
                        <h3 className="font-display text-xl">{s.name}</h3>
                        {s.description && (
                          <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                        )}
                        <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">
                          {s.duration_minutes} min
                        </p>
                      </div>
                      <span className="font-display text-2xl tabular-nums">
                        ${(s.price_cents / 100).toFixed(0)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {staff.length > 0 && (
            <section className="container-editorial pb-24">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
                The Collective
              </p>
              <h2 className="mt-3 font-display text-4xl">Meet the staff</h2>
              <div className="mt-10 grid gap-x-8 gap-y-16 md:grid-cols-2 lg:grid-cols-3">
                {staff.map((m) => (
                  <article key={m.id} className="group">
                    <div className="aspect-[4/5] overflow-hidden border border-border bg-muted">
                      {m.avatar_url ? (
                        <img
                          src={m.avatar_url}
                          alt={m.display_name}
                          loading="lazy"
                          className="h-full w-full object-cover grayscale transition-all duration-500 group-hover:grayscale-0"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center font-display text-6xl text-muted-foreground/40">
                          {m.display_name.slice(0, 1)}
                        </div>
                      )}
                    </div>
                    <div className="mt-4">
                      {m.title && (
                        <span
                          className="text-xs font-semibold uppercase tracking-widest"
                          style={{ color: accent }}
                        >
                          {m.title}
                        </span>
                      )}
                      <h3 className="font-display text-2xl">{m.display_name}</h3>
                      {m.bio && (
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.bio}</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {gallery.length > 0 && (
            <section className="container-editorial pb-24">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
                Gallery
              </p>
              <h2 className="mt-3 font-display text-4xl">Selected work</h2>
              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {gallery.map((g) => (
                  <figure
                    key={g.id}
                    className="overflow-hidden rounded-lg border border-border bg-muted"
                  >
                    <img
                      src={g.image_url}
                      alt={g.title ?? ""}
                      loading="lazy"
                      className="h-72 w-full object-cover"
                    />
                    {g.caption && (
                      <figcaption className="p-4 text-sm text-muted-foreground">
                        {g.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          )}
          <ReviewsSection slug={slug} />

          <section className="bg-signature-coral text-white">
            <div className="container-editorial py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">
                Get in touch
              </p>
              <h2 className="mt-3 font-display text-4xl">{company.name}</h2>
              <div className="mt-6 grid gap-6 md:grid-cols-3 text-sm">
                {company.phone && (
                  <p>
                    <span className="block text-white/70 text-xs uppercase tracking-widest">
                      Phone
                    </span>
                    {company.phone}
                  </p>
                )}
                {company.email && (
                  <p>
                    <span className="block text-white/70 text-xs uppercase tracking-widest">
                      Email
                    </span>
                    {company.email}
                  </p>
                )}
                {company.address && (
                  <p>
                    <span className="block text-white/70 text-xs uppercase tracking-widest">
                      Address
                    </span>
                    {company.address}
                  </p>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {customFooterBlocks ? (
        <BlockRenderer
          blocks={customFooterBlocks}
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
      ) : (
        <footer className="container-editorial py-12 text-sm text-muted-foreground">
          © {new Date().getFullYear()} {company.name} · Powered by{" "}
          <Link to="/" className="underline">
            Que
          </Link>
        </footer>
      )}
    </div>
  );
}

function ReviewsSection({ slug }: { slug: string }) {
  const fetcher = useServerFn(listPublicReviews);
  const { data } = useQuery({
    queryKey: ["tenant-reviews", slug],
    queryFn: () => fetcher({ data: { slug, limit: 12 } }),
    staleTime: 60_000,
  });
  if (!data || data.count === 0) return null;
  return (
    <section className="container-editorial pb-24">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
        Reviews
      </p>
      <h2 className="mt-3 font-display text-4xl">
        {data.avg.toFixed(1)} ★ · {data.count} reviews
      </h2>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {data.reviews.map((r) => (
          <article key={r.id} className="rounded-lg border border-border bg-card p-5">
            <p className="text-amber-500" aria-label={`${r.rating} stars`}>
              {"★".repeat(r.rating)}
              <span className="text-muted-foreground">{"★".repeat(5 - r.rating)}</span>
            </p>
            {r.title && <h3 className="mt-2 font-display text-xl">{r.title}</h3>}
            {r.body && <p className="mt-2 text-sm text-muted-foreground">{r.body}</p>}
            {r.owner_reply && (
              <div className="mt-3 border-l-2 border-border pl-3 text-sm">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">
                  Owner reply
                </p>
                <p className="mt-1">{r.owner_reply}</p>
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              {new Date(r.created_at).toLocaleDateString()}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

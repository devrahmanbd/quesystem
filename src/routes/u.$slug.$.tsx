import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { getTenantPage } from "@/lib/pages.public.functions";
import { getPublicTenantNav, type PublicNavItem } from "@/lib/public-tenant.server";
import { buildFaviconChain } from "@/lib/builder-site-identity";
import { BlockRenderer } from "@/cms/renderer";
import { metadataForRoute } from "@/lib/public-seo";
import { normalizeBuilderTree } from "@/lib/builder-normalize";
import { BrandStyle } from "@/components/brand-style";
import {
  resolveSocialImage,
  resolveTwitterCard,
  buildRobotsDirective,
} from "@/lib/public-rendering";
import { TenantPublicShell } from "@/components/public/tenant-public-shell";
import { normalizeCanonicalUrl, isReservedTenantPath } from "@/lib/public-permalinks";

type Fetcher = (args: {
  data: { slug: string; pageSlug?: string };
}) => Promise<Awaited<ReturnType<typeof getTenantPage>>>;

const splatPageQuery = (slug: string, splatPath: string, fetcher: Fetcher) =>
  queryOptions({
    queryKey: ["tenant-page", slug, splatPath],
    queryFn: () => fetcher({ data: { slug, pageSlug: splatPath } }),
    staleTime: 60_000,
    gcTime: 30 * 60_000,
  });

export const Route = createFileRoute("/u/$slug/$")({
  loader: async ({ params, context }) => {
    const splat = params._splat ?? "";
    // Guard reserved public routes (book, blog, account, login, etc.)
    if (isReservedTenantPath(splat)) throw notFound();

    const [data, navItems] = await Promise.all([
      getTenantPage({ data: { slug: params.slug, pageSlug: splat } }),
      getPublicTenantNav({ data: { companySlug: params.slug } }).catch(() => [] as PublicNavItem[]),
    ]);
    if (!data) throw notFound();
    context.queryClient.setQueryData(["tenant-page", params.slug, splat], data);
    return { ...data, navItems: navItems ?? [] };
  },
  head: (ctx) => {
    const { loaderData, params } = ctx;
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { company, page, seoMeta, seoSettings, origin } = loaderData;
    // is404 / canonicalPath exist on the page + 404 variants only;
    // the maintenance variant carries neither.
    const is404 = (loaderData as { is404?: boolean }).is404;
    const baseTitle = page?.seoTitle ?? `${page?.title ?? "Page"} — ${company.name}`;
    const tpl = seoSettings?.title_template ?? null;
    const title = is404
      ? (page?.seoTitle ?? `Page Not Found (404) — ${company.name}`)
      : tpl
        ? tpl
            .replace("%title%", baseTitle)
            .replace("%site%", seoSettings?.site_name ?? company.name)
        : baseTitle;
    const description = page?.seoDescription ?? company.tagline ?? `${company.name}`;
    const base = origin || "";
    // §193 — Social image priority chain
    const ogImage = resolveSocialImage({
      seoMetaOgImage: seoMeta?.og_image,
      contentImage: page?.seoOgImage,
      defaultOgImage: seoSettings?.default_og_image,
      heroImage: company.hero_image_url,
      companySlug: params.slug,
      origin: base,
    });
    const splat = params._splat ?? "";
    const rawUrl =
      (loaderData as { canonicalPath?: string | null }).canonicalPath ??
      seoMeta?.canonical ??
      `/u/${params.slug}/${splat}`;
    const url = normalizeCanonicalUrl(base, rawUrl);
    // §194 — Robots: status gate + per-object overrides
    const robots = buildRobotsDirective({
      robotsIndex: seoMeta?.robots_index ?? null,
      robotsFollow: seoMeta?.robots_follow ?? null,
    });
    const twitterCard = resolveTwitterCard(seoMeta?.twitter_card, Boolean(ogImage));
    const schemaLd = seoMeta?.schema_json as Record<string, unknown> | null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: robots },
        { property: "og:title", content: seoMeta?.og_title ?? title },
        { property: "og:description", content: seoMeta?.og_description ?? description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
        ...[{ name: "twitter:card" as const, content: twitterCard }],
        ...(ogImage ? [{ name: "twitter:image" as const, content: ogImage }] : []),
        ...(seoSettings?.twitter_handle
          ? [{ name: "twitter:site" as const, content: seoSettings.twitter_handle }]
          : []),
      ],
      links: [{ rel: "canonical", href: url }, ...buildFaviconChain()],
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
      Failed to load: {error instanceof Error ? error.message : String(error)}
    </div>
  ),
  component: SplatPage,
});

function SplatPage() {
  const { slug, _splat } = Route.useParams();
  const fetcher = useServerFn(getTenantPage) as Fetcher;
  const { data } = useSuspenseQuery(splatPageQuery(slug, _splat ?? "", fetcher));
  if (!data) return null;
  const { company, blocks, services, staff, gallery, navItems, seoSettings } =
    data as typeof data & {
      navItems?: PublicNavItem[];
    };
  const c = company as typeof company & {
    secondary_color?: string | null;
    font_heading?: string | null;
    font_body?: string | null;
    custom_css?: string | null;
  };

  const customHeaderBlocks = data.siteHeader ? normalizeBuilderTree(data.siteHeader) : null;
  const customFooterBlocks = data.siteFooter ? normalizeBuilderTree(data.siteFooter) : null;
  const tenantData = {
    company: {
      id: company.id,
      slug: company.slug,
      name: company.name,
      accent_color: company.accent_color,
    },
    services,
    staff,
    gallery,
  };

  return (
    <div className="que-brand">
      <BrandStyle
        accent={c.accent_color}
        secondary={c.secondary_color}
        fontHeading={c.font_heading}
        fontBody={c.font_body}
        customCss={c.custom_css}
      />
      {data.themeCss && <style dangerouslySetInnerHTML={{ __html: data.themeCss }} />}
      <TenantPublicShell
        company={{
          id: company.id,
          slug: company.slug,
          name: company.name,
          logo_url: company.logo_url,
          accent_color: company.accent_color,
          phone: company.phone,
          email: company.email,
          address: company.address,
        }}
        navItems={navItems ?? []}
        seoSettings={seoSettings}
        customHeader={
          customHeaderBlocks ? (
            <BlockRenderer blocks={customHeaderBlocks} tenant={tenantData} />
          ) : undefined
        }
        customFooter={
          customFooterBlocks ? (
            <BlockRenderer blocks={customFooterBlocks} tenant={tenantData} />
          ) : undefined
        }
      >
        <BlockRenderer blocks={blocks} tenant={tenantData} />
      </TenantPublicShell>
    </div>
  );
}

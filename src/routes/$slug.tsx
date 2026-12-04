import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { BrandStyle } from "@/components/brand-style";
import { TenantHomeInline } from "@/components/tenant-host-render";
import { getTenantPage } from "@/lib/pages.public.functions";

/**
 * Canonical platform-host profile route. Static application routes always win
 * over this dynamic segment; unclaimed names receive the standard not-found
 * response instead of leaking whether a workspace exists.
 */
export const Route = createFileRoute("/$slug")({
  loader: async ({ params, context }) => {
    const data = await getTenantPage({ data: { slug: params.slug } });
    if (!data) throw notFound();
    context.queryClient.setQueryData(["tenant-page", params.slug, "home"], data);
    return data;
  },
  // Every sibling slug route (u.$slug.index, u.$slug.$pageSlug,
  // legal.$slug, solutions.$slug) carries its own notFoundComponent.
  // This route was the exception: its not-found bubbled to the root,
  // where SSR renders the root head's default title while the client
  // applies this route's head() with no loaderData ("Not found") —
  // a hydration mismatch (React #418) on every unclaimed slug
  // (muse-frontend, 2026-12-02). The local component keeps the
  // not-found inside this match on both sides.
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
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { company, origin } = loaderData;
    const base = origin || "";
    const canonical = base ? `${base}/${company.slug}` : `/${company.slug}`;
    return {
      meta: [
        { title: `${company.name} — Book online with QUE` },
        {
          name: "description",
          content:
            company.tagline ||
            `Browse services, check availability, and book with ${company.name}.`,
        },
        { property: "og:title", content: `${company.name} — Book online` },
        { property: "og:url", content: canonical },
      ],
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  component: CanonicalTenantProfile,
});

function CanonicalTenantProfile() {
  const { slug } = Route.useParams();
  const data = Route.useLoaderData();
  const company = data.company as typeof data.company & {
    secondary_color?: string | null;
    font_heading?: string | null;
    font_body?: string | null;
    custom_css?: string | null;
  };

  return (
    <div className="que-brand min-h-screen bg-background">
      <BrandStyle
        accent={company.accent_color}
        secondary={company.secondary_color}
        fontHeading={company.font_heading}
        fontBody={company.font_body}
        customCss={company.custom_css}
      />
      <TenantHomeInline slug={slug} profilePath={`/${slug}`} />
    </div>
  );
}

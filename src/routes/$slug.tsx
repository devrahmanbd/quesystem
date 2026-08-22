import { createFileRoute, notFound } from "@tanstack/react-router";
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

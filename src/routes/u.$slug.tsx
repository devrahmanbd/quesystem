import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, queryOptions } from "@tanstack/react-query";
import { getTenantTheme } from "@/lib/tenant-theme.functions";
import { BrandStyle } from "@/components/brand-style";
import { SupportChatWidget } from "@/components/ai/support-chat-widget";

const themeQuery = (slug: string, fetcher: (a: { data: { slug: string } }) => Promise<any>) =>
  queryOptions({
    queryKey: ["tenant-theme", slug],
    queryFn: () => fetcher({ data: { slug } }),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
  });

export const Route = createFileRoute("/u/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug} — Book online with QUE` },
      {
        name: "description",
        content: `Browse services, check availability and book an appointment with ${params.slug} online.`,
      },
      { property: "og:title", content: `${params.slug} — Book online` },
      {
        property: "og:description",
        content: `Browse services, check availability and book an appointment with ${params.slug} online.`,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ params, context }) => {
    const theme = await getTenantTheme({ data: { slug: params.slug } });
    context.queryClient.setQueryData(["tenant-theme", params.slug], theme);
    return null;
  },
  component: TenantLayout,
});

function TenantLayout() {
  const { slug } = Route.useParams();
  const fetcher = useServerFn(getTenantTheme);
  const { data: theme } = useQuery(themeQuery(slug, fetcher as any));
  return (
    <div className="que-brand">
      {theme && (
        <BrandStyle
          accent={theme.accent_color}
          secondary={theme.secondary_color}
          fontHeading={theme.font_heading}
          fontBody={theme.font_body}
          customCss={theme.custom_css}
        />
      )}
      <Outlet />
      {theme?.id && (
        <SupportChatWidget companyId={theme.id} companyName={theme.name} />
      )}
    </div>
  );
}

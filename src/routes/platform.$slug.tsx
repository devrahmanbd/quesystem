import { createFileRoute, notFound } from "@tanstack/react-router";
import { platformPages } from "@/lib/marketing-content";
import { MarketingPageView } from "@/components/marketing-page";
import { QueBookingEnginePage } from "@/components/que-booking-engine-page";
import { QueHeadlessCmsPage } from "@/components/que-headless-cms-page";

export const Route = createFileRoute("/platform/$slug")({
  loader: ({ params }) => {
    const page = platformPages[params.slug];
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE" }] };
    const url = `/platform/${params.slug}`;
    return {
      meta: [
        { title: `${loaderData.title} — QUE` },
        { name: "description", content: loaderData.description },
        { property: "og:title", content: `${loaderData.title} — QUE` },
        { property: "og:description", content: loaderData.description },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  notFoundComponent: () => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-3xl">Page not found</h1>
    </main>
  ),
  errorComponent: ({ error }) => (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center text-destructive">
      {error.message}
    </main>
  ),
  component: () => {
    const params = Route.useParams({ select: (p) => p });
    if (params.slug === "booking-engine") return <QueBookingEnginePage />;
    if (params.slug === "headless-cms") return <QueHeadlessCmsPage />;
    return <MarketingPageView page={Route.useLoaderData()} />;
  },
});

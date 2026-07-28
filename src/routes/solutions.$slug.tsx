import { createFileRoute, notFound } from "@tanstack/react-router";
import { solutionPages } from "@/lib/marketing-content";
import { MarketingPageView } from "@/components/marketing-page";

export const Route = createFileRoute("/solutions/$slug")({
  loader: ({ params }) => {
    const page = solutionPages[params.slug];
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE" }] };
    const url = `/solutions/${params.slug}`;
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
  component: () => <MarketingPageView page={Route.useLoaderData()} />,
});

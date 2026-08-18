import { createFileRoute, notFound } from "@tanstack/react-router";
import { solutionPages } from "@/lib/marketing-content";
import { MarketingPageView } from "@/components/marketing-page";
import { QueStudiosPage } from "@/components/que-studios-page";
import { QueClinicsPage } from "@/components/que-clinics-page";
import { QueMultilocationPage } from "@/components/que-multilocation-page";

export const Route = createFileRoute("/solutions/$slug")({
  loader: ({ params }) => {
    const page = solutionPages[params.slug];
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE" }] };
    const url = `/solutions/${params.slug}`;
    const isStudios = params.slug === "studios-salons";
    const isClinics = params.slug === "clinics-medspas";
    const isMulti = params.slug === "multi-location-teams";
    return {
      meta: [
        { title: `${loaderData.title} — QUE` },
        { name: "description", content: loaderData.description },
        { property: "og:title", content: `${loaderData.title} — QUE` },
        { property: "og:description", content: loaderData.description },
        { property: "og:url", content: url },
        ...(isStudios
          ? [
              {
                name: "keywords",
                content:
                  "QUE booking, salon software, spa management, studio scheduling, class booking, membership management, walk-in queue, service business software",
              },
            ]
          : []),
        ...(isClinics
          ? [
              {
                name: "keywords",
                content:
                  "booking system for clinics, medspa software, medical practice scheduling, appointment intake forms, treatment room booking, practitioner scheduling, appointment deposits, patient follow-up",
              },
            ]
          : []),
        ...(isMulti
          ? [
              {
                name: "keywords",
                content:
                  "multi-location booking software, chain location management, franchise scheduling, location templates, staff roles across locations, bulk updates booking, audit log scheduling, centralized reporting",
              },
            ]
          : []),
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
    const params = Route.useParams();
    if (params.slug === "studios-salons") {
      return <QueStudiosPage />;
    }
    if (params.slug === "clinics-medspas") {
      return <QueClinicsPage />;
    }
    if (params.slug === "multi-location-teams") {
      return <QueMultilocationPage />;
    }
    return <MarketingPageView page={Route.useLoaderData()} />;
  },
});

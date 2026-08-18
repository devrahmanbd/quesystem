import { createFileRoute, notFound } from "@tanstack/react-router";
import { solutionPages } from "@/lib/marketing-content";
import { MarketingPageView } from "@/components/marketing-page";
import { QueStudiosPage } from "@/components/que-studios-page";
import { QueClinicsPage } from "@/components/que-clinics-page";
import { QueMultilocationPage } from "@/components/que-multilocation-page";
import { FAQ as MultilocationFaqs } from "@/components/que-multilocation-page";
import { keywordsFor } from "@/lib/seo-keywords";
import { FAQS as ClinicsFaqs } from "@/components/que-clinics-page";
import { FAQS as StudiosFaqs } from "@/components/que-studios-page";

const SOLUTIONS_ORIGIN = "https://que.qubickle.com";

export const Route = createFileRoute("/solutions/$slug")({
  loader: ({ params }) => {
    const page = solutionPages[params.slug];
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE" }] };
    const url = `${SOLUTIONS_ORIGIN}/solutions/${params.slug}`;
    const keywords = keywordsFor(`/solutions/${params.slug}`).join(", ");
    return {
      meta: [
        { title: `${loaderData.title} — QUE` },
        { name: "description", content: loaderData.description },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: `${loaderData.title} — QUE` },
        { property: "og:description", content: loaderData.description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: `${SOLUTIONS_ORIGIN}/og-preview.jpg` },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${loaderData.title} — QUE` },
        { name: "twitter:description", content: loaderData.description },
        { name: "twitter:image", content: `${SOLUTIONS_ORIGIN}/og-preview.jpg` },
      ],
      links: [{ rel: "canonical", href: url }],
      // Breadcrumb + FAQ structured data for solution pages that expose
      // an on-page FAQ block. Route-level head() items must be keyed
      // (meta / links / scripts), so the JSON-LD lives inside a scripts
      // entry, matching how the root emits its Organization schema.
      // Markup-only — no copy changes.
      // SSR-only guard: the client-side head re-run would otherwise append a
      // second copy of each block to the tags TanStack already rendered.
      // SSR-only guard: the client-side head re-run would otherwise append a
      // second copy of each block to the tags TanStack already rendered.
      // Breadcrumb + FAQ structured data for solution pages that expose
      // an on-page FAQ block. Route-level head() items must be keyed
      // (meta / links / scripts), so the JSON-LD lives inside a scripts
      // entry, matching how the root emits its Organization schema.
      // SSR-only guard: the client-side head re-run would otherwise append
      // a second copy of each block to the tags TanStack already rendered.
      // Markup-only — no copy changes.
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              ...(params.slug === "clinics-medspas"
                ? [
                    {
                      type: "application/ld+json" as const,
                      children: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "BreadcrumbList",
                        itemListElement: [
                          { "@type": "ListItem", position: 1, name: "Home", item: `${SOLUTIONS_ORIGIN}/` },
                          { "@type": "ListItem", position: 2, name: "Solutions", item: `${SOLUTIONS_ORIGIN}/solutions` },
                          { "@type": "ListItem", position: 3, name: "Clinics & MedSpas", item: url },
                        ],
                      }),
                    },
                    {
                      type: "application/ld+json" as const,
                      children: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "FAQPage",
                        mainEntity: ClinicsFaqs.map((f) => ({
                          "@type": "Question",
                          name: f.q,
                          acceptedAnswer: { "@type": "Answer", text: f.a },
                        })),
                      }),
                    },
                  ]
                : []),
              ...(params.slug === "studios-salons"
                ? [
                    {
                      type: "application/ld+json" as const,
                      children: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "BreadcrumbList",
                        itemListElement: [
                          { "@type": "ListItem", position: 1, name: "Home", item: `${SOLUTIONS_ORIGIN}/` },
                          { "@type": "ListItem", position: 2, name: "Solutions", item: `${SOLUTIONS_ORIGIN}/solutions` },
                          { "@type": "ListItem", position: 3, name: "Studios & Salons", item: url },
                        ],
                      }),
                    },
                    {
                      type: "application/ld+json" as const,
                      children: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "FAQPage",
                        mainEntity: StudiosFaqs.map((f) => ({
                          "@type": "Question",
                          name: f.q,
                          acceptedAnswer: { "@type": "Answer", text: f.a },
                        })),
                      }),
                    },
                  ]
                : []),
              ...(params.slug === "multi-location-teams"
                ? [
                    {
                      type: "application/ld+json" as const,
                      children: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "BreadcrumbList",
                        itemListElement: [
                          { "@type": "ListItem", position: 1, name: "Home", item: `${SOLUTIONS_ORIGIN}/` },
                          { "@type": "ListItem", position: 2, name: "Solutions", item: `${SOLUTIONS_ORIGIN}/solutions` },
                          { "@type": "ListItem", position: 3, name: "Multi-Location Teams", item: url },
                        ],
                      }),
                    },
                    {
                      type: "application/ld+json" as const,
                      children: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "FAQPage",
                        mainEntity: MultilocationFaqs.map((f) => ({
                          "@type": "Question",
                          name: f.q,
                          acceptedAnswer: { "@type": "Answer", text: f.a },
                        })),
                      }),
                    },
                  ]
                : []),
            ],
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

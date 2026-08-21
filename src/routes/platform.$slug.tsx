import { createFileRoute, notFound } from "@tanstack/react-router";
import { platformPages } from "@/lib/marketing-content";
import { MarketingPageView } from "@/components/marketing-page";
import { QueBookingEnginePage } from "@/components/que-booking-engine-page";
import { keywordsFor } from "@/lib/seo-keywords";

const PLATFORM_ORIGIN = "https://que.qubickle.com";

export const Route = createFileRoute("/platform/$slug")({
  loader: ({ params }) => {
    const page = platformPages[params.slug];
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found — QUE" }] };
    const url = `${PLATFORM_ORIGIN}/platform/${params.slug}`;
    const keywords = keywordsFor(`/platform/${params.slug}`).join(", ");
    const faqJsonLd = loaderData.faqs?.length
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: loaderData.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.q,
            acceptedAnswer: { "@type": "Answer", text: faq.a },
          })),
        }
      : null;
    return {
      meta: [
        { title: `${loaderData.title} — QUE` },
        { name: "description", content: loaderData.description },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: `${loaderData.title} — QUE` },
        { property: "og:description", content: loaderData.description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: `${PLATFORM_ORIGIN}/og-preview.jpg` },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${loaderData.title} — QUE` },
        { name: "twitter:description", content: loaderData.description },
        { name: "twitter:image", content: `${PLATFORM_ORIGIN}/og-preview.jpg` },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts:
        typeof window === "undefined" && faqJsonLd
          ? [{ type: "application/ld+json", children: JSON.stringify(faqJsonLd) }]
          : [],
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
    return <MarketingPageView page={Route.useLoaderData()} />;
  },
});

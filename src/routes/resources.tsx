import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { QueResourcesLibrary } from "@/components/que-resources-library";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { FAQS, RESOURCE_GUIDES } from "@/components/que-resources-data";

/* SSR-only guard: the client-side head re-run would otherwise append a second
 * JSON-LD block every navigation, so schemas render only during SSR. */
const SSR_ONLY = typeof window !== "undefined";

export const Route = createFileRoute("/resources")({
  head: () => ({
    links: [{ rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/resources", {
      keywords: keywordsFor("/resources"),
      ogImage: "https://que.qubickle.com/marketing/que-product-resources.png",
      title: "Resources — guides for booking-led teams · QUE",
      description:
        "Governed guides and playbooks for appointment management: productivity systems, studios and salons, clinics and med spas, and multi-location teams.",
    }),
    // publicMetaFor already emits the absolute canonical for /resources;
    // adding another here would duplicate the link tag in the head.
    scripts: SSR_ONLY
      ? []
      : [
          {
            type: "application/ld+json" as const,
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: "QUE Resources Library",
              url: "https://que.qubickle.com/resources",
              description:
                "Curated guides, playbooks and checklists for booking-led operations, published by QUE — a product of QUBICKLE.",
              publisher: {
                "@type": "Organization",
                name: "QUBICKLE",
                url: "https://que.qubickle.com/",
              },
              mainEntity: {
                "@type": "ItemList",
                name: "QUE resource library",
                itemListElement: RESOURCE_GUIDES.map((g, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  item: {
                    "@type": "Article",
                    headline: g.title,
                    description: g.excerpt,
                    url: `https://que.qubickle.com/blog/${g.slug}`,
                    inLanguage: "en-US",
                  },
                })),
              },
            }),
          },
          {
            type: "application/ld+json" as const,
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: FAQS.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            }),
          },
        ],
  }),
  component: () => <QueResourcesLibrary />,
});

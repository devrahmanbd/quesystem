import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { getCompetitor, listCompetitors, type ComparisonCompetitor } from "@/lib/comparison-data";
import { publicMetaFor } from "@/lib/public-meta";
import { fitMetaTitle } from "@/lib/public-seo";
import { Check, ChevronDown } from "lucide-react";
import marketingCss from "../styles/marketing.css?url";

export const Route = createFileRoute("/compare/$slug")({
  loader: ({ params }) => {
    const competitor = getCompetitor(params.slug);
    if (!competitor) throw notFound();
    return competitor;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Comparison Not Found — QUE" }] };
    const competitor = loaderData;
    const url = `/compare/${params.slug}`;
    const fullUrl = `https://que.qubickle.com${url}`;
    const title = fitMetaTitle(`QUE vs ${competitor.name}: 2026 Comparison & Review — QUE`);
    const description = `QUE vs ${competitor.name}: what QUE does for clinics, salons, and practices, and where the fit differs.`;

    return {
      meta: publicMetaFor(url, {
        title,
        description,
        keywords: [
          `QUE vs ${competitor.name}`,
          `${competitor.name} alternative`,
          `${competitor.name} competitors`,
          `best alternative to ${competitor.name}`,
          "QUE booking system",
          "QUBICKLE",
        ],
      }),
      links: [{ rel: "stylesheet", href: marketingCss }],
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "Product",
                  name: `QUE vs ${competitor.name}`,
                  description,
                  brand: {
                    "@type": "Brand",
                    name: "QUE",
                  },
                  url: fullUrl,
                }),
              },
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    {
                      "@type": "ListItem",
                      position: 1,
                      name: "Home",
                      item: "https://que.qubickle.com/",
                    },
                    {
                      "@type": "ListItem",
                      position: 2,
                      name: "Comparisons",
                      item: "https://que.qubickle.com/compare",
                    },
                    {
                      "@type": "ListItem",
                      position: 3,
                      name: `QUE vs ${competitor.name}`,
                      item: fullUrl,
                    },
                  ],
                }),
              },
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: competitor.faq.map((item) => ({
                    "@type": "Question",
                    name: item.question,
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: item.answer,
                    },
                  })),
                }),
              },
            ],
    };
  },
  notFoundComponent: () => (
    <div className="mkt-page">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h1 className="mkt-display">Competitor Not Found</h1>
            <p className="mkt-lede">We have not published a comparison for this tool yet.</p>
            <Link to="/compare" className="mkt-btn mkt-btn-primary">
              View All Comparisons
            </Link>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  ),
  component: CompareSlugPage,
});

function CompareSlugPage() {
  const competitor = Route.useLoaderData() as ComparisonCompetitor;
  const otherCompetitors = listCompetitors().filter((c) => c.slug !== competitor.slug);

  return (
    <div className="mkt-page">
      <PublicSiteNav />

      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h1 className="mkt-display">QUE vs {competitor.name}</h1>
            <p className="mkt-lede">
              {competitor.tagline} {competitor.positioning}
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start Free Trial
              </Link>
              <a href="#capabilities" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                See What QUE Does
              </a>
            </div>
          </div>
        </section>

        <section id="capabilities" className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">What QUE does</h2>
            <p className="mkt-lede">
              Each capability below is stated as a mechanism, not a verdict about {competitor.name}.
            </p>

            <div className="overflow-x-auto">
              <table className="mkt-table">
                <thead>
                  <tr>
                    <th scope="col">Capability</th>
                    <th scope="col">What QUE does</th>
                    <th scope="col">Why it matters</th>
                  </tr>
                </thead>
                <tbody>
                  {competitor.capabilities.map((row) => (
                    <tr key={row.feature}>
                      <th scope="row">{row.feature}</th>
                      <td>{row.que}</td>
                      <td>{row.why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">Why teams choose QUE</h3>
                <ul className="space-y-3">
                  {competitor.strengths.map((item) => (
                    <li key={item} className="flex items-start gap-3 mkt-body">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">What QUE assumes</h3>
                <ul className="space-y-3">
                  {competitor.fitDifferences.map((item) => (
                    <li key={item} className="mkt-body">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mkt-card mkt-card--soft flex flex-col gap-4">
              <h3 className="mkt-title-md">When does {competitor.name} still make sense?</h3>
              <p className="mkt-body">{competitor.whenToChooseCompetitor}</p>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Questions about switching</h2>
            <div className="space-y-4">
              {competitor.faq.map((item) => (
                <details key={item.question} className="mkt-faq">
                  <summary>
                    {item.question}
                    <ChevronDown aria-hidden="true" size={20} className="mkt-faq__chevron" />
                  </summary>
                  <div className="mkt-faq__answer mkt-body">{item.answer}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h3 className="mkt-title-md">Other scheduling comparisons</h3>
            <div className="flex flex-wrap gap-4">
              {otherCompetitors.map((other) => (
                <Link
                  key={other.slug}
                  to="/compare/$slug"
                  params={{ slug: other.slug }}
                  className="mkt-btn mkt-btn-secondary"
                >
                  QUE vs {other.name}
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Switch from {competitor.name} to QUE</h2>
            <p className="mkt-lede">
              Keep your Google or Outlook calendar synced. Set up deposits, reminders, and your
              booking page on your own domain.
            </p>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
            >
              Start Free 14-Day Trial
            </Link>
          </div>
        </section>
      </main>

      <QueSiteFooter />
    </div>
  );
}

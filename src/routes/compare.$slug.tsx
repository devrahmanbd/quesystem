import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { getCompetitor, listCompetitors, type ComparisonCompetitor } from "@/lib/comparison-data";
import { publicMetaFor, canonicalLink, siteStructuredDataScripts } from "@/lib/public-meta";
import { fitMetaTitle } from "@/lib/public-seo";
import { Check, ChevronDown } from "lucide-react";
import marketingCss from "../styles/marketing-v3.css?url";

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
      links: [canonicalLink(url), { rel: "stylesheet", href: marketingCss }],
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              ...siteStructuredDataScripts(),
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
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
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

      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">QUE vs {competitor.name}</h1>
            <p className="mkt-lede">
              {competitor.tagline} {competitor.positioning}
            </p>
            <div className="mkt-statement__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
              <a href="#capabilities" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                See What QUE Does
              </a>
            </div>
          </div>
        </section>

        <section id="capabilities" className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">What QUE does</h2>
            <p className="mkt-lede mt-6">
              Each capability below is stated as a mechanism, not a verdict about {competitor.name}.
            </p>

            <div className="mkt-table-wrap">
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

        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <div className="mkt-ruled mkt-ruled--flush">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Why teams choose QUE</h3>
                <ul className="mkt-checks mkt-ruled__body">
                  {competitor.strengths.map((item) => (
                    <li key={item}>
                      <Check aria-hidden="true" size={20} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">What QUE assumes</h3>
                <div className="mkt-ruled__body flex flex-col gap-3">
                  {competitor.fitDifferences.map((item) => (
                    <p key={item}>{item}</p>
                  ))}
                </div>
              </div>

              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">When does {competitor.name} still make sense?</h3>
                <p className="mkt-ruled__body">{competitor.whenToChooseCompetitor}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-narrow">
          <div className="mkt-container">
            <h2 className="mkt-faq-head">Questions about switching</h2>
            <div className="mkt-faq-list">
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
          <div className="mkt-container">
            <h3 className="mkt-title">Other scheduling comparisons</h3>
            <div className="mt-6 flex flex-wrap gap-4">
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

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Switch from {competitor.name} to QUE</h2>
            <p className="mkt-close__lede">
              Keep your Google or Outlook calendar synced. Set up your services, staff and your
              booking page on your own domain.
            </p>
            <div className="mkt-close__action">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
            </div>
          </div>
        </section>
      </main>

      <QueSiteFooter />
    </div>
  );
}

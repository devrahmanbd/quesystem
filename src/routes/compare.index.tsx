import { Link, createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { listCompetitors } from "@/lib/comparison-data";
import { publicMetaFor, canonicalLink, siteStructuredDataScripts } from "@/lib/public-meta";
import { Check } from "lucide-react";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/compare/")({
  head: () => ({
    meta: publicMetaFor("/compare", {
      title: "QUE compared with Calendly, Acuity and Fresha",
      description:
        "How QUE compares with Calendly, Cal.com, Acuity Scheduling and Fresha for salons, studios and clinics, including where another product fits better.",
      keywords: [
        "calendly alternative",
        "cal com alternative",
        "acuity scheduling alternative",
        "fresha alternative",
        "best appointment scheduling software 2026",
        "QUE vs Calendly",
        "QUE",
        "QUBICKLE",
      ],
    }),
    links: [
      canonicalLink("/compare"),
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
    scripts:
      typeof window !== "undefined"
        ? []
        : [
            ...siteStructuredDataScripts(),
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "ItemList",
                name: "Best Appointment Scheduling Alternatives 2026",
                itemListOrder: "https://schema.org/ItemListOrderDescending",
                numberOfItems: 4,
                itemListElement: [
                  {
                    "@type": "ListItem",
                    position: 1,
                    name: "QUE vs Calendly",
                    url: "https://que.qubickle.com/compare/calendly",
                  },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: "QUE vs Cal.com",
                    url: "https://que.qubickle.com/compare/cal-com",
                  },
                  {
                    "@type": "ListItem",
                    position: 3,
                    name: "QUE vs Acuity Scheduling",
                    url: "https://que.qubickle.com/compare/acuity",
                  },
                  {
                    "@type": "ListItem",
                    position: 4,
                    name: "QUE vs Fresha",
                    url: "https://que.qubickle.com/compare/fresha",
                  },
                ],
              }),
            },
          ],
  }),
  component: CompareIndexPage,
});

function CompareIndexPage() {
  const competitors = listCompetitors();

  return (
    <div className="mkt-page">
      <PublicSiteNav />

      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">QUE, compared.</h1>
            <p className="mkt-lede">
              Four comparisons for teams coming from another scheduler. Each one states what QUE
              does, and where the fit differs.
            </p>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Four comparisons</h2>
            <div className="mkt-ruled">
              {competitors.map((c) => (
                <article key={c.slug} className="mkt-ruled__row">
                  <div>
                    <h3 className="mkt-ruled__title">QUE vs {c.name}</h3>
                    <p className="mkt-muted mt-2 text-sm">{c.category}</p>
                  </div>
                  <div className="mkt-ruled__body">
                    <p>{c.tagline}</p>
                    <p className="mt-3">{c.positioning}</p>
                    <ul className="mkt-checks mt-4">
                      {c.strengths.slice(0, 3).map((strength) => (
                        <li key={strength}>
                          <Check aria-hidden="true" size={20} />
                          <span>{strength}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-5">
                      <Link
                        to="/compare/$slug"
                        params={{ slug: c.slug }}
                        className="mkt-btn mkt-btn-secondary"
                      >
                        Read the comparison
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <h2 className="mkt-section-head">What every comparison turns on</h2>
            <p className="mkt-lede mt-6">
              The capabilities below are the same on every comparison page. They are what QUE does,
              stated as mechanisms.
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
                  <tr>
                    <th scope="row">One booking per slot</th>
                    <td>Availability and booking in one transaction, guarded by advisory locks</td>
                    <td>Two requests for the same slot cannot both succeed.</td>
                  </tr>
                  <tr>
                    <th scope="row">Waitlist for released slots</th>
                    <td>Released slots can be offered to customers on your waitlist</td>
                    <td>The booking carries a commitment before the appointment.</td>
                  </tr>
                  <tr>
                    <th scope="row">Reminders</th>
                    <td>Confirmation and reminder emails to customers</td>
                    <td>Clients are reminded before the appointment, with consent respected.</td>
                  </tr>
                  <tr>
                    <th scope="row">Booking pages on your domain</th>
                    <td>Page builder, hosted on your own domain</td>
                    <td>The booking page reads as your brand, not a platform link.</td>
                  </tr>
                  <tr>
                    <th scope="row">Roles for the team</th>
                    <td>Owners, staff, and reception see only what their role allows</td>
                    <td>Financial data stays with the owner.</td>
                  </tr>
                  <tr>
                    <th scope="row">Flat monthly rate</th>
                    <td>One monthly rate, no commission on bookings</td>
                    <td>The revenue from a booking stays with the business.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Ready to see your floor in QUE?</h2>
            <p className="mkt-close__lede">
              Start a trial, connect a calendar, and set up your first services.
            </p>
            <div className="mkt-close__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
              <Link to="/why-que" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                Read Why QUE
              </Link>
            </div>
          </div>
        </section>
      </main>

      <QueSiteFooter />
    </div>
  );
}

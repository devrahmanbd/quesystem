import { Link, createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { listCompetitors } from "@/lib/comparison-data";
import { publicMetaFor } from "@/lib/public-meta";
import { Check } from "lucide-react";
import marketingCss from "../styles/marketing.css?url";

export const Route = createFileRoute("/compare/")({
  head: () => ({
    meta: publicMetaFor("/compare", {
      title: "Compare Scheduling Software & Alternatives — QUE",
      description:
        "QUE compared with Calendly, Cal.com, Acuity, and Fresha: what QUE does, and where the fit differs.",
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
    links: [{ rel: "stylesheet", href: marketingCss }],
    scripts:
      typeof window !== "undefined"
        ? []
        : [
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

      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h1 className="mkt-display">QUE, compared.</h1>
            <p className="mkt-lede">
              Four comparisons for teams coming from another scheduler. Each one states what QUE
              does, and where the fit differs.
            </p>
          </div>
        </section>

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Four comparisons</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {competitors.map((c) => (
                <article key={c.slug} className="mkt-card flex flex-col gap-4">
                  <h3 className="mkt-title-md">QUE vs {c.name}</h3>
                  <p className="mkt-caption">{c.category}</p>
                  <p className="mkt-body">{c.tagline}</p>
                  <p className="mkt-body">{c.positioning}</p>

                  <ul className="space-y-2">
                    {c.strengths.slice(0, 3).map((strength) => (
                      <li key={strength} className="flex items-start gap-3 mkt-body">
                        <Check aria-hidden="true" size={20} className="shrink-0" />
                        <span>{strength}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-4">
                    <Link
                      to="/compare/$slug"
                      params={{ slug: c.slug }}
                      className="mkt-btn mkt-btn-secondary"
                    >
                      Read the comparison
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">What every comparison turns on</h2>
            <p className="mkt-lede">
              The capabilities below are the same on every comparison page. They are what QUE
              does, stated as mechanisms.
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
                  <tr>
                    <th scope="row">One booking per slot</th>
                    <td>Availability and booking in one transaction, guarded by advisory locks</td>
                    <td>Two requests for the same slot cannot both succeed.</td>
                  </tr>
                  <tr>
                    <th scope="row">Deposits at booking time</th>
                    <td>Deposit checkout through Stripe, for the amount you set</td>
                    <td>The booking carries a commitment before the appointment.</td>
                  </tr>
                  <tr>
                    <th scope="row">Reminders</th>
                    <td>Automated reminders by SMS and email, in scheduled waves</td>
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

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Ready to see your floor in QUE?</h2>
            <p className="mkt-lede">
              Start a trial, connect a calendar, and set up your first services.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start Free Trial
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

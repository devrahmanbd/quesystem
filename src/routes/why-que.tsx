import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
      keywords: keywordsFor("/why-que"),
      title: "Why QUE — Stop Losing Hours to Scheduling Chaos",
      description:
        "The cost of fragmented calendars: no-shows, double bookings, and endless phone tag. How unified floor management holds the day together.",
    }),
    links: [
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
  }),
  component: WhyQuePage,
});

function WhyQuePage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <p className="mkt-eyebrow mkt-eyebrow--muted">QUE / Why QUE</p>
            <h1 className="mkt-display">Why teams switch to QUE</h1>
            <p className="mkt-lede">
              Generic booking links aren’t enough when you’re managing a physical location, staff
              schedules, and complex treatments.
            </p>
            <div className="mkt-statement__actions">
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

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">What QUE does</h2>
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
                    <th scope="row">Unified floor view</th>
                    <td>
                      The workline shows now, next, and at-risk appointments in one view, with the
                      status of every booking on the day.
                    </td>
                    <td>One calendar for the whole floor, not one per person.</td>
                  </tr>
                  <tr>
                    <th scope="row">Deposit collection</th>
                    <td>
                      A flat fee or percentage deposit at booking time, collected through Stripe
                      Checkout. Refunds are recorded when Stripe reports them.
                    </td>
                    <td>The slot is held by a commitment, not a promise.</td>
                  </tr>
                  <tr>
                    <th scope="row">Custom page builder</th>
                    <td>
                      Build branded booking pages without writing code, and host them on your own
                      domain. Custom colors and fonts.
                    </td>
                    <td>Clients book on pages that read as your brand.</td>
                  </tr>
                  <tr>
                    <th scope="row">Role-based access</th>
                    <td>Owners, staff, and reception see only what their role allows.</td>
                    <td>Financial data stays private to owners.</td>
                  </tr>
                  <tr>
                    <th scope="row">Multiple storefronts</th>
                    <td>Multi-storefront support on one account, with advanced analytics.</td>
                    <td>
                      Running more than one storefront shouldn’t mean logging into multiple
                      accounts.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Try QUE on your own floor</h2>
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

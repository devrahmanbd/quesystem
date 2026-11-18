import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing.css?url";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
      keywords: keywordsFor("/why-que"),
      title: "Why QUE — Stop Losing Hours to Scheduling Chaos",
      description:
        "The cost of fragmented calendars: no-shows, double bookings, and endless phone tag. How unified floor management holds the day together.",
    }),
    links: [{ rel: "stylesheet", href: marketingCss }],
  }),
  component: WhyQuePage,
});

function WhyQuePage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow text-center">
            <h1 className="mkt-display">Why teams switch to QUE</h1>
            <p className="mkt-lede mx-auto">
              Generic booking links aren’t enough when you’re managing a physical location, staff
              schedules, and complex treatments.
            </p>
            <div>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start Free Trial
              </Link>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">What QUE does</h2>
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
                      Checkout.
                    </td>
                    <td>The slot is held by a commitment, not a promise.</td>
                  </tr>
                  <tr>
                    <th scope="row">Custom page builder</th>
                    <td>
                      Build branded booking pages without writing code, and host them on your own
                      domain.
                    </td>
                    <td>Clients book on pages that read as your brand.</td>
                  </tr>
                  <tr>
                    <th scope="row">Role-based access</th>
                    <td>Owners, staff, and reception see only what their role allows.</td>
                    <td>Financial data stays private to owners.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Built for the floor, not the link</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">Deposits at booking time</h3>
                <p className="mkt-body">
                  Stop losing revenue to empty chairs. QUE makes it easy to require a flat fee or
                  percentage deposit at the time of booking.
                </p>
                <ul className="mkt-pricing-list">
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Secure payments via Stripe Checkout</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Refunds are recorded when Stripe reports them</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Card details captured through Stripe Checkout</span>
                  </li>
                </ul>
              </div>
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">Manage multiple locations from one login</h3>
                <p className="mkt-body">
                  Running more than one storefront shouldn't mean logging into multiple accounts.
                  See your entire operation and manage staff schedules from a single dashboard.
                </p>
                <ul className="mkt-pricing-list">
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Multi-storefront support</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Advanced analytics</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>One account, every storefront</span>
                  </li>
                </ul>
              </div>
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">A booking page that looks like your brand</h3>
                <p className="mkt-body">
                  Stop sending clients to generic third-party links. Use our built-in page builder
                  to create a booking experience that matches your website's aesthetic.
                </p>
                <ul className="mkt-pricing-list">
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Custom colors and fonts</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Zero coding required</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Host on your own custom domain</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Try QUE on your own floor</h2>
            <div>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start Free Trial
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

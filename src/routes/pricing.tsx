import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing.css?url";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        keywords: keywordsFor("/pricing"),
        title: "Transparent Pricing for Growing Booking Businesses — QUE",
        description:
          "Simple, flat monthly rates starting at $29/mo with zero percentage take-rates or per-booking penalties. 14-day free trial on all plans.",
      }),
    ],
    links: [{ rel: "stylesheet", href: marketingCss }],
  }),
  component: PricingPage,
});

function PricingPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow text-center">
            <h1 className="mkt-display">Simple pricing, no surprises</h1>
            <p className="mkt-lede mx-auto">
              Stop paying per-booking fees or getting penalized for growing. We charge a flat
              monthly rate for your entire floor.
            </p>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-2 sm:gap-6">
              <span className="flex items-center gap-2 text-sm font-bold">
                <Check aria-hidden="true" size={16} className="mkt-icon-success" />
                No per-booking fees
              </span>
              <span className="flex items-center gap-2 text-sm font-bold">
                <Check aria-hidden="true" size={16} className="mkt-icon-success" />
                Cancel anytime
              </span>
              <span className="flex items-center gap-2 text-sm font-bold">
                <Check aria-hidden="true" size={16} className="mkt-icon-success" />
                14-day free trial
              </span>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-pricing-grid">
              <div className="mkt-card mkt-pricing-card">
                <div className="mkt-pricing-flag" />
                <div className="mkt-pricing-head">
                  <h2 className="mkt-title">Solo</h2>
                  <p className="mkt-body">For independent professionals just starting out.</p>
                  <p>
                    <span className="mkt-pricing-price">$29</span>{" "}
                    <span className="mkt-pricing-per">/month</span>
                  </p>
                </div>
                <ul className="mkt-pricing-list">
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>1 Calendar Sync</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Stripe Payments</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Standard Booking Page</span>
                  </li>
                </ul>
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="mkt-btn mkt-btn-secondary"
                >
                  Start Free Trial
                </Link>
              </div>

              <div className="mkt-card mkt-card--calm mkt-pricing-card">
                <div className="mkt-pricing-flag">
                  <span className="mkt-badge mkt-badge--calm">Most popular</span>
                </div>
                <div className="mkt-pricing-head">
                  <h2 className="mkt-title">Floor</h2>
                  <p className="mkt-body">For growing teams managing a busy floor.</p>
                  <p>
                    <span className="mkt-pricing-price">$79</span>{" "}
                    <span className="mkt-pricing-per">/month</span>
                  </p>
                </div>
                <ul className="mkt-pricing-list">
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>
                      <strong>Everything in Solo, plus:</strong>
                    </span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Unlimited Staff Accounts</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Automated SMS Reminders</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Role-Based Access</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Custom Page Builder</span>
                  </li>
                </ul>
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="mkt-btn mkt-btn-calm"
                >
                  Start Free Trial
                </Link>
              </div>

              <div className="mkt-card mkt-pricing-card">
                <div className="mkt-pricing-flag" />
                <div className="mkt-pricing-head">
                  <h2 className="mkt-title">Multi-Location</h2>
                  <p className="mkt-body">For enterprises managing multiple storefronts.</p>
                  <p>
                    <span className="mkt-pricing-price">$199</span>{" "}
                    <span className="mkt-pricing-per">/month</span>
                  </p>
                </div>
                <ul className="mkt-pricing-list">
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>
                      <strong>Everything in Floor, plus:</strong>
                    </span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Multi-Storefront Support</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Advanced Analytics</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>API Access &amp; Webhooks</span>
                  </li>
                  <li>
                    <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                    <span>Priority Support</span>
                  </li>
                </ul>
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="mkt-btn mkt-btn-secondary"
                >
                  Start Free Trial
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Compare features</h2>
            <div className="overflow-x-auto">
              <table className="mkt-table">
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col">Solo</th>
                    <th scope="col" className="mkt-col--featured">Floor</th>
                    <th scope="col">Multi-Location</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Calendar sync</th>
                    <td>1 account</td>
                    <td className="mkt-col--featured">Unlimited</td>
                    <td>Unlimited</td>
                  </tr>
                  <tr>
                    <th scope="row">Staff accounts</th>
                    <td>Not included</td>
                    <td className="mkt-col--featured">Unlimited</td>
                    <td>Unlimited</td>
                  </tr>
                  <tr>
                    <th scope="row">Automated SMS</th>
                    <td>Not included</td>
                    <td className="mkt-col--featured">
                      <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                      <span className="sr-only">Included</span>
                    </td>
                    <td>
                      <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                      <span className="sr-only">Included</span>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Custom builder</th>
                    <td>Not included</td>
                    <td className="mkt-col--featured">
                      <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                      <span className="sr-only">Included</span>
                    </td>
                    <td>
                      <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                      <span className="sr-only">Included</span>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">API and webhooks</th>
                    <td>Not included</td>
                    <td className="mkt-col--featured">Not included</td>
                    <td>
                      <Check aria-hidden="true" size={20} className="mkt-icon-action" />
                      <span className="sr-only">Included</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-container--narrow mkt-flow">
            <h2 className="mkt-section-head">Pricing FAQ</h2>
            <div className="space-y-4">
              {[
                {
                  q: "How does the 14-day free trial work?",
                  a: "You get full access to the Floor plan for 14 days. No credit card required to start. If you choose not to upgrade, your account will be paused until you're ready.",
                },
                {
                  q: "Are there any per-booking or hidden fees?",
                  a: "Absolutely not. QUE charges a flat monthly fee. If you use Stripe for payments, you will pay their standard processing fees directly to them.",
                },
                {
                  q: "Can I cancel my subscription anytime?",
                  a: "Yes, QUE is a month-to-month service. There are no long-term contracts or cancellation fees.",
                },
                {
                  q: "Do you offer refunds?",
                  a: "Refund terms depend on the agreement that governs your plan and on the payment provider. Cancellation stops future billing; it does not automatically reverse a charge. The refund policy explains what to check.",
                },
              ].map((faq) => (
                <details key={faq.q} className="mkt-faq">
                  <summary>
                    {faq.q}
                    <ChevronDown aria-hidden="true" size={20} className="mkt-faq__chevron" />
                  </summary>
                  <div className="mkt-faq__answer mkt-body">{faq.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Start your free trial today</h2>
            <div>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start 14-Day Free Trial
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

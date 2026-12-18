import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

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
  component: PricingPage,
});

function Included() {
  return (
    <>
      <Check aria-hidden="true" size={20} className="mkt-table__check" />
      <span className="sr-only">Included</span>
    </>
  );
}

function PricingPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <p className="mkt-eyebrow mkt-eyebrow--muted">QUE / Pricing</p>
            <h1 className="mkt-display">Simple pricing, no surprises</h1>
            <p className="mkt-lede">
              Stop paying per-booking fees or getting penalized for growing. We charge a flat
              monthly rate for your entire floor.
            </p>
            <ul className="mkt-checks mkt-checks--row">
              <li>
                <Check aria-hidden="true" size={16} />
                No per-booking fees
              </li>
              <li>
                <Check aria-hidden="true" size={16} />
                Cancel anytime
              </li>
              <li>
                <Check aria-hidden="true" size={16} />
                14-day free trial
              </li>
            </ul>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-table-wrap mkt-table-wrap--flush">
              <table className="mkt-table">
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col" className="mkt-table__plan">
                      Solo
                    </th>
                    <th scope="col" className="mkt-table__plan">
                      Floor
                    </th>
                    <th scope="col" className="mkt-table__plan">
                      Multi-Location
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Monthly rate</th>
                    <td>
                      <span className="mkt-plans__price">$29</span>{" "}
                      <span className="mkt-plans__per">/month</span>
                    </td>
                    <td>
                      <span className="mkt-plans__price">$79</span>{" "}
                      <span className="mkt-plans__per">/month</span>
                    </td>
                    <td>
                      <span className="mkt-plans__price">$199</span>{" "}
                      <span className="mkt-plans__per">/month</span>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">For whom</th>
                    <td>For independent professionals just starting out.</td>
                    <td>For growing teams managing a busy floor.</td>
                    <td>For enterprises managing multiple storefronts.</td>
                  </tr>
                  <tr>
                    <th scope="row">Calendar sync</th>
                    <td>1 account</td>
                    <td>Unlimited</td>
                    <td>Unlimited</td>
                  </tr>
                  <tr>
                    <th scope="row">Staff accounts</th>
                    <td>Not included</td>
                    <td>Unlimited</td>
                    <td>Unlimited</td>
                  </tr>
                  <tr>
                    <th scope="row">Automated SMS</th>
                    <td>Not included</td>
                    <td>
                      <Included />
                    </td>
                    <td>
                      <Included />
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Page builder</th>
                    <td>Standard page</td>
                    <td>Custom builder</td>
                    <td>Custom builder</td>
                  </tr>
                  <tr>
                    <th scope="row">Stripe payments</th>
                    <td>
                      <Included />
                    </td>
                    <td>
                      <Included />
                    </td>
                    <td>
                      <Included />
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Multi-storefront support</th>
                    <td>Not included</td>
                    <td>Not included</td>
                    <td>
                      <Included />
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Advanced analytics</th>
                    <td>Not included</td>
                    <td>Not included</td>
                    <td>
                      <Included />
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">API and webhooks</th>
                    <td>Not included</td>
                    <td>Not included</td>
                    <td>
                      <Included />
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Priority support</th>
                    <td>Not included</td>
                    <td>Not included</td>
                    <td>
                      <Included />
                    </td>
                  </tr>
                  <tr className="mkt-table__cta">
                    <th scope="row">
                      <span className="sr-only">Get started</span>
                    </th>
                    <td>
                      <Link
                        to="/auth"
                        search={{ mode: "signup" }}
                        className="mkt-btn mkt-btn-secondary whitespace-nowrap"
                      >
                        Create your workspace
                      </Link>
                    </td>
                    <td>
                      <Link
                        to="/auth"
                        search={{ mode: "signup" }}
                        className="mkt-btn mkt-btn-secondary whitespace-nowrap"
                      >
                        Create your workspace
                      </Link>
                    </td>
                    <td>
                      <Link
                        to="/auth"
                        search={{ mode: "signup" }}
                        className="mkt-btn mkt-btn-secondary whitespace-nowrap"
                      >
                        Create your workspace
                      </Link>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mkt-table__mobile-action">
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

        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <h2 className="mkt-faq-head">Pricing FAQ</h2>
            <div className="mkt-faq-list">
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

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Start your free trial today</h2>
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

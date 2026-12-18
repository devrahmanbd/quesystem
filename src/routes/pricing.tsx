import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPlans } from "@/lib/admin.functions";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        keywords: keywordsFor("/pricing"),
        title: "Transparent Pricing for Growing Booking Businesses — QUE",
        description:
          "Flat monthly rates with zero percentage take-rates or per-booking penalties. 14-day free trial on all plans.",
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

/**
 * Public pricing reads the canonical plans table (listPlans: active
 * plans by sort_order) — the same data Plans & Entitlements edits.
 * No hardcoded rates: if plans cannot be loaded, pricing is honestly
 * unavailable rather than stale marketing numbers.
 */
function CanonicalPlanTable() {
  const plansFn = useServerFn(listPlans);
  const {
    data: plans,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => plansFn(),
  });
  if (isLoading) return <p className="mkt-lede">Loading current plans…</p>;
  if (isError || !plans || plans.length === 0)
    return (
      <p className="mkt-lede">
        Current pricing is temporarily unavailable. Please contact us and we will confirm the
        current plans — we do not publish stale rates.
      </p>
    );
  const quota = (v: number | null) => (v === null ? "Unlimited" : String(v));
  const flag = (v: boolean) => (v ? <Included /> : "Not included");
  type PublicPlan = Awaited<ReturnType<typeof listPlans>>[number];
  const rows: { label: string; cell: (plan: PublicPlan) => React.ReactNode }[] = [
    {
      label: "Rate",
      cell: (plan) => (
        <>
          <span className="mkt-plans__price">
            {(plan.price_cents / 100).toFixed(plan.price_cents % 100 === 0 ? 0 : 2)}{" "}
            {plan.currency.toUpperCase()}
          </span>{" "}
          <span className="mkt-plans__per">/{plan.billing_interval ?? "month"}</span>
        </>
      ),
    },
    { label: "For whom", cell: (plan) => plan.description ?? "—" },
    {
      label: "Free trial",
      cell: (plan) => (plan.trial_days && plan.trial_days > 0 ? `${plan.trial_days} days` : "—"),
    },
    { label: "Bookings / month", cell: (plan) => quota(plan.max_bookings_per_month) },
    { label: "Staff accounts", cell: (plan) => quota(plan.max_staff) },
    { label: "Branches", cell: (plan) => quota(plan.max_branches) },
    { label: "Locations", cell: (plan) => quota(plan.max_locations) },
    { label: "Customers", cell: (plan) => quota(plan.max_customers) },
    { label: "Custom domain", cell: (plan) => flag(plan.allow_custom_domain) },
    { label: "Remove QUE branding", cell: (plan) => flag(plan.allow_remove_branding) },
    { label: "White-label", cell: (plan) => flag(plan.allow_white_label) },
    { label: "Priority support", cell: (plan) => flag(plan.allow_priority_support) },
  ];
  return (
    <div className="mkt-table-wrap mkt-table-wrap--flush">
      <table className="mkt-table mkt-table--plans">
        <thead>
          <tr>
            <th scope="col">Feature</th>
            {plans.map((plan) => (
              <th key={plan.id} scope="col" className="mkt-table__plan">
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {plans.map((plan) => (
                <td key={plan.id}>{row.cell(plan)}</td>
              ))}
            </tr>
          ))}
          <tr className="mkt-table__cta">
            <th scope="row">
              <span className="sr-only">Get started</span>
            </th>
            {plans.map((plan) => (
              <td key={plan.id}>
                <Link to="/auth" search={{ mode: "signup" }} className="mkt-btn mkt-btn-secondary">
                  Create your workspace
                </Link>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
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
            <CanonicalPlanTable />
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

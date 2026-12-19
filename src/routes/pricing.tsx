import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import { breadcrumbScripts, jsonLdScripts, publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { buildFaqJsonLd } from "@/lib/public-seo";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPlans } from "@/lib/admin.functions";

/** Visible pricing FAQ; same list feeds FAQPage structured data. */
export const PRICING_FAQS = [
  {
    q: "Is there a free trial?",
    a: "Where a plan includes a trial, the number of trial days is shown in the table above for that plan. If the table shows no trial for a plan, that plan does not include one.",
  },
  {
    q: "Does QUE charge per booking?",
    a: "No. QUE is priced as a subscription for your business, and we do not take a commission on customers you sourced yourself. Each plan includes a monthly booking limit, shown in the table above.",
  },
  {
    q: "What happens if I need more staff or branches?",
    a: "Staff accounts, branches, locations and customers are limited by plan, as shown in the table. If you outgrow your plan, contact us and we will confirm the plan that fits before anything changes.",
  },
  {
    q: "How do cancellation and refunds work?",
    a: "Cancellation stops future billing under the terms that govern your plan. It does not automatically reverse a charge that has already been made. The refund policy explains how refund requests are reviewed.",
  },
  {
    q: "Do you offer refunds?",
    a: "Refund terms depend on the agreement that governs your plan and on the payment provider. Cancellation stops future billing; it does not automatically reverse a charge. The refund policy explains what to check.",
  },
];

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        keywords: keywordsFor("/pricing"),
        title: "Pricing — QUE appointment booking software",
        description:
          "Current QUE plans, prices and limits, published from the same plan data used to run the product. No commission on your own customers.",
      }),
    ],
    links: [
      canonicalLink("/pricing"),
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
    scripts: [
      ...jsonLdScripts([buildFaqJsonLd(PRICING_FAQS.map((f) => ({ question: f.q, answer: f.a })))]),
      ...breadcrumbScripts([
        ["Home", "/"],
        ["Pricing", "/pricing"],
      ]),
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
      <div className="mkt-unavailable">
        <h2 className="mkt-section-head">Current plans</h2>
        <p className="mkt-lede mt-6">
          Current pricing is temporarily unavailable here. Please contact us and we will confirm the
          current plans. We do not publish stale rates, so there is no second price list on this
          page to fall back on.
        </p>
        <p className="mt-6">
          <Link to="/contact" className="mkt-btn mkt-btn-primary mkt-btn--block-mobile">
            Ask us for current pricing
          </Link>
        </p>
      </div>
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
          {rows
            .filter((row) => plans.some((plan) => row.cell(plan) !== "—"))
            .map((row) => (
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
            <h1 className="mkt-display">Pricing</h1>
            <p className="mkt-lede">
              One flat subscription for the business, with no commission on bookings from customers
              you sourced yourself. The table below is generated from the current plan data, so the
              names, prices, trial periods and limits shown here are the ones that apply. Choose
              based on how many bookings, staff accounts, branches and customers you need, and
              whether you want your own domain or QUE branding removed.
            </p>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <CanonicalPlanTable />
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <h2 className="mkt-faq-head">Questions about pricing</h2>
            <div className="mkt-faq-list">
              {PRICING_FAQS.map((faq) => (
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
            <h2 className="mkt-close__statement">Create your workspace</h2>
            <p className="mkt-close__lede">
              Set up your services and staff, then publish your booking page.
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

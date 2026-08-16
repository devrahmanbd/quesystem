import { createFileRoute, Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import {
  getMarketingConfig,
  formatPlanPrice,
  type MarketingPlan,
} from "@/lib/marketing-config.public.functions";

export const Route = createFileRoute("/pricing")({
  loader: async () => ({ marketing: await getMarketingConfig() }),
  // Phase 3.4: the full governed meta block (title, description, robots,
  // canonical-derived og:url, OG, Twitter card) comes from the contract
  // helper; this route owns only its copy.
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        title: "Pricing — QUE",
        description:
          "Honest pricing for people who'd rather be with clients than at a laptop. Start with QUE and scale when the operation grows.",
      }),
    ],
  }),
  component: PricingPage,
});

function PricingPage() {
  const { marketing } = Route.useLoaderData();
  const plans = marketing.plans;
  const isEmpty = plans.length === 0;

  return (
    <main className="que-marketing-page que-marketing-page--pricing mx-auto max-w-6xl px-6 py-24 lg:px-8">
      <header className="que-marketing-page__hero-copy mx-auto max-w-2xl text-center">
        <h1 className="font-display text-5xl font-bold tracking-tight text-ink">
          A fair price for a calmer week.
        </h1>
        <p className="mt-4 text-lg text-ink-muted">
          One missed appointment usually costs more than a month of Que. Start with QUE and upgrade
          when the operation grows past what the free tier covers.
        </p>
      </header>

      {isEmpty ? (
        <div className="que-marketing-page__empty-state mx-auto mt-16 max-w-xl rounded-2xl border border-hairline bg-surface-1 p-10 text-center">
          <p className="text-ink">Plans are being finalized.</p>
          <Link
            to="/contact"
            className="mt-6 inline-block rounded-lg bg-que-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Talk to sales
          </Link>
        </div>
      ) : (
        <div
          className={`que-marketing-page__pricing-grid mt-16 grid gap-6 ${plans.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}
        >
          {plans.map((p: MarketingPlan) => {
            const price = formatPlanPrice(p);
            return (
              <div
                key={p.id}
                className={`que-marketing-page__pricing-card rounded-2xl border p-8 ${
                  p.highlight
                    ? "border-que-primary bg-surface-1 shadow-lg"
                    : "border-hairline bg-surface-1"
                }`}
              >
                <div className="text-sm font-semibold uppercase tracking-wider text-ink-subtle">
                  {p.name}
                </div>
                <div className="mt-3 font-display text-4xl font-bold text-ink">
                  {price.display}
                  {price.per && (
                    <span className="text-base font-normal text-ink-muted">{price.per}</span>
                  )}
                </div>
                {p.description && <p className="mt-2 text-sm text-ink-muted">{p.description}</p>}
                <ul className="mt-6 space-y-2 text-sm text-ink">
                  {p.features.map((f: string) => (
                    <li key={f}>· {f}</li>
                  ))}
                </ul>
                <Link
                  to="/auth"
                  className={`mt-8 block rounded-lg px-4 py-2.5 text-center text-sm font-semibold ${
                    p.highlight ? "bg-que-primary text-white" : "border border-hairline text-ink"
                  }`}
                >
                  {"Start with QUE"}
                </Link>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-12 text-center text-sm text-ink-muted">
        Need a custom plan or enterprise SLA?{" "}
        <Link to="/contact" className="underline">
          Contact us
        </Link>
        .
      </p>
    </main>
  );
}

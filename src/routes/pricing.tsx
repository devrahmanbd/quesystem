import { createFileRoute, Link } from "@tanstack/react-router";
import {
  getMarketingConfig,
  formatPlanPrice,
  type MarketingPlan,
} from "@/lib/marketing-config.public.functions";

export const Route = createFileRoute("/pricing")({
  loader: async () => ({ marketing: await getMarketingConfig() }),
  head: () => ({
    meta: [
      { title: "Pricing — Que" },
      {
        name: "description",
        content:
          "Honest pricing for people who'd rather be with clients than at a laptop. Start with QUE and scale when the operation grows.",
      },
      { property: "og:title", content: "Pricing — Que" },
      {
        property: "og:description",
        content: "Que pricing — honest, published, and tied to what you actually use.",
      },
      { property: "og:url", content: "/pricing" },
      { property: "og:image", content: "/og-preview.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "/og-preview.jpg" },
    ],
    links: [{ rel: "canonical", href: "/pricing" }],
  }),
  component: PricingPage,
});

function PricingPage() {
  const { marketing } = Route.useLoaderData();
  const plans = marketing.plans;
  const isEmpty = plans.length === 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-24 lg:px-8">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-5xl font-bold tracking-tight text-ink">
          A fair price for a calmer week.
        </h1>
        <p className="mt-4 text-lg text-ink-muted">
          One missed appointment usually costs more than a month of Que. Start with QUE and upgrade
          when the operation grows past what the free tier covers.
        </p>
      </header>

      {isEmpty ? (
        <div className="mx-auto mt-16 max-w-xl rounded-2xl border border-hairline bg-surface-1 p-10 text-center">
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
          className={`mt-16 grid gap-6 ${plans.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}
        >
          {plans.map((p: MarketingPlan) => {
            const price = formatPlanPrice(p);
            return (
              <div
                key={p.id}
                className={`rounded-2xl border p-8 ${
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

import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Que" },
      { name: "description", content: "Simple, transparent pricing for service businesses. Free to start, scale when you grow." },
      { property: "og:title", content: "Pricing — Que" },
      { property: "og:description", content: "Simple, transparent pricing for service businesses." },
      { property: "og:url", content: "/pricing" },
    ],
    links: [{ rel: "canonical", href: "/pricing" }],
  }),
  component: PricingPage,
});

const tiers = [
  { name: "Free", price: "$0", desc: "For solos getting started.", features: ["1 location", "50 bookings/mo", "Basic forms", "Community support"] },
  { name: "Pro", price: "$29", desc: "For growing teams.", features: ["Unlimited bookings", "5 staff seats", "Custom branding", "Email + SMS reminders", "Stripe payments"], featured: true },
  { name: "Premium", price: "$79", desc: "For multi-location brands.", features: ["Unlimited staff", "Multi-location", "Calendar sync", "Custom domain", "Priority support"] },
];

function PricingPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-24 lg:px-8">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-5xl font-bold tracking-tight text-ink">Pricing built for momentum</h1>
        <p className="mt-4 text-lg text-ink-muted">Start free. Upgrade when bookings start flying in.</p>
      </header>
      <div className="mt-16 grid gap-6 md:grid-cols-3">
        {tiers.map((t) => (
          <div key={t.name} className={`rounded-2xl border p-8 ${t.featured ? "border-que-primary bg-surface-1 shadow-lg" : "border-hairline bg-surface-1"}`}>
            <div className="text-sm font-semibold uppercase tracking-wider text-ink-subtle">{t.name}</div>
            <div className="mt-3 font-display text-4xl font-bold text-ink">{t.price}<span className="text-base font-normal text-ink-muted">/mo</span></div>
            <p className="mt-2 text-sm text-ink-muted">{t.desc}</p>
            <ul className="mt-6 space-y-2 text-sm text-ink">
              {t.features.map((f) => <li key={f}>· {f}</li>)}
            </ul>
            <Link to="/auth" className={`mt-8 block rounded-lg px-4 py-2.5 text-center text-sm font-semibold ${t.featured ? "bg-que-primary text-white" : "border border-hairline text-ink"}`}>Get started</Link>
          </div>
        ))}
      </div>
    </main>
  );
}

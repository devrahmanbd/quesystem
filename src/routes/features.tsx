import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Features — Que" },
      { name: "description", content: "Bookings, payments, CMS, forms, notifications and analytics — all in one calm workspace." },
      { property: "og:title", content: "Features — Que" },
      { property: "og:description", content: "Everything you need to run a service business." },
      { property: "og:url", content: "/features" },
    ],
    links: [{ rel: "canonical", href: "/features" }],
  }),
  component: FeaturesPage,
});

const features = [
  { t: "Smart bookings", d: "Real-time availability, buffer rules, multi-staff scheduling." },
  { t: "Payments", d: "Stripe checkout, coupons, refunds, wallet ledger." },
  { t: "CMS pages", d: "Drag-and-drop blocks, scheduling, version history." },
  { t: "Forms & leads", d: "Build forms, capture leads, export CSV." },
  { t: "Notifications", d: "Email, SMS and WhatsApp with custom templates." },
  { t: "Calendar sync", d: "Two-way Google Calendar per staff member." },
  { t: "White-label", d: "Custom domain, colors, fonts and CSS per tenant." },
  { t: "Analytics", d: "Funnel, abandonment, revenue and KPIs." },
];

function FeaturesPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-24 lg:px-8">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-5xl font-bold tracking-tight text-ink">Everything your business needs</h1>
        <p className="mt-4 text-lg text-ink-muted">One platform. Less software. More time for craft.</p>
      </header>
      <div className="mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.t} className="rounded-2xl border border-hairline bg-surface-1 p-6">
            <div className="font-display text-lg font-semibold text-ink">{f.t}</div>
            <p className="mt-2 text-sm text-ink-muted">{f.d}</p>
          </div>
        ))}
      </div>
    </main>
  );
}

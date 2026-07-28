import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "What Que does for you — Que" },
      {
        name: "description",
        content:
          "Fewer no-shows. Easier payments. Calmer days. Everything Que quietly does so you don't have to.",
      },
      { property: "og:title", content: "What Que does for you — Que" },
      { property: "og:description", content: "Less juggling, more of the work you love." },
      { property: "og:url", content: "/features" },
    ],
    links: [{ rel: "canonical", href: "/features" }],
  }),
  component: FeaturesPage,
});

const features = [
  {
    t: "A calendar that fills itself",
    d: "Clients book the slots you want them to. You wake up to a planned week.",
  },
  { t: "Money in the bank", d: "Take deposits or full payment upfront. No more chasing invoices." },
  {
    t: "A page you'll be proud to share",
    d: "Your services, your story, your bookings — on one beautiful link.",
  },
  { t: "Forms that capture interest", d: "Turn curious visitors into enquiries while you sleep." },
  {
    t: "Reminders that prevent no-shows",
    d: "Gentle nudges by email or text so clients arrive on time.",
  },
  {
    t: "Your calendar stays in sync",
    d: "Personal and work appointments live happily in one place.",
  },
  {
    t: "Looks like your brand, not ours",
    d: "Your colours, your name, your domain — Que stays out of the way.",
  },
  {
    t: "Know what's working",
    d: "One simple view of bookings, revenue and what keeps clients coming back.",
  },
];

function FeaturesPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-24 lg:px-8">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-5xl font-bold tracking-tight text-ink">
          More time. Less stress. Happier clients.
        </h1>
        <p className="mt-4 text-lg text-ink-muted">
          Here's what changes the day you start using Que.
        </p>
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

import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — Que" },
      {
        name: "description",
        content: "We build calm tools for service businesses that care about craft.",
      },
      { property: "og:title", content: "About — Que" },
      { property: "og:description", content: "Calm tools for service businesses." },
      { property: "og:url", content: "/about" },
    ],
    links: [{ rel: "canonical", href: "/about" }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-24 lg:px-8">
      <h1 className="font-display text-5xl font-bold tracking-tight text-ink">About Que</h1>
      <div className="mt-8 space-y-6 text-lg leading-relaxed text-ink-muted">
        <p>
          Que is a calm workspace for service businesses — salons, studios, clinics, consultants —
          who care about craft and customer experience.
        </p>
        <p>
          We started Que because booking software is bloated, ugly and slow. We wanted one tool that
          handled scheduling, payments, content and growth without making owners think about
          software at all.
        </p>
        <p>We&apos;re a small, distributed team. We ship weekly. We listen.</p>
        <p className="text-sm text-ink-subtle">Que is a product of Qubickle, Inc.</p>
      </div>
    </main>
  );
}

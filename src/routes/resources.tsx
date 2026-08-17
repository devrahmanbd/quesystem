import { Link } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";

export const Route = createFileRoute("/resources")({
  head: () => ({
    meta: publicMetaFor("/resources", {
      title: "Resources — better booking operations with QUE",
      description:
        "Practical resources for reducing scheduling friction, improving customer handoff, and preparing a booking operation for growth.",
    }),
  }),
  component: ResourcesPage,
});

const resources = [
  [
    "Operations guide",
    "Map the request, availability, confirmation, reminder, arrival, completion, and follow-up states before choosing more tools.",
  ],
  [
    "Booking workflow map",
    "A practical worksheet for finding duplicated entry, unclear ownership, hidden capacity, and manual recovery work.",
  ],
  [
    "Implementation checklist",
    "Prepare services, staff, locations, resources, policies, domains, notifications, permissions, and launch support.",
  ],
  [
    "Security review guide",
    "Use a concrete checklist for tenant boundaries, role permissions, webhooks, secrets, backups, logging, and recovery.",
  ],
  [
    "Self-hosting notes",
    "Understand the responsibilities around Supabase, Redis, observability, upgrades, backups, and incident response.",
  ],
  [
    "Product tour",
    "Follow the connected path from a public booking request to an owned operational next action.",
  ],
];

function ResourcesPage() {
  return (
    <main className="que-marketing-page min-h-screen bg-background text-ink">
      <section className="border-b border-hairline bg-surface-1">
        <div className="mx-auto max-w-6xl px-6 py-24 lg:px-10 lg:py-32">
          <p className="text-xs uppercase tracking-[0.28em] text-ink-muted">
            Resources · Field notes
          </p>
          <h1 className="mt-6 max-w-4xl font-display text-5xl font-bold tracking-tight md:text-7xl">
            Useful thinking for teams that schedule real work.
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-ink-muted">
            QUE resources are designed to help an operator see the system around a booking: the
            people, policies, capacity, communication, and recovery work that make a week resilient.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-6 py-20 lg:px-10 lg:py-28">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {resources.map(([title, body], index) => (
            <article key={title} className="rounded-3xl border border-hairline p-7">
              <span className="font-display text-xs uppercase tracking-[0.2em] text-ink-muted">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold">{title}</h2>
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="border-t border-hairline bg-ink text-background">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:px-10">
          <h2 className="font-display text-3xl font-semibold">
            Want to apply the framework to your operation?
          </h2>
          <p className="mt-4 max-w-2xl text-background/70">
            Start with the product surface, review the documentation, or ask the QUE team for a
            scoped implementation conversation.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/features"
              className="rounded-full bg-background px-6 py-3 text-sm font-medium text-ink"
            >
              Explore features
            </Link>
            <Link
              to="/contact"
              className="rounded-full border border-background/30 px-6 py-3 text-sm font-medium text-background"
            >
              Talk to the team
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

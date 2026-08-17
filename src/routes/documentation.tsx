import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/documentation")({
  head: () => ({
    meta: publicMetaFor("/documentation", {
      title: "Documentation — build, embed, and operate with QUE",
      description:
        "Task-oriented QUE documentation for booking operations, embedding, integrations, security, and self-hosted deployment.",
    }),
  }),
  component: DocumentationPage,
});

function DocumentationPage() {
  return (
    <main className="que-marketing-page min-h-screen bg-background text-ink">
      <section className="border-b border-hairline bg-ink text-background">
        <div className="mx-auto max-w-6xl px-6 py-24 lg:px-10 lg:py-32">
          <p className="text-xs uppercase tracking-[0.28em] text-background/60">Documentation</p>
          <h1 className="mt-6 max-w-4xl font-display text-5xl font-bold tracking-tight md:text-7xl">
            Build, embed, and operate with QUE.
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-background/70">
            Start with the booking lifecycle, understand the operational model, and move toward a
            production-ready implementation with explicit prerequisites and failure paths.
          </p>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-6 px-6 py-20 md:grid-cols-2 lg:grid-cols-3 lg:px-10">
        {[
          [
            "Start here",
            "Understand tenants, services, staff, resources, availability, and the booking lifecycle.",
          ],
          [
            "Embed the booker",
            "Choose the public page, embed surface, domain, branding, and customer handoff that fit your site.",
          ],
          [
            "Operate safely",
            "Review permissions, audit events, webhooks, rate limits, self-hosting, backups, and recovery responsibilities.",
          ],
          [
            "Integrate deliberately",
            "Use the public API and webhooks with bounded payloads, retries, signatures, and explicit ownership.",
          ],
          [
            "Troubleshoot",
            "Follow observable failure paths for calendar sync, notifications, payments, imports, and degraded dependencies.",
          ],
          [
            "Need a guided path?",
            "Talk with the QUE team about implementation scope, security review, and production readiness.",
          ],
        ].map(([title, body]) => (
          <article key={title} className="rounded-3xl border border-hairline bg-surface-1 p-7">
            <h2 className="font-display text-2xl font-semibold">{title}</h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">{body}</p>
          </article>
        ))}
      </section>
      <div className="mx-auto max-w-6xl px-6 pb-24 lg:px-10">
        <Link
          to="/contact"
          className="rounded-full bg-ink px-6 py-3 text-sm font-medium text-background"
        >
          Request implementation guidance
        </Link>
      </div>
    </main>
  );
}

import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — Que" },
      {
        name: "description",
        content: "Get in touch with the Que team. We reply within one business day.",
      },
      { property: "og:title", content: "Contact — Que" },
      { property: "og:description", content: "Get in touch with the Que team." },
      { property: "og:url", content: "/contact" },
    ],
    links: [{ rel: "canonical", href: "/contact" }],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-24 lg:px-8">
      <h1 className="font-display text-5xl font-bold tracking-tight text-ink">Contact us</h1>
      <p className="mt-4 text-lg text-ink-muted">We reply within one business day.</p>
      <div className="mt-10 space-y-4 rounded-2xl border border-hairline bg-surface-1 p-8">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-ink-subtle">Sales</div>
          <a href="mailto:sales@que.app" className="text-lg text-ink hover:text-que-primary">
            sales@que.app
          </a>
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-ink-subtle">Support</div>
          <a href="mailto:support@que.app" className="text-lg text-ink hover:text-que-primary">
            support@que.app
          </a>
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-ink-subtle">
            Security
          </div>
          <a href="mailto:security@que.app" className="text-lg text-ink hover:text-que-primary">
            security@que.app
          </a>
        </div>
      </div>
      <p className="mt-8 text-sm text-ink-subtle">Que is a product of Qubickle, Inc.</p>
    </main>
  );
}

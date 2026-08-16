import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/contact")({
  // Phase 3.4: governed meta block from the public-seo contract;
  head: () => ({
    meta: publicMetaFor("/contact", {
      title: "Contact — QUE",
      description: "Get in touch with the Que team. We reply within one business day.",
    }),
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <main className="que-marketing-page que-marketing-page--contact mx-auto max-w-2xl px-6 py-24 lg:px-8">
      <header className="que-marketing-page__hero-copy">
        <p className="que-marketing-page__eyebrow">Talk to QUE</p>
        <h1 className="font-display text-5xl font-bold tracking-tight text-ink">Contact us</h1>
      </header>
      <p className="mt-4 text-lg text-ink-muted">We reply within one business day.</p>
      <div className="que-marketing-page__contact-card mt-10 space-y-4 rounded-2xl border border-hairline bg-surface-1 p-8">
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

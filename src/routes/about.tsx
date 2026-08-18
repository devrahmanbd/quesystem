import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export const Route = createFileRoute("/about")({
  // Phase 3.4: governed meta block from the public-seo contract;
  head: () => ({
    meta: publicMetaFor("/about", {
        keywords: keywordsFor("/about"),
      title: "About — QUE by QUBICKLE",
      description: "We build calm tools for service businesses that care about craft.",
    }),
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <main className="que-marketing-page que-marketing-page--about">
      <PublicSiteNav />
      <div className="mx-auto max-w-3xl px-6 py-24 lg:px-8">
        <header className="que-marketing-page__hero-copy">
          <p className="que-marketing-page__eyebrow">About QUE</p>
          <h1 className="font-display text-5xl font-bold tracking-tight text-ink">About Que</h1>
        </header>
        <div className="que-marketing-page__prose mt-8 space-y-6 text-lg leading-relaxed text-ink-muted">
          <p>
            Que is a calm workspace for service businesses — salons, studios, clinics, consultants —
            who care about craft and customer experience.
          </p>
          <p>
            We started Que because booking software is bloated, ugly and slow. We wanted one tool
            that handled scheduling, payments, content and growth without making owners think about
            software at all.
          </p>
          <p>We&apos;re a small, distributed team. We ship weekly. We listen.</p>
          <p className="text-sm text-ink-subtle">Que is a product of Qubickle, Inc.</p>
        </div>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

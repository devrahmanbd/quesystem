import { Link } from "@tanstack/react-router";
import type { MarketingPage } from "@/lib/marketing-content";

export function MarketingPageView({ page }: { page: MarketingPage }) {
  return (
    <main className="bg-background">
      <section className="border-b border-hairline">
        <div className="mx-auto max-w-5xl px-6 pt-24 pb-20 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-ink-muted">{page.eyebrow}</p>
          <h1 className="mt-6 font-display text-5xl font-bold tracking-tight text-ink md:text-6xl">{page.title}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-muted">{page.lede}</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link to="/auth" search={{ mode: "signup" }} className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
              Start free
            </Link>
            <Link to="/contact" className="rounded-lg border border-hairline px-6 py-3 text-sm font-medium text-ink hover:bg-surface-1">
              Talk to sales
            </Link>
          </div>
          {page.metrics ? (
            <dl className="mt-16 grid grid-cols-1 gap-8 border-t border-hairline pt-10 sm:grid-cols-3">
              {page.metrics.map((m) => (
                <div key={m.label}>
                  <dt className="text-sm text-ink-muted">{m.label}</dt>
                  <dd className="mt-2 font-display text-4xl font-bold text-ink">{m.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </section>

      <section className="border-b border-hairline">
        <div className="mx-auto max-w-5xl px-6 py-20 lg:px-8">
          <div className="grid gap-12 md:grid-cols-3">
            {page.sections.map((s) => (
              <div key={s.heading}>
                <h2 className="font-display text-xl font-semibold text-ink">{s.heading}</h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-hairline">
        <div className="mx-auto max-w-5xl px-6 py-20 lg:px-8">
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">What you get</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {page.features.map((f) => (
              <div key={f.t} className="rounded-2xl border border-hairline bg-surface-1 p-6">
                <div className="font-display text-lg font-semibold text-ink">{f.t}</div>
                <p className="mt-2 text-sm text-ink-muted">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-5xl px-6 py-24 lg:px-8">
          <div className="rounded-3xl border border-hairline bg-surface-1 p-10 md:p-14">
            <h2 className="font-display text-3xl font-bold tracking-tight text-ink md:text-4xl">
              {page.cta?.title ?? "Try it on your own calendar"}
            </h2>
            <p className="mt-4 max-w-xl text-ink-muted">
              {page.cta?.body ?? "Free to start. No credit card. Set up in under fifteen minutes."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={page.cta?.href ?? "/auth"} search={page.cta?.href ? undefined : { mode: "signup" }} className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
                {page.cta?.label ?? "Start free"}
              </Link>
              <Link to="/pricing" className="rounded-lg border border-hairline px-6 py-3 text-sm font-medium text-ink hover:bg-background">
                See pricing
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

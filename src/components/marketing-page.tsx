import { Link } from "@tanstack/react-router";
import type { MarketingPage } from "@/lib/marketing-content";

export function MarketingPageView({ page }: { page: MarketingPage }) {
  const features = page.features ?? [];
  const sections = page.sections ?? [];
  const metrics = page.metrics ?? [];

  return (
    <main className="bg-background">
      {/* HERO — asymmetric editorial */}
      <section className="border-b border-hairline">
        <div className="mx-auto max-w-7xl px-6 pt-20 pb-16 lg:px-10 lg:pt-28 lg:pb-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-8">
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                {page.eyebrow}
              </p>
              <h1 className="mt-6 font-display text-5xl font-bold leading-[1.02] tracking-tight text-ink md:text-7xl lg:text-[5.5rem]">
                {page.title}
              </h1>
              <p className="mt-8 max-w-2xl text-lg leading-relaxed text-ink-muted md:text-xl">
                {page.lede}
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="rounded-full bg-ink px-7 py-3.5 text-sm font-medium text-background transition hover:opacity-90"
                >
                  Start free
                </Link>
                <Link
                  to="/contact"
                  className="rounded-full border border-hairline-strong px-7 py-3.5 text-sm font-medium text-ink transition hover:bg-surface-1"
                >
                  Talk to sales →
                </Link>
              </div>
            </div>
            <aside className="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-10">
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                In this page
              </p>
              <ul className="mt-5 space-y-3 text-sm text-ink">
                {sections.slice(0, 6).map((s, i) => (
                  <li key={s.heading} className="flex gap-3">
                    <span className="font-display text-xs text-ink-muted tabular-nums">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span>{s.heading}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          {metrics.length > 0 ? (
            <dl className="mt-20 grid grid-cols-2 gap-px border-t border-hairline bg-hairline sm:grid-cols-4">
              {metrics.map((m) => (
                <div key={m.label} className="bg-background px-6 py-8">
                  <dd className="font-display text-4xl font-bold text-ink md:text-5xl">
                    {m.value}
                  </dd>
                  <dt className="mt-2 text-xs uppercase tracking-[0.18em] text-ink-muted">
                    {m.label}
                  </dt>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </section>

      {/* SECTIONS — editorial column rule */}
      {sections.length > 0 ? (
        <section className="border-b border-hairline bg-surface-1">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
            <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-3">
              {sections.map((s, i) => (
                <article
                  key={s.heading}
                  className="border-t border-ink pt-6"
                >
                  <span className="font-display text-xs uppercase tracking-[0.2em] text-ink-muted tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-semibold leading-snug text-ink">
                    {s.heading}
                  </h2>
                  <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">
                    {s.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* FEATURES — true bento with varied tile sizes */}
      {features.length > 0 ? (
        <section className="border-b border-hairline">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                  Capabilities
                </p>
                <h2 className="mt-4 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
                  What you get
                </h2>
              </div>
              <Link
                to="/pricing"
                className="text-sm font-medium text-ink underline decoration-hairline-strong underline-offset-4 hover:decoration-ink"
              >
                Compare plans →
              </Link>
            </div>

            <div className="mt-12 grid auto-rows-[minmax(180px,auto)] grid-cols-1 gap-4 md:grid-cols-6">
              {features.map((f, i) => {
                // Bento sizing pattern repeats every 5 tiles
                const span = bentoSpan(i, features.length);
                const isHero = i === 0;
                return (
                  <div
                    key={f.t}
                    className={[
                      "group relative overflow-hidden rounded-3xl border border-hairline p-7 transition hover:border-ink-muted",
                      isHero
                        ? "bg-ink text-background"
                        : i % 4 === 2
                          ? "bg-surface-1"
                          : "bg-background",
                      span,
                    ].join(" ")}
                  >
                    <div className="flex h-full flex-col justify-between gap-6">
                      <span
                        className={[
                          "font-display text-xs uppercase tracking-[0.2em] tabular-nums",
                          isHero ? "text-background/60" : "text-ink-muted",
                        ].join(" ")}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3
                          className={[
                            "font-display font-semibold leading-snug",
                            isHero ? "text-3xl md:text-4xl" : "text-xl",
                          ].join(" ")}
                        >
                          {f.t}
                        </h3>
                        <p
                          className={[
                            "mt-3 text-sm leading-relaxed",
                            isHero ? "text-background/75 md:text-base" : "text-ink-muted",
                          ].join(" ")}
                        >
                          {f.d}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* CTA — paper card */}
      <section className="bg-surface-1">
        <div className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
          <div className="grid gap-10 rounded-3xl border border-ink bg-background p-10 md:grid-cols-[1.4fr_1fr] md:p-16">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                Get started
              </p>
              <h2 className="mt-4 font-display text-4xl font-bold leading-[1.05] tracking-tight text-ink md:text-5xl">
                {page.cta?.title ?? "Try it on your own calendar"}
              </h2>
              <p className="mt-5 max-w-lg text-ink-muted">
                {page.cta?.body ??
                  "Free to start. No credit card. Set up in under fifteen minutes."}
              </p>
            </div>
            <div className="flex flex-col justify-end gap-3">
              <Link
                to={page.cta?.href ?? "/auth"}
                search={page.cta?.href ? undefined : { mode: "signup" }}
                className="rounded-full bg-ink px-7 py-4 text-center text-sm font-medium text-background transition hover:opacity-90"
              >
                {page.cta?.label ?? "Start free"}
              </Link>
              <Link
                to="/pricing"
                className="rounded-full border border-hairline-strong px-7 py-4 text-center text-sm font-medium text-ink transition hover:bg-surface-1"
              >
                See pricing
              </Link>
              <Link
                to="/contact"
                className="rounded-full px-7 py-3 text-center text-sm font-medium text-ink-muted hover:text-ink"
              >
                Talk to a human →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

// Bento spans across a 6-col grid. Pattern: hero (4×2), tall (2×2), wide (4×1), 2×1, 2×1, ...
function bentoSpan(i: number, total: number): string {
  const p = i % 6;
  if (i === 0) return "md:col-span-4 md:row-span-2";
  if (p === 1) return "md:col-span-2 md:row-span-2";
  if (p === 2) return "md:col-span-4";
  if (p === 3) return "md:col-span-2";
  if (p === 4) return "md:col-span-3";
  if (p === 5) return "md:col-span-3";
  // Last tile fills remaining width on imperfect rows
  if (i === total - 1) return "md:col-span-6";
  return "md:col-span-2";
}

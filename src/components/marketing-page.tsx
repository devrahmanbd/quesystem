import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { MarketingPage } from "@/lib/marketing-content";
import { SiteFooter, SiteHeader, SitePaletteScope } from "@/components/global-site-shell";

export function MarketingPageView({ page }: { page: MarketingPage }) {
  const features = page.features ?? [];
  const sections = page.sections ?? [];
  const metrics = page.metrics ?? [];
  const deepDive = page.deepDive ?? [];
  const useCases = page.useCases ?? [];
  const quote = page.quote;
  const faqs = page.faqs ?? [];
  const stats = page.stats ?? [];
  const compare = page.compare ?? [];

  return (
    <SitePaletteScope>
      <SiteHeader />
      <main
        id="que-main-content"
        tabIndex={-1}
        className="que-marketing-page bg-background"
        data-page-kind="longform"
      >
        {/* HERO */}
        <section className="que-marketing-page__section que-marketing-page__hero border-b border-hairline">
          <div className="que-marketing-page__container mx-auto max-w-7xl px-6 pt-20 pb-16 lg:px-10 lg:pt-28 lg:pb-24">
            <nav aria-label="Breadcrumb" className="mx-auto mb-10 hidden max-w-7xl lg:block">
              <ol className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <li>
                  <Link className="underline-offset-4 hover:underline" to="/">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                {page.kind === "solution" ? (
                  <>
                    <li>
                      <Link className="underline-offset-4 hover:underline" to="/solutions">
                        Solutions
                      </Link>
                    </li>
                    <li aria-hidden="true">/</li>
                  </>
                ) : null}
                {page.kind === "platform" ? (
                  <>
                    <li>
                      <Link className="underline-offset-4 hover:underline" to="/features">
                        Features
                      </Link>
                    </li>
                    <li aria-hidden="true">/</li>
                  </>
                ) : null}
                <li aria-current="page" className="font-medium text-ink">
                  {page.title}
                </li>
              </ol>
            </nav>
            <div className="que-marketing-page__hero-grid grid gap-12 lg:grid-cols-12 lg:gap-16">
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
                <div className="mt-10 flex flex-wrap gap-4">
                  <Link
                    to="/auth"
                    search={{ mode: "signup" }}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#0E56C0] px-7 py-3 text-sm font-bold text-white shadow-[0_2px_8px_rgba(24,119,242,0.25)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-[#0C63E4] hover:shadow-[0_8px_20px_rgba(24,119,242,0.35)] active:scale-[0.98]"
                  >
                    {"Start with QUE"}
                  </Link>
                  <Link
                    to="/contact"
                    className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-hairline-strong bg-background px-7 py-3 text-sm font-semibold text-ink shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#1877F2] hover:bg-[#EFF6FF] hover:text-[#1877F2] active:scale-[0.98]"
                  >
                    Talk to sales
                  </Link>
                </div>
              </div>
              <aside className="que-marketing-page__toc lg:col-span-4 lg:border-l lg:border-hairline lg:pl-10">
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

            {page.heroVisual ? (
              <figure className="mt-16 border border-hairline bg-surface-1">
                <img
                  src={page.heroVisual.src}
                  alt={page.heroVisual.alt}
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover"
                />
                <figcaption className="border-t border-hairline px-6 py-3 text-[11px] uppercase tracking-[0.22em] text-ink-muted">
                  Illustrative — a rendered vision of the{" "}
                  {page.kind === "solution" ? "vertical" : "platform"} working surface, not a
                  customer screenshot.
                </figcaption>
              </figure>
            ) : null}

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

        {/* PROBLEM — what the day looked like before QUE */}
        {page.problem ? (
          <section className="que-marketing-page__section que-marketing-page__problem border-b border-hairline">
            <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
              <div className="grid gap-12 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                    The problem
                  </p>
                  <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink md:text-4xl">
                    Before QUE, the day ran on memory.
                  </h2>
                </div>
                <div className="lg:col-span-8">
                  <p className="text-lg leading-relaxed text-ink-muted md:text-xl">
                    {page.problem}
                  </p>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* OVERVIEW SECTIONS */}
        {sections.length > 0 ? (
          <section className="que-marketing-page__section que-marketing-page__wash border-b border-hairline bg-surface-1">
            <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
              <div className="grid gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
                {sections.map((s, i) => (
                  <article
                    key={s.heading}
                    className="group relative rounded-2xl border border-hairline bg-background p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-1 hover:border-[#93C5FD] hover:shadow-[0_12px_24px_rgba(24,119,242,0.08)]"
                  >
                    <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-[#1877F2] tabular-nums">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h2 className="mt-3 font-display text-2xl font-semibold leading-snug text-ink">
                      {s.heading}
                    </h2>
                    <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">{s.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* DEEP DIVE — long-form editorial */}
        {deepDive.length > 0 ? (
          <section className="border-b border-hairline">
            <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
              <div className="grid gap-16 lg:grid-cols-12">
                <aside className="lg:col-span-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                    Deep dive
                  </p>
                  <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink">
                    How it actually works
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                    A guided tour through the parts that matter — written for owners, operators and
                    the people who will live in this product every day.
                  </p>
                </aside>
                <div className="space-y-14 lg:col-span-9">
                  {deepDive.map((d, i) => (
                    <article
                      key={d.heading}
                      className="grid gap-6 md:grid-cols-[auto_1fr] md:gap-10"
                    >
                      <div className="font-display text-5xl font-bold tracking-tight text-ink-muted tabular-nums">
                        {String(i + 1).padStart(2, "0")}
                      </div>
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-ink md:text-3xl">
                          {d.heading}
                        </h3>
                        {d.paragraphs.map((p, j) => (
                          <p
                            key={j}
                            className="mt-4 text-[15px] leading-relaxed text-ink-muted md:text-base"
                          >
                            {p}
                          </p>
                        ))}
                        {d.bullets && d.bullets.length > 0 ? (
                          <ul className="mt-5 space-y-2 text-[15px] text-ink-muted">
                            {d.bullets.map((b) => (
                              <li key={b} className="flex gap-3">
                                <span className="mt-2 inline-block h-1 w-3 shrink-0 bg-[#0E56C0]" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* PERSONALITY ACCENT — the human side of the workflow */}
        {page.humanMoment ? (
          <section className="que-marketing-page__section que-marketing-page__accent border-b border-hairline bg-ink text-background">
            <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-24">
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-background/60">
                The part that changes your day
              </p>
              <p className="mt-6 max-w-3xl font-display text-2xl font-medium leading-snug tracking-tight md:text-3xl">
                {page.humanMoment}
              </p>
            </div>
          </section>
        ) : null}

        {/* STATS STRIP */}
        {stats.length > 0 ? (
          <section className="que-marketing-page__section que-marketing-page__dark border-b border-hairline bg-ink text-background">
            <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px bg-background/10 px-0 md:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="bg-ink px-8 py-12">
                  <p className="font-display text-5xl font-bold tracking-tight md:text-6xl">
                    {s.value}
                  </p>
                  <p className="mt-3 text-sm uppercase tracking-[0.2em] text-background/60">
                    {s.label}
                  </p>
                  {s.note ? <p className="mt-2 text-xs text-background/50">{s.note}</p> : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* USE CASES */}
        {useCases.length > 0 ? (
          <section className="que-marketing-page__section que-marketing-page__wash border-b border-hairline bg-surface-1">
            <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
              <div className="max-w-2xl">
                <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                  Use cases
                </p>
                <h2 className="mt-4 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
                  Real teams, real outcomes
                </h2>
              </div>
              <div className="mt-12 grid gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
                {useCases.map((u) => {
                  const badgeClass = "bg-[#EFF6FF] text-[#1877F2] border-[#BFDBFE]";
                  return (
                    <article
                      key={u.title}
                      className="group relative rounded-3xl border border-hairline bg-background p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-1 hover:border-[#93C5FD] hover:shadow-[0_14px_28px_rgba(24,119,242,0.08)]"
                    >
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ${badgeClass}`}
                      >
                        {u.tag}
                      </span>
                      <h3 className="mt-3 font-display text-xl font-semibold text-ink">
                        {u.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-ink-muted">{u.body}</p>
                      {u.outcome ? (
                        <p className="mt-5 border-t border-hairline pt-4 text-sm text-ink">
                          <span className="font-display font-semibold text-[#1877F2]">
                            Outcome ·{" "}
                          </span>
                          <span className="text-ink-muted">{u.outcome}</span>
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* QUOTE */}
        {quote ? (
          <section className="que-marketing-page__section que-marketing-page__quote-section border-b border-hairline">
            <div className="que-marketing-page__quote mx-auto max-w-5xl px-6 py-24 lg:px-10 lg:py-32">
              <p className="font-display text-3xl font-medium leading-snug tracking-tight text-ink md:text-5xl md:leading-[1.1]">
                "{quote.text}"
              </p>
              <p className="mt-8 text-sm text-ink-muted">{quote.attribution}</p>
            </div>
          </section>
        ) : null}

        {/* FEATURES BENTO */}
        {features.length > 0 ? (
          <section className="que-marketing-page__section que-marketing-page__features border-b border-hairline">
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
                  className="text-sm font-semibold text-[#1877F2] underline decoration-[#BFDBFE] underline-offset-4 hover:decoration-[#1877F2]"
                >
                  Compare plans →
                </Link>
              </div>
              <div className="mt-12 grid auto-rows-[minmax(180px,auto)] grid-cols-1 gap-4 md:grid-cols-6">
                {features.map((f, i) => {
                  const span = bentoSpan(i, features.length);
                  const isHero = i === 0;
                  return (
                    <div
                      key={f.t}
                      className={[
                        "group relative overflow-hidden rounded-3xl border border-hairline p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_28px_rgba(24,119,242,0.1)]",
                        isHero
                          ? "bg-[#0F172A] text-white hover:border-[#1877F2]"
                          : i % 4 === 2
                            ? "bg-[#EFF6FF]/60 hover:border-[#93C5FD]"
                            : i % 4 === 1
                              ? "bg-[#FAFBFD] hover:border-[#93C5FD]"
                              : "bg-background hover:border-[#93C5FD]",
                        span,
                      ].join(" ")}
                    >
                      <div className="flex h-full flex-col justify-between gap-6">
                        <span
                          className={[
                            "font-display text-xs font-bold uppercase tracking-[0.2em] tabular-nums",
                            isHero ? "text-[#1877F2]" : "text-[#1877F2]",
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
                              isHero ? "text-white/80 md:text-base" : "text-ink-muted",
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

        {/* COMPARE TABLE */}
        {compare.length > 0 ? (
          <section className="que-marketing-page__section que-marketing-page__wash border-b border-hairline bg-surface-1">
            <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
              <div className="max-w-2xl">
                <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
                  How we compare
                </p>
                <h2 className="mt-4 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
                  Built different
                </h2>
              </div>
              <div className="que-marketing-page__compare mt-12 overflow-x-auto rounded-3xl border border-hairline bg-background">
                <table className="min-w-[42rem] w-full text-left text-sm">
                  <thead className="bg-surface-1 text-xs uppercase tracking-[0.18em] text-ink-muted">
                    <tr>
                      <th className="px-6 py-4">What you need</th>
                      <th className="px-6 py-4">Legacy tools</th>
                      <th className="px-6 py-4 text-ink">QUE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {compare.map((row) => (
                      <tr key={row.need} className="transition-colors hover:bg-[#FAFBFD]">
                        <td className="px-6 py-5 font-medium text-ink">{row.need}</td>
                        <td className="px-6 py-5 text-ink-muted">{row.legacy}</td>
                        <td className="px-6 py-5 font-semibold text-[#047857] bg-[#ECFDF5]/30">
                          {row.que}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ) : null}

        {/* FAQ */}
        {faqs.length > 0 ? <FaqBlock faqs={faqs} /> : null}

        {/* CTA */}
        <section className="que-marketing-page__section que-marketing-page__cta bg-surface-1">
          <div className="que-marketing-page__container mx-auto max-w-7xl px-6 py-24 lg:px-10">
            <div className="que-marketing-page__cta-card grid gap-10 rounded-3xl border border-hairline bg-background p-10 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_10px_30px_rgba(15,23,42,0.06)] md:grid-cols-[1.4fr_1fr] md:p-16">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-[#1877F2]">
                  {"Start with QUE"}
                </p>
                <h2 className="mt-4 font-display text-4xl font-bold leading-[1.05] tracking-tight text-ink md:text-5xl">
                  {page.cta?.title ?? "Put the next decision where your team can see it"}
                </h2>
                <p className="mt-5 max-w-lg text-ink-muted">
                  {page.cta?.body ??
                    "Configuration that adapts to the booking flow your team already runs."}
                </p>
              </div>
              <div className="flex flex-col justify-end gap-4">
                <Link
                  to={page.cta?.href ?? "/auth"}
                  search={page.cta?.href ? undefined : { mode: "signup" }}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#0E56C0] px-7 py-3.5 text-center text-sm font-bold text-white shadow-[0_2px_8px_rgba(24,119,242,0.25)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-[#0C63E4] hover:shadow-[0_8px_20px_rgba(24,119,242,0.35)] active:scale-[0.98]"
                >
                  {page.cta?.label ?? "Start with QUE"}
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-hairline-strong bg-background px-7 py-3.5 text-center text-sm font-semibold text-ink shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#1877F2] hover:bg-[#EFF6FF] hover:text-[#1877F2] active:scale-[0.98]"
                >
                  See pricing
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full px-7 py-2.5 text-center text-sm font-semibold text-ink-muted transition hover:text-[#1877F2] active:scale-[0.98]"
                >
                  Talk to sales
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </SitePaletteScope>
  );
}

function FaqBlock({ faqs }: { faqs: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="que-marketing-page__section que-marketing-page__faq border-b border-hairline">
      <div className="que-marketing-page__container mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
        <div className="grid gap-16 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-ink-muted">
              FAQ
            </p>
            <h2 className="mt-4 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
              Questions, answered
            </h2>
            <p className="mt-5 text-ink-muted">
              Can't find what you need?{" "}
              <Link
                to="/contact"
                className="underline decoration-hairline-strong underline-offset-4 hover:decoration-ink"
              >
                Talk to a human
              </Link>
              .
            </p>
          </div>
          <ul className="que-marketing-page__faq-list divide-y divide-hairline border-t border-b border-hairline lg:col-span-8">
            {faqs.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.q}>
                  <button
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-6 py-6 text-left"
                  >
                    <span className="font-display text-lg font-medium text-ink md:text-xl">
                      {f.q}
                    </span>
                    <span aria-hidden className="mt-1 font-display text-xl text-ink-muted">
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen ? (
                    <p className="pb-6 pr-10 text-[15px] leading-relaxed text-ink-muted">{f.a}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

function bentoSpan(i: number, total: number): string {
  const p = i % 6;
  if (i === 0) return "md:col-span-4 md:row-span-2";
  if (p === 1) return "md:col-span-2 md:row-span-2";
  if (p === 2) return "md:col-span-4";
  if (p === 3) return "md:col-span-2";
  if (p === 4) return "md:col-span-3";
  if (p === 5) return "md:col-span-3";
  if (i === total - 1) return "md:col-span-6";
  return "md:col-span-2";
}

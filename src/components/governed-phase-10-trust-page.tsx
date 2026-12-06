import { Link } from "@tanstack/react-router";
import { renderMarkdown } from "@/lib/markdown";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { TRUST_EVIDENCE_IMAGES } from "@/lib/page-evidence-images";

interface GovernedPhase10TrustPageProps {
  eyebrow: string;
  title: string;
  description: string;
  markdown: string;
  owner: string;
  effectiveDate: string;
  reviewed: string;
  reviewState: string;
  route: "/contact" | "/legal/privacy" | "/legal/terms" | "/refund-policy" | "/security";
  primaryHref: "/contact" | "/pricing" | "/security";
  primaryLabel: string;
}

function meaningfulWords(markdown: string): number {
  return markdown
    .replace(/[`*_#>(){}]/g, " ")
    .split(/\s+/)
    .filter((word) => /[A-Za-z0-9]/.test(word)).length;
}

export function GovernedPhase10TrustPage({
  eyebrow,
  title,
  description,
  markdown,
  owner,
  effectiveDate,
  reviewed,
  reviewState,
  route,
  primaryHref,
  primaryLabel,
}: GovernedPhase10TrustPageProps) {
  const words = meaningfulWords(markdown);
  const evidenceImage = TRUST_EVIDENCE_IMAGES[route] ?? TRUST_EVIDENCE_IMAGES["/contact"];
  const articleHtml = renderMarkdown(markdown)
    .replace(/<h1(\b[^>]*)>/g, "<h2$1>")
    .replace(/<\/h1>/g, "</h2>");

  return (
    <main
      id="que-main-content"
      tabIndex={-1}
      className="que-marketing-page phase-10-trust-page min-h-screen bg-background text-ink"
    >
      <PublicSiteNav />
      <section className="border-b border-hairline bg-surface-1">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 lg:grid-cols-[minmax(0,1fr)_22rem] lg:py-32">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-ink-muted">{eyebrow}</p>
            <h1 className="mt-6 max-w-4xl font-display text-5xl font-bold tracking-tight md:text-7xl">
              {title}
            </h1>
            <p className="mt-8 max-w-3xl text-lg leading-relaxed text-ink-muted">{description}</p>
          </div>
          <aside className="phase-10-trust-page__status self-end rounded-2xl border border-hairline bg-background/60 p-6">
            <p className="text-xs uppercase tracking-[0.2em] text-ink-muted">Document status</p>
            <p className="mt-4 text-sm font-semibold text-ink">{reviewState}</p>
            <dl className="mt-6 space-y-4 text-sm text-ink-muted">
              <div>
                <dt className="text-xs uppercase tracking-[0.16em]">Effective date</dt>
                <dd className="mt-1 text-ink">{effectiveDate}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.16em]">Last reviewed</dt>
                <dd className="mt-1 text-ink">{reviewed}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.16em]">Owner</dt>
                <dd className="mt-1 text-ink">{owner}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.16em]">Route</dt>
                <dd className="mt-1 font-mono text-xs text-ink">{route}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-8">
        <div className="phase-10-trust-page__notice rounded-xl border border-hairline-strong bg-surface-1 px-5 py-4 text-sm leading-relaxed text-ink-muted">
          <strong className="text-ink">Read the boundary first.</strong> This public surface
          explains QUE’s operating approach. The applicable signed or presented agreement,
          deployment configuration, and qualified legal review control where they differ.
        </div>
      </section>

      <article className="phase-10-trust-page__article mx-auto max-w-4xl px-6 pb-24 lg:pb-32">
        <figure className="governed-marketing-content-page__hero">
          <img src={evidenceImage.src} alt={evidenceImage.alt} loading="lazy" />
          <figcaption>
            <span aria-hidden="true" />
            {evidenceImage.label}
          </figcaption>
        </figure>
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5 text-sm text-ink-muted">
          <span>{words.toLocaleString()} meaningful words</span>
          <span>Canonical path: {route}</span>
        </div>
        <div
          className="prose prose-neutral max-w-none dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: articleHtml }}
        />
      </article>

      <section className="border-t border-hairline bg-surface-1">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-ink-muted">
              Need a monitored answer?
            </p>
            <h2 className="mt-3 font-display text-2xl font-semibold">
              Bring the exact question and context.
            </h2>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link
              to={primaryHref}
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#0E56C0] px-6 py-3 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(24,119,242,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0C63E4] hover:shadow-[0_8px_20px_rgba(24,119,242,0.35)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1877F2]"
            >
              {primaryLabel}
            </Link>
            <Link
              to="/contact"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-hairline-strong bg-background px-6 py-3 text-sm font-semibold text-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1877F2] hover:bg-[#EFF6FF] hover:text-[#1877F2] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1877F2]"
            >
              Contact the responsible team
            </Link>
          </div>
        </div>
      </section>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

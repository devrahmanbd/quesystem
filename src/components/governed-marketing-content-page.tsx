import { Link } from "@tanstack/react-router";
import React, { useMemo } from "react";
import { extractHeadings, renderMarkdown } from "@/lib/markdown";
import { validatePhase5Page, type Phase5PageKey } from "@/lib/phase-5-content-contract";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";
import { PAGE_EVIDENCE_IMAGES, evidenceForPage } from "@/lib/page-evidence-images";

type GovernedMarketingContentPageProps = {
  page: Phase5PageKey;
  markdown: string;
  eyebrow: string;
  title: string;
  description: string;
  guideTitle: string;
  primaryLink: "/auth" | "/contact";
  primaryLabel: string;
  secondaryLink: "/features" | "/why-que" | "/docs" | "/pricing";
  secondaryLabel: string;
};

export function GovernedMarketingContentPage({
  page,
  markdown,
  title,
  description,
  guideTitle,
  primaryLink,
  primaryLabel,
  secondaryLink,
  secondaryLabel,
}: GovernedMarketingContentPageProps) {
  useMemo(() => validatePhase5Page(page, markdown), [page, markdown]);
  const html = useMemo(() => renderMarkdown(markdown), [markdown]);
  const headings = useMemo(
    () => extractHeadings(markdown).filter((heading) => heading.depth === 2),
    [markdown],
  );
  const evidence = evidenceForPage(page) ?? PAGE_EVIDENCE_IMAGES[page];

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const hero = document.querySelector<HTMLImageElement>(
      ".governed-marketing-content-page__hero img",
    );
    if (!hero) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const timeline = createRevealTimeline(hero, {
      delayMs: 80,
      staggerMs: 0,
      direction: "none",
      distancePx: 20,
      opacity: [0, 1],
      durationMs: 900,
    });
    return () => {
      timeline.kill();
    };
  }, [evidence.src]);

  return (
    <section
      className="home-content-page governed-marketing-content-page"
      aria-labelledby={`${page}-content-title`}
    >
      <PublicSiteNav />
      <div className="home-content-page__shell">
        <aside className="home-content-page__toc" aria-label={`${title} page guide`}>
          <p className="home-content-page__toc-title">{guideTitle}</p>
          <nav>
            <ol>
              {headings
                .filter((heading) => heading.text !== "SEO and page contract")
                .map((heading) => (
                  <li key={heading.id}>
                    <a href={`#${heading.id}`}>{heading.text.replace(/\s+—.*$/, "")}</a>
                  </li>
                ))}
            </ol>
          </nav>
          <div className="home-content-page__toc-actions">
            <Link to="/features">Explore Features</Link>
            <Link to="/docs">Read Documentation</Link>
            <Link to="/contact">Talk through your workflow</Link>
          </div>
        </aside>
        <article className="home-content-page__article">
          <header className="home-content-page__header">
            <h2 id={`${page}-content-title`}>{title}</h2>
            <p>{description}</p>
          </header>
          <figure className="governed-marketing-content-page__hero">
            <img src={evidence.src} alt={evidence.alt} />
            <figcaption>
              <span aria-hidden="true" /> Illustrative image. It is not a measured customer outcome.
            </figcaption>
          </figure>
          <div className="home-content-page__prose" dangerouslySetInnerHTML={{ __html: html }} />
          <footer className="home-content-page__footer">
            <div>
              <h3>Move from evaluation to a useful next step.</h3>
            </div>
            <div className="home-content-page__footer-actions">
              <Link className="home-content-page__primary" to={primaryLink}>
                {primaryLabel} <span aria-hidden="true">↗</span>
              </Link>
              <Link className="home-content-page__secondary" to={secondaryLink}>
                {secondaryLabel}
              </Link>
            </div>
          </footer>
        </article>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}

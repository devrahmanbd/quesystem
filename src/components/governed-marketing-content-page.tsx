import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { extractHeadings, renderMarkdown } from "@/lib/markdown";
import { validatePhase5Page, type Phase5PageKey } from "@/lib/phase-5-content-contract";
import { PublicSiteNav } from "@/components/public-site-nav";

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
  eyebrow,
  title,
  description,
  guideTitle,
  primaryLink,
  primaryLabel,
  secondaryLink,
  secondaryLabel,
}: GovernedMarketingContentPageProps) {
  const qa = useMemo(() => validatePhase5Page(page, markdown), [page, markdown]);
  const html = useMemo(() => renderMarkdown(markdown), [markdown]);
  const headings = useMemo(
    () => extractHeadings(markdown).filter((heading) => heading.depth === 2),
    [markdown],
  );

  return (
    <section
      className="home-content-page governed-marketing-content-page"
      aria-labelledby={`${page}-content-title`}
    >
      <PublicSiteNav />
      <div className="home-content-page__shell">
        <aside className="home-content-page__toc" aria-label={`${title} page guide`}>
          <p className="home-content-page__eyebrow">{eyebrow}</p>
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
            <p className="home-content-page__eyebrow">{eyebrow}</p>
            <h2 id={`${page}-content-title`}>{title}</h2>
            <p>{description}</p>
            <div className="home-content-page__status" role="status">
              <span aria-hidden="true" />
              <span>{qa.wordCount.toLocaleString()} words of governed product context</span>
              <span>Evidence-labelled</span>
            </div>
          </header>
          <div className="home-content-page__prose" dangerouslySetInnerHTML={{ __html: html }} />
          <footer className="home-content-page__footer">
            <div>
              <p className="home-content-page__eyebrow">CHOOSE THE NEXT SIGNAL</p>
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
    </section>
  );
}

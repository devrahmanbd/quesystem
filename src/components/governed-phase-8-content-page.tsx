import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { extractHeadings, renderMarkdown } from "@/lib/markdown";
import { validatePhase8Page, type Phase8Page } from "@/lib/phase-8-content-contract";
import { PublicSiteNav } from "@/components/public-site-nav";

type Phase8Props = {
  page: Phase8Page;
  eyebrow: string;
  title: string;
  description: string;
  markdown: string;
  owner: string;
  reviewed: string;
  primaryLink: "/auth" | "/contact";
  primaryLabel: string;
  secondaryLink: "/features" | "/pricing" | "/contact" | "/resources" | "/documentation";
  secondaryLabel: string;
};

export function GovernedPhase8ContentPage({
  page,
  eyebrow,
  title,
  description,
  markdown,
  owner,
  reviewed,
  primaryLink,
  primaryLabel,
  secondaryLink,
  secondaryLabel,
}: Phase8Props) {
  const [query, setQuery] = useState("");
  const qa = useMemo(() => validatePhase8Page(page), [page]);
  const html = useMemo(() => renderMarkdown(markdown), [markdown]);
  const headings = useMemo(
    () => extractHeadings(markdown).filter((heading) => heading.depth === 2),
    [markdown],
  );
  const filteredHeadings = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return headings;
    return headings.filter((heading) => heading.text.toLowerCase().includes(normalized));
  }, [headings, query]);

  return (
    <main
      className="home-content-page governed-marketing-content-page phase-8-content-page"
      aria-labelledby={`${page}-content-title`}
    >
      <PublicSiteNav />
      <div className="home-content-page__shell">
        <aside className="home-content-page__toc" aria-label={`${title} task navigation`}>
          <p className="home-content-page__eyebrow">{eyebrow}</p>
          <p className="home-content-page__toc-title">Task-oriented guide</p>
          <label className="phase-8-content-page__search-label" htmlFor={`${page}-section-search`}>
            Find a section
          </label>
          <input
            id={`${page}-section-search`}
            className="phase-8-content-page__search"
            type="search"
            placeholder="Search this guide"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <nav aria-label="Page sections">
            <ol>
              {filteredHeadings
                .filter((heading) => heading.text !== "SEO and page contract")
                .map((heading) => (
                  <li key={heading.id}>
                    <a href={`#${heading.id}`}>{heading.text.replace(/\s+—.*$/, "")}</a>
                  </li>
                ))}
            </ol>
          </nav>
          {query && filteredHeadings.length === 0 ? (
            <p className="phase-8-content-page__search-empty">
              No matching section. Try “setup”, “security”, or “recovery”.
            </p>
          ) : null}
          <div className="home-content-page__toc-actions">
            <Link to="/features">Explore Features</Link>
            <Link to="/pricing">Review Pricing</Link>
            <Link to="/contact">Talk through your workflow</Link>
          </div>
        </aside>
        <article className="home-content-page__article">
          <header className="home-content-page__header">
            <p className="home-content-page__eyebrow">{eyebrow}</p>
            <h1 id={`${page}-content-title`}>{title}</h1>
            <p>{description}</p>
            <div className="home-content-page__status" role="status">
              <span aria-hidden="true" />
              <span>{qa.wordCount.toLocaleString()} words of governed product context</span>
              <span>{qa.errors.length === 0 ? "Contract checked" : "Review required"}</span>
            </div>
            <dl className="phase-8-content-page__metadata">
              <div>
                <dt>Content owner</dt>
                <dd>{owner}</dd>
              </div>
              <div>
                <dt>Last reviewed</dt>
                <dd>{reviewed}</dd>
              </div>
              <div>
                <dt>Evidence boundary</dt>
                <dd>
                  Operational guidance is separated from product claims and illustrative examples
                  are labeled.
                </dd>
              </div>
            </dl>
          </header>
          <div className="home-content-page__prose" dangerouslySetInnerHTML={{ __html: html }} />
          <footer className="home-content-page__footer">
            <div>
              <p className="home-content-page__eyebrow">CHOOSE THE NEXT SIGNAL</p>
              <h2>Move from reading to a useful next step.</h2>
              <p>
                Use the route that matches your stage. No account, request, or implementation
                promise is implied by reading this guide.
              </p>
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
    </main>
  );
}

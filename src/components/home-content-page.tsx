import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import homeMarkdown from "../../docs/marketing-content/home.md?raw";
import { extractHeadings, renderMarkdown } from "@/lib/markdown";
import { validateHomeContent } from "@/lib/home-content-contract";

const HOME_QA = validateHomeContent(homeMarkdown);

export function HomeContentPage() {
  const html = useMemo(() => renderMarkdown(homeMarkdown), []);
  const headings = useMemo(
    () => extractHeadings(homeMarkdown).filter((heading) => heading.depth === 2),
    [],
  );

  return (
    <section className="home-content-page" aria-labelledby="home-content-title">
      <div className="home-content-page__shell">
        <aside className="home-content-page__toc" aria-label="Home page guide">
          <p className="home-content-page__eyebrow">QUE / OPERATING MODEL</p>
          <p className="home-content-page__toc-title">Explore the system behind the signal.</p>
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
            <p className="home-content-page__eyebrow">THE LONG VIEW</p>
            <h2 id="home-content-title">
              A booking is a commitment. The system should remember what it changed.
            </h2>
            <p>
              The following operating model is the governed Home-page narrative. It explains the
              work, names the boundaries, and separates approved proof from conceptual direction.
            </p>
            <div className="home-content-page__status" role="status">
              <span aria-hidden="true" />
              <span>{HOME_QA.wordCount.toLocaleString()} words of operating context</span>
              <span>Evidence-labelled</span>
            </div>
          </header>
          <div className="home-content-page__prose" dangerouslySetInnerHTML={{ __html: html }} />
          <footer className="home-content-page__footer">
            <div>
              <p className="home-content-page__eyebrow">CHOOSE THE NEXT SIGNAL</p>
              <h3>See how the operating model fits your team.</h3>
            </div>
            <div className="home-content-page__footer-actions">
              <Link className="home-content-page__primary" to="/auth" search={{ mode: "signup" }}>
                Start with QUE <span aria-hidden="true">↗</span>
              </Link>
              <Link className="home-content-page__secondary" to="/pricing">
                Review the commercial path
              </Link>
            </div>
          </footer>
        </article>
      </div>
    </section>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { breadcrumbScripts } from "@/lib/public-meta";
import { editorialArticles } from "@/lib/phase-9-editorial";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/blog")({
  head: () => ({
    links: [canonicalLink("/blog"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/blog", {
      keywords: keywordsFor("/blog"),
      title: "Blog — appointment management guides from QUE",
      description:
        "Practical guides on appointment management, scheduling costs and running a booking-led business, from QUE by Qubickle.",
    }),
    scripts: breadcrumbScripts([
      ["Home", "/"],
      ["Blog", "/blog"],
    ]),
  }),
  component: BlogIndexPage,
});

function BlogIndexPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">Blog</h1>
            <p className="mkt-lede">
              Practical guides on appointment management for salons, studios, clinics and
              multi-location teams. Product updates will appear here as QUE develops; the{" "}
              <Link to="/resources" className="mkt-link">
                resources library
              </Link>{" "}
              collects the same guides by topic.
            </p>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-ruled">
              {editorialArticles.map((article) => (
                <div key={article.slug} className="mkt-ruled__row">
                  <h2 className="mkt-ruled__title">
                    <Link
                      to="/blog/$slug"
                      params={{ slug: article.slug }}
                      className="mkt-link"
                    >
                      {article.title}
                    </Link>
                  </h2>
                  <p className="mkt-ruled__body">{article.excerpt}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-statement">
            <div className="mkt-statement__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
              <Link to="/contact" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                Contact us
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/blog")({
  head: () => ({
    links: [{ rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/blog", {
      keywords: keywordsFor("/blog"),
      title: "Blog — QUE",
      description: "Product updates and practical guidance from the QUE team.",
    }),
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
              We have not published articles here yet. QUE is in beta, and the team is focused on
              the booking product itself. When we publish product updates or practical guidance for
              appointment businesses, they will appear on this page.
            </p>
            <p className="mkt-body">
              In the meantime, the <Link to="/features" className="mkt-link">features page</Link>{" "}
              explains what QUE does today, including what is not available yet, and the{" "}
              <Link to="/why-que" className="mkt-link">why QUE page</Link> explains the problems it
              is built to solve.
            </p>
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

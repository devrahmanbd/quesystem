import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

const SOLUTIONS = [
  {
    slug: "clinics-medspas",
    title: "Clinics and medspas",
    body: "Booking, confirmations and reminders for clinics, medspas and aesthetic practices.",
  },
  {
    slug: "studios-salons",
    title: "Studios and salons",
    body: "One calendar for 1:1 sessions, staff schedules, and the front desk.",
  },
  {
    slug: "multi-location-teams",
    title: "Multi-location teams",
    body: "One account across every storefront, with reporting that covers the whole business.",
  },
  {
    slug: "enterprise",
    title: "Enterprise",
    body: "Role-based access, reporting, and API access for larger teams.",
  },
] as const;

export const Route = createFileRoute("/solutions/")({
  head: () => ({
    meta: publicMetaFor("/solutions", {
      keywords: keywordsFor("/solutions"),
      title: "Booking software for salons, clinics and studios · QUE",
      description:
        "QUE appointment booking for clinics and medspas, studios and salons, and multi-location teams, with services, staff availability and one shared diary.",
    }),
    links: [
      canonicalLink("/solutions"),
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
  }),
  component: SolutionsIndexPage,
});

function SolutionsIndexPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">Booking for the way you work</h1>
            <p className="mkt-lede">
              One shared diary and email reminders, shaped around clinics, studios, salons and teams
              with more than one location.
            </p>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Four solutions</h2>
            <div className="mkt-ruled">
              {SOLUTIONS.map((solution) => (
                <div key={solution.slug} className="mkt-ruled__row">
                  <h3 className="mkt-ruled__title">{solution.title}</h3>
                  <div className="mkt-ruled__body">
                    <p>{solution.body}</p>
                    <div className="mt-4">
                      <Link
                        to="/solutions/$slug"
                        params={{ slug: solution.slug }}
                        aria-label={`Read more about ${solution.title}`}
                        className="mkt-btn mkt-btn-secondary"
                      >
                        Read more
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Try QUE on your own floor</h2>
            <div className="mkt-close__action">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

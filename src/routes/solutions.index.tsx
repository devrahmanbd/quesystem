import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing.css?url";

const SOLUTIONS = [
  {
    slug: "clinics-medspas",
    title: "Clinics and medspas",
    body: "Booking, deposits, and reminders for clinics, medspas, and aesthetic practices.",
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
      title: "Industry Solutions — Booking for Clinics & Studios — QUE",
      description:
        "Booking for clinics, studios, salons, and multi-location teams: deposits, reminders, and one calendar for the floor.",
    }),
    links: [{ rel: "stylesheet", href: marketingCss }],
  }),
  component: SolutionsIndexPage,
});

function SolutionsIndexPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow text-center">
            <h1 className="mkt-display">Booking for the way you work</h1>
            <p className="mkt-lede mx-auto">
              One calendar, deposits, and reminders, shaped around clinics, studios, salons, and
              teams with more than one location.
            </p>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Four solutions</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {SOLUTIONS.map((solution) => (
                <div key={solution.slug} className="mkt-card flex flex-col gap-4">
                  <h3 className="mkt-title">{solution.title}</h3>
                  <p className="mkt-body">{solution.body}</p>
                  <div>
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
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Try QUE on your own floor</h2>
            <div>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start Free Trial
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

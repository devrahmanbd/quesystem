import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      keywords: keywordsFor("/features"),
      title: "Features — Floor Management, Calendar & Deposits — QUE",
      description:
        "Schedules, deposits, reminders, and booking pages in one floor view: calendar sync, buffers, Stripe deposits, and the page builder.",
    }),
    links: [
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <p className="mkt-eyebrow mkt-eyebrow--muted">QUE / Features</p>
            <h1 className="mkt-display">Everything your appointment floor needs</h1>
            <p className="mkt-lede">
              A unified toolkit to manage schedules, collect payments, and automate client
              communications without jumping between apps.
            </p>
            <div className="mkt-statement__actions">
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

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Booking and scheduling</h2>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Real-time sync</h3>
                <p className="mkt-ruled__body">
                  Calendar sync with Google Calendar and Outlook. Busy time blocks availability, so
                  the same slot cannot be booked twice.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Buffer times</h3>
                <div className="mkt-ruled__body">
                  <p>
                    Automatically add padding before or after appointments for setup and cleanup.
                  </p>
                  <figure className="mt-6">
                    <div
                      data-slot="buffer-diagram"
                      role="img"
                      aria-label="Diagram of buffer time: padding before and after a 60-minute appointment."
                    >
                      <div className="mkt-buffer">
                        <span className="mkt-buffer__part mkt-buffer__part--pad">Buffer</span>
                        <span className="mkt-buffer__part mkt-buffer__part--slot">
                          60 min appointment
                        </span>
                        <span className="mkt-buffer__part mkt-buffer__part--pad">Buffer</span>
                      </div>
                    </div>
                    <figcaption className="mkt-caption">
                      Buffer time before and after a 60-minute appointment.
                    </figcaption>
                  </figure>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Payments</h2>
            <div className="mkt-ledger">
              <div className="mkt-ledger__item">
                <h3 className="mkt-title">Upfront deposits</h3>
                <p className="mkt-body">
                  Require a flat fee or percentage deposit to secure an appointment slot.
                </p>
              </div>
              <div className="mkt-ledger__item">
                <h3 className="mkt-title">Secure card capture</h3>
                <p className="mkt-body">
                  Card details are captured through Stripe Checkout when the deposit is paid.
                </p>
              </div>
              <div className="mkt-ledger__item">
                <h3 className="mkt-title">Invoicing</h3>
                <p className="mkt-body">
                  Send professional invoices with payment links directly from the dashboard.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-narrow">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Content and SEO</h2>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Custom page builder</h3>
                <p className="mkt-ruled__body">
                  Build beautiful, branded booking pages and landing pages without writing code.
                  Fully responsive out of the box.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Built-in CMS</h3>
                <p className="mkt-ruled__body">
                  Publish blog posts, service menus, and staff profiles that automatically generate
                  the right SEO tags for Google.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-xwide">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Plays well with others</h2>
            <p className="mkt-lede mt-6">
              Connect QUE to the tools you already use. Each integration works once connected.
            </p>
            <div className="mkt-namelist">
              <div>
                <p className="mkt-namelist__name">Stripe</p>
                <p className="mkt-namelist__note">Payments</p>
              </div>
              <div>
                <p className="mkt-namelist__name">Google Calendar</p>
                <p className="mkt-namelist__note">Calendar sync</p>
              </div>
              <div>
                <p className="mkt-namelist__name">Outlook</p>
                <p className="mkt-namelist__note">Calendar sync</p>
              </div>
              <div>
                <p className="mkt-namelist__name">Zoom</p>
                <p className="mkt-namelist__note">Video meetings</p>
              </div>
              <div>
                <p className="mkt-namelist__name">Google Meet</p>
                <p className="mkt-namelist__note">Video meetings</p>
              </div>
              <div>
                <p className="mkt-namelist__name">Microsoft Teams</p>
                <p className="mkt-namelist__note">Video meetings</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Start building with QUE</h2>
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

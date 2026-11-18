import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing.css?url";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      keywords: keywordsFor("/features"),
      title: "Features — Floor Management, Calendar & Deposits — QUE",
      description:
        "Schedules, deposits, reminders, and booking pages in one floor view: calendar sync, buffers, Stripe deposits, and the page builder.",
    }),
    links: [{ rel: "stylesheet", href: marketingCss }],
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow text-center">
            <h1 className="mkt-display">Everything your appointment floor needs</h1>
            <p className="mkt-lede mx-auto">
              A unified toolkit to manage schedules, collect payments, and automate client
              communications without jumping between apps.
            </p>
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

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Booking and scheduling</h2>
            <div className="mkt-rows">
              <div className="mkt-row">
                <h3 className="mkt-title">Real-time sync</h3>
                <p className="mkt-body">
                  Calendar sync with Google Calendar and Outlook. Busy time blocks availability,
                  so the same slot cannot be booked twice.
                </p>
              </div>
              <div className="mkt-row">
                <h3 className="mkt-title">Buffer times</h3>
                <div className="mkt-flow">
                  <p className="mkt-body">
                    Automatically add padding before or after appointments for setup and cleanup.
                  </p>
                  <figure>
                    <div
                      data-slot="buffer-diagram"
                      role="img"
                      aria-label="Diagram of buffer time: padding before and after a 60-minute appointment."
                    >
                      <div className="mkt-features-buffer">
                        <span className="mkt-features-buffer-part mkt-features-buffer-part--pad">
                          Buffer
                        </span>
                        <span className="mkt-features-buffer-part mkt-features-buffer-part--slot">
                          60 min appointment
                        </span>
                        <span className="mkt-features-buffer-part mkt-features-buffer-part--pad">
                          Buffer
                        </span>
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

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Payments</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">Upfront deposits</h3>
                <p className="mkt-body">
                  Require a flat fee or percentage deposit to secure an appointment slot.
                </p>
              </div>
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">Secure card capture</h3>
                <p className="mkt-body">
                  Card details are captured through Stripe Checkout when the deposit is paid.
                </p>
              </div>
              <div className="mkt-card flex flex-col gap-4">
                <h3 className="mkt-title-md">Invoicing</h3>
                <p className="mkt-body">
                  Send professional invoices with payment links directly from the dashboard.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Content and SEO</h2>
            <div className="mkt-rows">
              <div className="mkt-row">
                <h3 className="mkt-title">Custom page builder</h3>
                <p className="mkt-body">
                  Build beautiful, branded booking pages and landing pages without writing code.
                  Fully responsive out of the box.
                </p>
              </div>
              <div className="mkt-row">
                <h3 className="mkt-title">Built-in CMS</h3>
                <p className="mkt-body">
                  Publish blog posts, service menus, and staff profiles that automatically
                  generate the right SEO tags for Google.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Plays well with others</h2>
            <p className="mkt-lede">Connect QUE to the tools you already use.</p>
            <div className="mkt-features-integrations">
              <div className="mkt-features-integration">
                <p className="mkt-title-md">Stripe</p>
                <p className="mkt-caption">Payments</p>
              </div>
              <div className="mkt-features-integration">
                <p className="mkt-title-md">Google Calendar</p>
                <p className="mkt-caption">Calendar sync</p>
              </div>
              <div className="mkt-features-integration">
                <p className="mkt-title-md">Outlook</p>
                <p className="mkt-caption">Calendar sync</p>
              </div>
              <div className="mkt-features-integration">
                <p className="mkt-title-md">Zoom</p>
                <p className="mkt-caption">Video meetings</p>
              </div>
              <div className="mkt-features-integration">
                <p className="mkt-title-md">Google Meet</p>
                <p className="mkt-caption">Video meetings</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Start building with QUE</h2>
            <div>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Start 14-Day Free Trial
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

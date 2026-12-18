import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: publicMetaFor("/about", {
      keywords: keywordsFor("/about"),
      title: "About — QUE by QUBICKLE",
      description: "We build calm tools for service businesses that care about craft.",
    }),
    links: [{ rel: "stylesheet", href: marketingCss }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <p className="mkt-eyebrow mkt-eyebrow--muted">About QUE</p>
            <h1 className="mkt-display">
              We build calm tools for businesses that care about craft
            </h1>
            <p className="mkt-lede">
              QUE is a product of Qubickle, Inc. We believe software should stay out of your way so
              you can focus on delivering great service.
            </p>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Our story</h2>
            <div className="mkt-prose mt-14">
              <p className="mkt-body">
                We started QUE because booking software is bloated, ugly, and slow. We watched
                appointment businesses juggle four different tools just to run a standard floor: one
                app for booking, another for deposits, a third for marketing, and a fourth for staff
                scheduling.
              </p>
              <p className="mkt-body">
                The result? Fragmented calendars, double bookings, and endless phone tag.
              </p>
              <p className="mkt-body">
                We wanted one tool that handled the entire lifecycle, from the moment a client
                discovers your brand to the moment they walk out your door, without making owners
                think about software at all.
              </p>
            </div>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Calm over chaos</h3>
                <p className="mkt-ruled__body">Software should reduce anxiety, not create it.</p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Clarity over clutter</h3>
                <p className="mkt-ruled__body">
                  If you need a manual to use it, we designed it wrong.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Craft over growth</h3>
                <p className="mkt-ruled__body">
                  We build tools for businesses that care deeply about their work.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container mkt-statement">
            <h2 className="mkt-section-head">Built by a small team</h2>
            <p className="mkt-lede">
              QUE is built by a small team at Qubickle: engineers, designers, and operators working
              on one product, calm booking software for appointment businesses.
            </p>
            <p className="mkt-body">
              If you care about craft and want to build calm software, write to us.
            </p>
            <div>
              <a
                href="mailto:careers@qubickle.com"
                className="mkt-btn mkt-btn-secondary whitespace-nowrap"
              >
                Email careers@qubickle.com
              </a>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <p className="mkt-eyebrow mkt-eyebrow--muted">Two products. Two practical jobs.</p>
            <h2 className="mkt-section-head">QUE for appointments. QBX for calls.</h2>
            <div className="mkt-two-products">
              <article className="mkt-product-panel mkt-product-panel--que">
                <h3 className="mkt-panel__title">QUE · Appointment booking</h3>
                <p className="mkt-body">
                  Online appointment booking for service businesses that need customers to choose a
                  service, find an available time, and book — and a calendar the team can run the
                  day from.
                </p>
                <Link to="/features" className="mkt-link">
                  Explore QUE →
                </Link>
              </article>
              <article className="mkt-product-panel mkt-product-panel--qbx">
                <h3 className="mkt-panel__title">QBX · Business telephony</h3>
                <p className="mkt-body">
                  QBX is Qubickle’s separate business telephony product: cloud PBX and call-centre
                  operations for businesses that need to connect numbers, direct calls, and organise
                  the teams that handle them. It is purchased and billed separately from QUE.
                </p>
                <a
                  href="https://qbx.qubickle.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="mkt-link"
                >
                  Explore QBX →
                </a>
              </article>
            </div>
          </div>
        </section>

        <section className="mkt-lime-band">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Have a business need to discuss?</h2>
            <p className="mkt-lede">
              Tell us what your business needs — a booking question, a QBX enquiry, or something
              else entirely — and we will route it to the right team.
            </p>
            <div className="mkt-statement__actions">
              <Link to="/contact" className="mkt-btn mkt-btn-primary">
                Contact us
              </Link>
              <Link to="/auth" search={{ mode: "signup" }} className="mkt-btn mkt-btn-secondary">
                Create your workspace
              </Link>
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-section--gap-narrow">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Contact and legal</h2>
            <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-2">
              <div className="flex flex-col gap-4">
                <h3 className="mkt-title">Get in touch</h3>
                <p className="mkt-body">
                  <strong>Support:</strong> support@qubickle.com
                </p>
                <p className="mkt-body">
                  <strong>Sales:</strong> sales@qubickle.com
                </p>
                <p className="mkt-body">
                  <strong>Press:</strong> press@qubickle.com
                </p>
              </div>
              <div className="flex flex-col gap-4">
                <h3 className="mkt-title">Legal</h3>
                <ul className="flex flex-col gap-4">
                  <li>
                    <Link to="/legal/privacy" className="mkt-link">
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link to="/legal/terms" className="mkt-link">
                      Terms of Service
                    </Link>
                  </li>
                  <li>
                    <Link to="/refund-policy" className="mkt-link">
                      Refund Policy
                    </Link>
                  </li>
                  <li>
                    <Link to="/security" className="mkt-link">
                      Security
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

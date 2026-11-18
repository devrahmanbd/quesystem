import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { TenantHomeInline } from "@/components/tenant-host-render";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import {
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildFaqJsonLd,
  resolveCanonicalBase,
} from "@/lib/public-seo";
import { Check, ChevronDown } from "lucide-react";
import marketingCss from "../styles/marketing.css?url";

export const Route = createFileRoute("/")({
  head: () => {
    // Generate JSON-LD SSR-only
    let structuredData: Record<string, unknown>[] = [];
    if (typeof window === "undefined") {
      try {
        const canonicalUrl = resolveCanonicalBase().url;
        structuredData = [
          buildOrganizationJsonLd(canonicalUrl),
          buildProductJsonLd(canonicalUrl),
          buildFaqJsonLd(canonicalUrl),
        ];
      } catch (e) {
        // Fallback if no canonical
      }
    }

    return {
      meta: publicMetaFor("/", {
        keywords: keywordsFor("/"),
        title: "QUE — The Operating Layer for Appointment Businesses",
        description:
          "Stop no-shows. Fill every treatment room. The unified floor management and booking platform for studios, salons, and clinics.",
      }),
      links: [{ rel: "stylesheet", href: marketingCss }],
      scripts: structuredData.map((data, index) => ({
        type: "application/ld+json",
        children: JSON.stringify(data),
        key: `json-ld-${index}`,
      })),
    };
  },
  component: HomeRoute,
});

function HomeRoute() {
  const host = typeof window !== "undefined" ? window.location.host : "";
  const isPlatform =
    host.includes("que.qubickle.com") || host.includes("localhost:") || host.includes("127.0.0.1:");

  if (!isPlatform) {
    return <TenantHomeInline />;
  }

  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        {/* Hero: copy first, then the appointment book at full width */}
        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-v2-hero">
              <div className="mkt-v2-hero-copy">
                <h1 className="mkt-display">Stop no-shows. Fill every treatment room.</h1>
                <p className="mkt-lede">
                  The booking platform for studios, salons, and clinics. Availability and
                  admission happen in one transaction, so the same slot cannot be booked twice.
                  From $29 a month, with no per-booking fees.
                </p>
                <div className="mkt-v2-hero-actions">
                  <Link
                    to="/auth"
                    search={{ mode: "signup" }}
                    className="mkt-btn mkt-btn-primary mkt-btn--hero mkt-btn--block-mobile"
                  >
                    Start Free Trial
                  </Link>
                  <Link
                    to="/contact"
                    className="mkt-btn mkt-btn-secondary mkt-btn--hero mkt-btn--block-mobile"
                  >
                    Request a demo
                  </Link>
                </div>
                <p className="mkt-v2-demo-note">
                  Request a demo opens the contact form. Tell us about your business and we will
                  arrange a walkthrough.
                </p>
              </div>

              <figure>
                <div
                  data-slot="appointment-book"
                  role="img"
                  aria-label="Diagram of the appointment book: the workline showing now, next, and at-risk appointments, and an example day at a studio, with staff columns, named services, and deposit states."
                >
                  <div className="mkt-home-book mkt-v2-book">
                    <div className="mkt-home-book-head">
                      <span className="mkt-home-book-name">Example Studio</span>
                      <span className="mkt-home-book-date">Tuesday, 9 June</span>
                    </div>
                    <div className="mkt-v2-workline">
                      <span className="mkt-v2-workline-label">Workline</span>
                      <div className="mkt-v2-workline-seg">
                        <span className="mkt-v2-workline-seg-name">Now</span>
                        <span className="mkt-v2-workline-seg-entry">
                          Cut and Colour, Amara, 09:00
                        </span>
                      </div>
                      <div className="mkt-v2-workline-seg">
                        <span className="mkt-v2-workline-seg-name">Next</span>
                        <span className="mkt-v2-workline-seg-entry">Massage, Priya, 10:00</span>
                      </div>
                      <div className="mkt-v2-workline-seg">
                        <span className="mkt-v2-workline-seg-name mkt-v2-workline-seg-name--risk">
                          At risk
                        </span>
                        <span className="mkt-v2-workline-seg-entry">
                          Colour, Amara, 11:00, deposit pending
                        </span>
                      </div>
                    </div>
                    <div className="mkt-home-book-grid">
                      <div aria-hidden="true" />
                      <div className="mkt-home-book-staff">Amara</div>
                      <div className="mkt-home-book-staff">Jonas</div>
                      <div className="mkt-home-book-staff">Priya</div>

                      <div className="mkt-home-book-time">09:00</div>
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block">
                          <span className="mkt-home-book-meta">09:00, Amara</span>
                          <span className="mkt-home-book-service">Cut and Colour</span>
                          <span className="mkt-home-book-state">Deposit paid</span>
                        </div>
                      </div>
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block">
                          <span className="mkt-home-book-meta">09:00, Jonas</span>
                          <span className="mkt-home-book-service">Facial</span>
                          <span className="mkt-home-book-state">Deposit paid</span>
                        </div>
                      </div>
                      <div className="mkt-home-book-cell" />

                      <div className="mkt-home-book-time">10:00</div>
                      <div className="mkt-home-book-cell" />
                      <div className="mkt-home-book-cell" />
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block">
                          <span className="mkt-home-book-meta">10:00, Priya</span>
                          <span className="mkt-home-book-service">Massage</span>
                          <span className="mkt-home-book-state">Reminder sent</span>
                        </div>
                      </div>

                      <div className="mkt-home-book-time">11:00</div>
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block mkt-home-book-block-pending">
                          <span className="mkt-home-book-meta">11:00, Amara</span>
                          <span className="mkt-home-book-service">Colour</span>
                          <span className="mkt-home-book-state">Deposit pending</span>
                        </div>
                      </div>
                      <div className="mkt-home-book-cell" />
                      <div className="mkt-home-book-cell" />

                      <div className="mkt-home-book-time">12:00</div>
                      <div className="mkt-home-book-cell" />
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block mkt-home-book-block-open">
                          <span className="mkt-home-book-meta">12:00, Jonas</span>
                          <span className="mkt-home-book-service">Cancelled</span>
                          <span className="mkt-home-book-state">Slot open again</span>
                        </div>
                      </div>
                      <div className="mkt-home-book-cell" />

                      <div className="mkt-home-book-time">13:00</div>
                      <div className="mkt-home-book-cell" />
                      <div className="mkt-home-book-cell" />
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block">
                          <span className="mkt-home-book-meta">13:00, Priya</span>
                          <span className="mkt-home-book-service">Massage</span>
                          <span className="mkt-home-book-state">Deposit paid</span>
                        </div>
                      </div>

                      <div className="mkt-home-book-time">14:00</div>
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block">
                          <span className="mkt-home-book-meta">14:00, Amara</span>
                          <span className="mkt-home-book-service">Cut</span>
                          <span className="mkt-home-book-state">Deposit paid</span>
                        </div>
                      </div>
                      <div className="mkt-home-book-cell">
                        <div className="mkt-home-book-block">
                          <span className="mkt-home-book-meta">14:00, Jonas</span>
                          <span className="mkt-home-book-service">Facial</span>
                          <span className="mkt-home-book-state">Deposit paid</span>
                        </div>
                      </div>
                      <div className="mkt-home-book-cell" />
                    </div>
                  </div>
                </div>
                <figcaption className="mkt-caption">
                  An example day at a studio. Sample names, services, and times.
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* A day on the floor: the time rail */}
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">A day on the floor.</h2>
            <p className="mkt-lede">
              Four moments from one working day. Each one is a mechanism in QUE, not a promise.
            </p>
            <ol className="mkt-v2-rail">
              <li className="mkt-v2-rail-item">
                <span className="mkt-v2-rail-time">09:00</span>
                <h3 className="mkt-title">A booking lands, and the slot is held</h3>
                <div>
                  <p className="mkt-body">
                    Availability and admission happen in one transaction, so the same slot cannot
                    be booked twice. Busy time on a connected calendar blocks availability across
                    all staff.
                  </p>
                  <span className="mkt-v2-rail-note">Availability + admission, one transaction</span>
                </div>
              </li>
              <li className="mkt-v2-rail-item">
                <span className="mkt-v2-rail-time">11:00</span>
                <h3 className="mkt-title">The client is reminded before the chair sits empty</h3>
                <div>
                  <p className="mkt-body">
                    SMS and email reminders go out in scheduled waves, with consent respected. The
                    client hears from you before the appointment, not after a no-show.
                  </p>
                  <span className="mkt-v2-rail-note">Scheduled waves, consent-gated</span>
                </div>
              </li>
              <li className="mkt-v2-rail-item">
                <span className="mkt-v2-rail-time">14:00</span>
                <h3 className="mkt-title">The deposit is already collected</h3>
                <div>
                  <p className="mkt-body">
                    Require a flat fee or a percentage deposit when the booking is made. The
                    deposit is collected through Stripe Checkout and attached to the booking.
                  </p>
                  <span className="mkt-v2-rail-note">Stripe Checkout</span>
                </div>
              </li>
              <li className="mkt-v2-rail-item">
                <span className="mkt-v2-rail-time">16:00</span>
                <h3 className="mkt-title">A cancellation frees the slot</h3>
                <div>
                  <p className="mkt-body">
                    When a booking is cancelled, the slot is released and returns to the book. A
                    cancellation is recorded once, with a version, so the book stays consistent.
                  </p>
                  <span className="mkt-v2-rail-note">Versioned release</span>
                </div>
              </li>
            </ol>
          </div>
        </section>

        {/* One platform, three views */}
        <section className="mkt-section mkt-band-dark">
          <div className="mkt-container">
            <div className="mkt-v2-views">
              <div className="mkt-v2-views-intro">
                <h2 className="mkt-section-head">One platform, three views</h2>
                <p className="mkt-lede">
                  Owners, staff, and clients each see the floor from their own side, from the
                  same book.
                </p>
              </div>
              <div className="mkt-v2-views-rows">
                <div className="mkt-v2-view">
                  <div>
                    <h3 className="mkt-title">For Owners</h3>
                    <p className="mkt-v2-view-surface">Decision deck + Workline</p>
                  </div>
                  <ul className="mkt-home-role-list">
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Complete floor visibility</span>
                    </li>
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Revenue reports</span>
                    </li>
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Staff schedule controls</span>
                    </li>
                  </ul>
                </div>
                <div className="mkt-v2-view">
                  <div>
                    <h3 className="mkt-title">For Staff</h3>
                    <p className="mkt-v2-view-surface">Staff flow</p>
                  </div>
                  <ul className="mkt-home-role-list">
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Personal calendar view</span>
                    </li>
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Client intake notes</span>
                    </li>
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Block personal time</span>
                    </li>
                  </ul>
                </div>
                <div className="mkt-v2-view">
                  <div>
                    <h3 className="mkt-title">For Clients</h3>
                    <p className="mkt-v2-view-surface">Your booking page</p>
                  </div>
                  <ul className="mkt-home-role-list">
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Easy self-booking</span>
                    </li>
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Deposits through Stripe Checkout</span>
                    </li>
                    <li className="mkt-home-role-item">
                      <Check aria-hidden="true" size={20} className="shrink-0" />
                      <span>Automated SMS reminders</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing teaser */}
        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Simple, predictable pricing</h2>
            <p className="mkt-lede">No per-booking fees. One flat monthly rate.</p>
            <div className="overflow-x-auto">
              <table className="mkt-home-plans">
                <thead>
                  <tr>
                    <th scope="col">Plan</th>
                    <th scope="col">Price</th>
                    <th scope="col">For whom</th>
                    <th scope="col">
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Solo</th>
                    <td>
                      <span className="mkt-home-plan-price">$29</span>{" "}
                      <span className="mkt-home-plan-per">/month</span>
                    </td>
                    <td>For independent professionals just starting out.</td>
                    <td>
                      <Link to="/pricing" className="mkt-btn mkt-btn-secondary">
                        See Plan
                      </Link>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">
                      Floor
                      <span className="mkt-home-plan-word">Most popular</span>
                    </th>
                    <td>
                      <span className="mkt-home-plan-price">$79</span>{" "}
                      <span className="mkt-home-plan-per">/month</span>
                    </td>
                    <td>For growing teams managing a busy floor.</td>
                    <td>
                      <Link to="/pricing" className="mkt-btn mkt-btn-calm">
                        See Plan
                      </Link>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Multi-Location</th>
                    <td>
                      <span className="mkt-home-plan-price">$199</span>{" "}
                      <span className="mkt-home-plan-per">/month</span>
                    </td>
                    <td>For enterprises managing multiple storefronts.</td>
                    <td>
                      <Link to="/pricing" className="mkt-btn mkt-btn-secondary">
                        See Plan
                      </Link>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow">
            <h2 className="mkt-section-head">Straight Answers</h2>
            <div className="space-y-4">
              {[
                {
                  q: "Can I migrate my existing appointments?",
                  a: "Yes. Our support team can assist you in importing appointments and client records from Calendly, Acuity, and others.",
                },
                {
                  q: "Are there per-booking fees?",
                  a: "No. You pay a flat monthly rate. The only additional costs are standard Stripe processing fees if you collect payments.",
                },
                {
                  q: "Can my staff have their own logins?",
                  a: "Yes. All plans except Solo include staff accounts with granular role-based permissions.",
                },
              ].map((faq) => (
                <details key={faq.q} className="mkt-faq">
                  <summary>
                    {faq.q}
                    <ChevronDown aria-hidden="true" size={20} className="mkt-faq__chevron" />
                  </summary>
                  <div className="mkt-faq__answer mkt-body">{faq.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Ready to take back your time?</h2>
            <p className="mkt-lede">
              Set up your services, connect a calendar, and take your first booking.
            </p>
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

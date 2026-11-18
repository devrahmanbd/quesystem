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
        {/* Hero: the appointment book, at work */}
        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-home-hero">
              <div className="mkt-home-hero-copy">
                <h1 className="mkt-display">Stop no-shows. Fill every treatment room.</h1>
                <p className="mkt-lede">
                  The unified floor management and booking platform for studios, salons, and
                  clinics that care about their craft.
                </p>
                <div className="mkt-home-hero-actions">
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
                    View Demo
                  </Link>
                </div>
              </div>

              <figure>
                <div
                  data-slot="appointment-book"
                  role="img"
                  aria-label="Diagram of the appointment book: an example day at a studio, with staff columns, named services, and deposit states."
                >
                  <div className="mkt-home-book">
                    <div className="mkt-home-book-head">
                      <span className="mkt-home-book-name">Example Studio</span>
                      <span className="mkt-home-book-date">Tuesday, 9 June</span>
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

        {/* Where the day loses hours */}
        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Where the day loses hours</h2>
            <div className="mkt-home-rows">
              <div className="mkt-home-row">
                <h3 className="mkt-title">Missed appointments</h3>
                <p className="mkt-body">
                  An empty chair is an hour that cannot be sold again. QUE collects a deposit at
                  booking time and reminds the client before the appointment.
                </p>
              </div>
              <div className="mkt-home-row">
                <h3 className="mkt-title">Double bookings</h3>
                <p className="mkt-body">
                  One calendar for every member of staff. QUE checks availability and creates the
                  booking in one transaction, so the same slot cannot be booked twice.
                </p>
              </div>
              <div className="mkt-home-row">
                <h3 className="mkt-title">Front-desk admin</h3>
                <p className="mkt-body">
                  Stop playing phone tag. Clients book for themselves at any hour, while the team
                  delivers the service.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">From setup to booked</h2>
            <ol className="mkt-home-steps">
              <li className="mkt-home-step">
                <h3 className="mkt-title-md">Setup Services</h3>
                <p className="mkt-body">
                  Define your treatments, staff schedules, and deposit rules in our page builder.
                </p>
              </li>
              <li className="mkt-home-step">
                <h3 className="mkt-title-md">Sync Calendars</h3>
                <p className="mkt-body">
                  Connect Google or Outlook. Busy time blocks availability across all staff.
                </p>
              </li>
              <li className="mkt-home-step">
                <h3 className="mkt-title-md">Grow Revenue</h3>
                <p className="mkt-body">
                  Embed your booking page and watch your calendar fill up with committed clients.
                </p>
              </li>
            </ol>
          </div>
        </section>

        {/* The booking, from deposit to released slot */}
        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">The booking, held together</h2>
            <div className="mkt-home-pinned">
              <figure className="mkt-home-pinned-visual">
                <div
                  data-slot="booking-states"
                  role="img"
                  aria-label="Diagram of three booking states: a deposit paid, a reminder sent, and a cancelled slot open again."
                >
                  <div className="mkt-home-ledger">
                    <div className="mkt-home-ledger-row">
                      <span className="mkt-home-ledger-time">09:00</span>
                      <div>
                        <span className="mkt-home-ledger-service">Cut and Colour</span>
                        <span className="mkt-home-ledger-state">Deposit paid, $50</span>
                      </div>
                    </div>
                    <div className="mkt-home-ledger-row">
                      <span className="mkt-home-ledger-time">10:00</span>
                      <div>
                        <span className="mkt-home-ledger-service">Massage</span>
                        <span className="mkt-home-ledger-state">Reminder sent by SMS</span>
                      </div>
                    </div>
                    <div className="mkt-home-ledger-row">
                      <span className="mkt-home-ledger-time">12:00</span>
                      <div>
                        <span className="mkt-home-ledger-service">Facial</span>
                        <span className="mkt-home-ledger-state">Cancelled, slot open again</span>
                      </div>
                    </div>
                  </div>
                </div>
                <figcaption className="mkt-caption">
                  Sample states from an example day.
                </figcaption>
              </figure>

              <div className="mkt-home-pinned-moments">
                <div className="mkt-home-pinned-moment">
                  <h3 className="mkt-title">Deposits at booking time</h3>
                  <p className="mkt-body">
                    Require a flat fee or a percentage deposit when the booking is made. The
                    deposit is collected through Stripe Checkout.
                  </p>
                </div>
                <div className="mkt-home-pinned-moment">
                  <h3 className="mkt-title">Reminders before the appointment</h3>
                  <p className="mkt-body">
                    SMS and email reminders go out in scheduled waves, with consent respected. The
                    client is reminded before the appointment, not after the chair sits empty.
                  </p>
                </div>
                <div className="mkt-home-pinned-moment">
                  <h3 className="mkt-title">Cancelled slots return to the book</h3>
                  <p className="mkt-body">
                    When a booking is cancelled, the slot is released. A cancellation is recorded
                    once, and the slot returns to the book.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* What the floor gets */}
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">Everything your floor needs</h2>
            <p className="mkt-lede">
              A complete toolkit to manage schedules, payments, and client communications without
              jumping between four different apps.
            </p>
            <div className="mkt-home-rows">
              <div className="mkt-home-row">
                <h3 className="mkt-title">See the whole floor</h3>
                <p className="mkt-body">
                  The workline shows now, next, and at-risk appointments in one view, with the
                  status of every booking on the day.
                </p>
              </div>
              <div className="mkt-home-row">
                <h3 className="mkt-title">Pages that read as your brand</h3>
                <p className="mkt-body">
                  Build booking pages in the page builder, without writing code, and host
                  them on your own domain.
                </p>
              </div>
              <div className="mkt-home-row">
                <h3 className="mkt-title">Roles for the team</h3>
                <p className="mkt-body">
                  Control who sees what. Owners, staff, and reception see only what their role
                  allows, and financial data stays private to owners.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Roles */}
        <section className="mkt-section mkt-band-dark">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">One platform, three views</h2>
            <div className="mkt-home-roles">
              <div className="mkt-home-role">
                <h3 className="mkt-title">For Owners</h3>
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
              <div className="mkt-home-role">
                <h3 className="mkt-title">For Staff</h3>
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
              <div className="mkt-home-role">
                <h3 className="mkt-title">For Clients</h3>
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

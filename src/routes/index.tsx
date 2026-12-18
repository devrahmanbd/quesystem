import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { isPlatformHost } from "@/lib/public-host";
import {
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildFaqJsonLd,
  resolveCanonicalBase,
} from "@/lib/public-seo";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  ListChecks,
  ListTodo,
} from "lucide-react";
import marketingCss from "../styles/marketing-v3.css?url";

// Home canonical origin, mirroring STATUS_ORIGIN in src/routes/status.tsx
// and DOCS_ORIGIN in src/routes/docs.index.tsx: a constant so the canonical
// link is identical in SSR and after client-side head re-runs (where
// resolveCanonicalBase() has no env/request and cannot resolve).
const HOME_ORIGIN = "https://que.qubickle.com";

// Phase C follow-up (perf): the tenant branch (CMS block renderer +
// markdown, ~353 kB) is lazy so it never enters the platform home's
// static import graph — it loads only when the request host is actually
// a tenant custom domain.
const TenantHomeInline = lazy(() =>
  import("@/components/tenant-host-render").then((m) => ({
    default: m.TenantHomeInline,
  })),
);

export const Route = createFileRoute("/")({
  // Phase C follow-up (perf): resolve the request host on the server so SSR
  // renders the same branch the client will (platform home vs tenant home).
  // Reading window.location.host during SSR yields "" and the server always
  // took the tenant branch — an empty shell plus React #419 on every
  // platform visit. Same pattern as the root loader (dynamic import of a
  // server-function module, called directly). On failure the host is ""
  // and HomeRoute falls back to window.location.host on the client.
  loader: async () => {
    try {
      const { getRequestOrigin } = await import("@/lib/origin.functions");
      const origin = await getRequestOrigin();
      if (!origin) return { host: "" };
      return { host: new URL(origin).host };
    } catch {
      return { host: "" };
    }
  },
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
      links: [
        // Canonical for "/": the canonical base for the home page, built
        // exactly as status.tsx builds its canonical (${ORIGIN}/path).
        { rel: "canonical", href: `${HOME_ORIGIN}/` },
        {
          rel: "stylesheet",
          href: marketingCss,
          media: "print",
          fetchPriority: "high",
          "data-que-deferred-css": "true",
        },
      ],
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
  const { host: loaderHost } = Route.useLoaderData();
  // Server: the loader's request host. Client: the real location host.
  // Identical on both sides for a given request, so hydration matches.
  const host = typeof window !== "undefined" ? window.location.host : (loaderHost ?? "");

  if (!isPlatformHost(host)) {
    return (
      <Suspense
        fallback={<div className="mkt-page min-h-dvh" aria-busy="true" aria-label="Loading" />}
      >
        <TenantHomeInline />
      </Suspense>
    );
  }

  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero: the decision, and the day behind it */}
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container">
            <div className="mkt-hero">
              <div className="mkt-hero__copy">
                <p className="mkt-eyebrow">QUE / Appointment booking</p>
                <h1 className="mkt-hero__title">Know what the day needs.</h1>
                <p className="mkt-lede">
                  Online appointment booking for salons, studios, and clinics — services,
                  availability, confirmations, and the day&rsquo;s work in one place.
                </p>
                <div className="mkt-hero__actions">
                  <Link
                    to="/auth"
                    search={{ mode: "signup" }}
                    className="mkt-btn mkt-btn-primary mkt-btn--hero mkt-btn--block-mobile"
                  >
                    Create your workspace
                  </Link>
                  <Link
                    to="/contact"
                    className="mkt-btn mkt-btn-secondary mkt-btn--hero mkt-btn--block-mobile"
                  >
                    Contact us
                  </Link>
                </div>
              </div>

              <figure className="mkt-hero__figure">
                <div
                  className="mkt-slot mkt-slot--demo"
                  data-slot="decision-deck"
                  data-kind="product"
                  data-alt="Illustration of the QUE workspace decision deck with sample data"
                  role="img"
                  aria-label="Illustration with sample data: the QUE workspace shows a decision reading 'Bookings are waiting for you', with 3 bookings awaiting confirmation, upcoming and awaiting counts, and a run sheet of the day's bookings with times, services, staff, and confirmation states."
                >
                  <div className="mkt-demo que-workspace flex flex-col gap-4" aria-hidden="true">
                    <div className="workspace-workline">
                      <div className="workspace-workline__segment-wrap">
                        <span className="workspace-workline__segment workspace-workline__segment--aqua">
                          <span className="workspace-workline__segment-icon">
                            <Clock size={16} strokeWidth={1.9} />
                          </span>
                          <span className="workspace-workline__segment-body">
                            <span className="workspace-workline__label">Now</span>
                            <span className="workspace-workline__value">9:00 to 10:00 AM · 2</span>
                          </span>
                          <ChevronRight size={15} strokeWidth={2} />
                        </span>
                      </div>
                      <div className="workspace-workline__segment-wrap">
                        <span className="workspace-workline__segment workspace-workline__segment--blue">
                          <span className="workspace-workline__segment-icon">
                            <CalendarClock size={16} strokeWidth={1.9} />
                          </span>
                          <span className="workspace-workline__segment-body">
                            <span className="workspace-workline__label">Next</span>
                            <span className="workspace-workline__value">11:30 AM</span>
                          </span>
                          <ChevronRight size={15} strokeWidth={2} />
                        </span>
                      </div>
                      <div className="workspace-workline__segment-wrap">
                        <span className="workspace-workline__segment workspace-workline__segment--coral">
                          <span className="workspace-workline__segment-icon">
                            <AlertTriangle size={16} strokeWidth={1.9} />
                          </span>
                          <span className="workspace-workline__segment-body">
                            <span className="workspace-workline__label">At risk</span>
                            <span className="workspace-workline__value">Needs human review</span>
                          </span>
                          <ChevronRight size={15} strokeWidth={2} />
                        </span>
                      </div>
                    </div>

                    <div className="workspace-deck-root">
                      <div className="workspace-deck__atlas">
                        <div className="workspace-deck__decision-column">
                          <div className="workspace-decision workspace-workline__segment--amber">
                            <div className="workspace-decision__icon">
                              <CalendarClock size={20} strokeWidth={1.8} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h2 className="text-lg font-bold text-[var(--que-ink)]">
                                Bookings are waiting for you
                              </h2>
                              <p className="mt-1 text-sm text-[var(--que-ink-muted)]">
                                3 bookings awaiting confirmation.
                              </p>
                            </div>
                            <span className="workspace-button workspace-button--secondary whitespace-nowrap">
                              Review pending bookings
                              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                            </span>
                          </div>
                          <div className="workspace-deck__momentum">
                            <span className="workspace-momentum-signal workspace-workline__segment--blue">
                              <ListTodo size={14} strokeWidth={2} aria-hidden="true" />6 upcoming
                            </span>
                          </div>
                        </div>
                        <aside className="workspace-atlas-evidence">
                          <dl className="workspace-atlas-evidence__metrics">
                            <div>
                              <dt>Upcoming</dt>
                              <dd>6</dd>
                            </div>
                            <div>
                              <dt>Awaiting</dt>
                              <dd>3</dd>
                            </div>
                          </dl>
                          <div className="workspace-atlas-evidence__next">
                            <span className="workspace-atlas-evidence__line" />
                            <div>
                              <p>Next confirmed</p>
                              <strong>9:30 AM</strong>
                              <span>Tuesday</span>
                            </div>
                          </div>
                        </aside>
                      </div>

                      <div className="mt-5">
                        <section className="workspace-panel workspace-panel--schedule">
                          <div className="workspace-panel__header">
                            <h2>Schedule</h2>
                            <span className="workspace-counter">2</span>
                          </div>
                          <ul className="divide-y divide-[var(--que-hairline)]">
                            <li className="workspace-run-sheet-row">
                              <div className="workspace-run-sheet-row__time">
                                <time dateTime="2026-06-09T09:00:00-04:00">9:00 AM</time>
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-[var(--que-ink)]">
                                  Cut and Colour
                                </p>
                                <p className="mt-0.5 truncate text-sm text-[var(--que-ink-muted)]">
                                  Customer booking, 60 min, Amara
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="workspace-status workspace-status--info">
                                  Confirmed
                                </span>
                              </div>
                            </li>
                            <li className="workspace-run-sheet-row">
                              <div className="workspace-run-sheet-row__time">
                                <time dateTime="2026-06-09T10:00:00-04:00">10:00 AM</time>
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-[var(--que-ink)]">
                                  Massage
                                </p>
                                <p className="mt-0.5 truncate text-sm text-[var(--que-ink-muted)]">
                                  Customer booking, 45 min, Priya
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="workspace-status workspace-status--warning">
                                  Needs confirmation
                                </span>
                                <span className="workspace-run-sheet-row__action">
                                  Review booking
                                </span>
                              </div>
                            </li>
                          </ul>
                          <div className="mt-3 flex justify-end">
                            <span className="workspace-panel__link">
                              <ListChecks size={15} strokeWidth={2} aria-hidden="true" />
                              All bookings
                            </span>
                          </div>
                        </section>
                      </div>
                    </div>
                  </div>
                </div>
                <figcaption className="mkt-caption">Illustration with sample data.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section aria-label="How booking works at a glance">
          <div className="mkt-container">
            <div className="mkt-green-band">
              <p className="mkt-green-band__statement">
                Customers choose a service, find an available time, and book. Your team sees the day
                take shape.
              </p>
            </div>
          </div>
        </section>

        {/* The customer journey */}
        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-section-intro">
              <p className="mkt-eyebrow mkt-eyebrow--muted">The customer journey</p>
              <h2 className="mkt-section-head">A clearer way to make an appointment.</h2>
              <p className="mkt-lede">
                Give customers a direct path from choosing what they need to securing an available
                time.
              </p>
            </div>
            <div className="mkt-cards">
              <article className="mkt-card">
                <h3 className="mkt-card__title">Choose a service</h3>
                <p className="mkt-card__body">
                  Customers see the services your business makes available.
                </p>
              </article>
              <article className="mkt-card">
                <h3 className="mkt-card__title">Find a time</h3>
                <p className="mkt-card__body">
                  Availability helps customers choose a suitable appointment.
                </p>
              </article>
              <article className="mkt-card">
                <h3 className="mkt-card__title">Complete the booking</h3>
                <p className="mkt-card__body">
                  The booking becomes something your business can manage.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* The customer side: your booking page */}
        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <div className="mkt-tenant__head">
              <p className="mkt-eyebrow mkt-eyebrow--muted">Your booking page</p>
              <h2 className="mkt-section-head">Pages that read as your brand</h2>
              <p className="mkt-lede">
                Build booking pages in the page builder, without code, on your own domain.
              </p>
              <p className="mkt-lede">Clients book at any hour; the team delivers the service.</p>
            </div>
            <figure>
              <div
                className="mkt-slot mkt-slot--capture"
                data-slot="tenant-page"
                data-kind="product"
                data-alt="Capture of a sample studio booking page showing available services"
              >
                <picture>
                  <source
                    media="(max-width: 768px)"
                    srcSet="/marketing/tenant-booking-page-narrow.png"
                  />
                  <img
                    src="/marketing/tenant-booking-page.png"
                    alt="A sample studio's booking page, showing available services with durations and prices."
                    width={1320}
                    height={675}
                    loading="eager"
                  />
                </picture>
              </div>
              <figcaption className="mkt-caption">
                A sample booking page, captured from staging.
              </figcaption>
            </figure>
          </div>
        </section>

        {/* Correctness: one slot, one booking */}
        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-section-intro">
              <p className="mkt-eyebrow mkt-eyebrow--muted">Booking correctness</p>
              <h2 className="mkt-section-head">One slot. One booking.</h2>
            </div>
            <div className="mkt-cards mkt-cards--plain">
              <article className="mkt-card">
                <h3 className="mkt-card__title">One transaction</h3>
                <p className="mkt-card__body">
                  QUE checks availability and creates the booking in one transaction, so the same
                  slot cannot be booked twice.
                </p>
              </article>
              <article className="mkt-card">
                <h3 className="mkt-card__title">Cancelled slots return to the book</h3>
                <p className="mkt-card__body">
                  When a booking is cancelled, the slot is released and the cancellation is recorded
                  once.
                </p>
              </article>
              <article className="mkt-card">
                <h3 className="mkt-card__title">Busy time blocks availability</h3>
                <p className="mkt-card__body">
                  Connect Google or Outlook. Busy time blocks availability across all staff.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Operations: the work, visible */}
        <section className="mkt-section mkt-section--gap-narrow">
          <div className="mkt-container">
            <div className="mkt-section-intro">
              <p className="mkt-eyebrow mkt-eyebrow--muted">Manage the work behind the booking</p>
              <h2 className="mkt-section-head">Appointments are only the beginning of the work.</h2>
              <p className="mkt-lede">
                Manage the information and decisions that make appointments possible — and see the
                whole floor at a glance.
              </p>
            </div>
            <figure className="mkt-strip">
              <div
                className="mkt-slot mkt-slot--capture"
                data-slot="bookings-queue"
                data-kind="product"
                data-alt="Capture of the bookings queue showing awaiting confirmation, confirmed today, and no-shows to review"
              >
                <picture>
                  <source
                    media="(max-width: 768px)"
                    srcSet="/marketing/bookings-queue-narrow.png"
                  />
                  <img
                    src="/marketing/bookings-queue.png"
                    alt="The bookings queue, showing counts for awaiting confirmation, confirmed today, and no-shows to review."
                    width={1185}
                    height={190}
                    loading="eager"
                  />
                </picture>
              </div>
              <figcaption className="mkt-caption">
                The bookings queue, captured from staging with sample data.
              </figcaption>
            </figure>
            <div className="mkt-panels">
              <article className="mkt-panel">
                <h3 className="mkt-panel__title">Services</h3>
                <p className="mkt-panel__body">Set up the services customers can book.</p>
              </article>
              <article className="mkt-panel">
                <h3 className="mkt-panel__title">Availability &amp; scheduling</h3>
                <p className="mkt-panel__body">Manage when appointments can be made.</p>
              </article>
              <article className="mkt-panel">
                <h3 className="mkt-panel__title">Bookings &amp; customers</h3>
                <p className="mkt-panel__body">
                  Keep booking activity and customer details organised.
                </p>
              </article>
              <article className="mkt-panel">
                <h3 className="mkt-panel__title">Booking lifecycle</h3>
                <p className="mkt-panel__body">Manage confirmations, changes, and cancellations.</p>
              </article>
            </div>
          </div>
        </section>

        {/* Who it helps */}
        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-section-intro">
              <p className="mkt-eyebrow mkt-eyebrow--muted">Who it helps</p>
              <h2 className="mkt-section-head">Built for businesses that run on appointments.</h2>
              <p className="mkt-lede">
                QUE is relevant wherever customers need to reserve time for a service or
                consultation.
              </p>
            </div>
            <div className="mkt-audience">
              <figure className="mkt-audience__photo">
                <img
                  src="/marketing/que-audience-consultation.jpg"
                  alt="A consultant reviewing appointment details with two clients at a table."
                  width={604}
                  height={442}
                  loading="eager"
                />
              </figure>
              <div className="mkt-audience__list">
                <article className="mkt-card mkt-card--plain">
                  <h3 className="mkt-card__title">Consultants &amp; advisers</h3>
                  <p className="mkt-card__body">
                    Give clients a way to request and book consultation time.
                  </p>
                </article>
                <article className="mkt-card mkt-card--plain">
                  <h3 className="mkt-card__title">Studios &amp; service teams</h3>
                  <p className="mkt-card__body">
                    Organise bookable sessions and the availability behind them.
                  </p>
                </article>
                <article className="mkt-card mkt-card--plain">
                  <h3 className="mkt-card__title">Independent professionals</h3>
                  <p className="mkt-card__body">
                    Manage appointments without arranging every booking manually.
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <div className="mkt-section-intro mkt-pricing__intro">
              <p className="mkt-eyebrow mkt-eyebrow--muted">Pricing</p>
              <h2 className="mkt-pricing__head">No per-booking fees. One flat monthly rate.</h2>
              <p className="mkt-lede">
                Every plan starts with a 14-day free trial. No percentage take-rate on the customers
                you sourced yourself.
              </p>
            </div>
            <div className="mkt-plans-wrap">
              <table className="mkt-plans">
                <colgroup>
                  <col />
                  <col />
                  <col />
                  <col className="mkt-plans__action" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Plan</th>
                    <th scope="col">Price</th>
                    <th scope="col">For whom</th>
                    <th scope="col" className="mkt-plans__action">
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Solo</th>
                    <td>
                      <span className="mkt-plans__price">$29</span>{" "}
                      <span className="mkt-plans__per">/month</span>
                    </td>
                    <td>For independent professionals just starting out.</td>
                    <td className="mkt-plans__action">
                      <Link to="/pricing" className="mkt-btn mkt-btn-secondary">
                        See Plan
                      </Link>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Floor</th>
                    <td>
                      <span className="mkt-plans__price">$79</span>{" "}
                      <span className="mkt-plans__per">/month</span>
                    </td>
                    <td>For growing teams managing a busy floor.</td>
                    <td className="mkt-plans__action">
                      <Link to="/pricing" className="mkt-btn mkt-btn-secondary">
                        See Plan
                      </Link>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Multi-Location</th>
                    <td>
                      <span className="mkt-plans__price">$199</span>{" "}
                      <span className="mkt-plans__per">/month</span>
                    </td>
                    <td>For enterprises managing multiple storefronts.</td>
                    <td className="mkt-plans__action">
                      <Link to="/pricing" className="mkt-btn mkt-btn-secondary">
                        See Plan
                      </Link>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mkt-plans__all">
              <Link to="/pricing" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                See all plans
              </Link>
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="mkt-section mkt-section--gap-xwide">
          <div className="mkt-container">
            <p className="mkt-eyebrow mkt-eyebrow--muted mkt-faq__eyebrow">Questions</p>
            <h2 className="mkt-faq-head">Straight Answers</h2>
            <div className="mkt-faq-list">
              {[
                {
                  q: "Can I migrate my existing appointments?",
                  a: "Yes. Our support team can import appointments and client records from Calendly, Acuity, and others.",
                },
                {
                  q: "Are there per-booking fees?",
                  a: "No. You pay a flat monthly rate, plus standard Stripe processing fees when you collect payments.",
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

        {/* Close: lime band, the hero's action */}
        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Ready to make appointment booking easier?</h2>
            <p className="mkt-close__lede">
              Set up your services, connect a calendar, and take your first booking.
            </p>
            <div className="mkt-close__actions">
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

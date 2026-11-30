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
                <h1 className="mkt-hero__title">Know what the day needs.</h1>
                <p className="mkt-lede">
                  Booking, deposits, and reminders for salons, studios, and clinics.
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

        {/* The customer side: your booking page */}
        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <div className="mkt-tenant__head">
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
            <h2 className="mkt-section-head">One slot. One booking.</h2>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">One transaction</h3>
                <p className="mkt-ruled__body">
                  QUE checks availability and creates the booking in one transaction, so the same
                  slot cannot be booked twice.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Cancelled slots return to the book</h3>
                <p className="mkt-ruled__body">
                  When a booking is cancelled, the slot is released and the cancellation is recorded
                  once.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Busy time blocks availability</h3>
                <p className="mkt-ruled__body">
                  Connect Google or Outlook. Busy time blocks availability across all staff.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Operations: the work, visible */}
        <section className="mkt-section mkt-section--gap-narrow">
          <div className="mkt-container">
            <h2 className="mkt-section-head">See the whole floor</h2>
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
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Deposits at booking time</h3>
                <p className="mkt-ruled__body">
                  Require a flat fee or percentage deposit at booking, collected through Stripe
                  Checkout.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Reminders before the appointment</h3>
                <p className="mkt-ruled__body">
                  SMS and email reminders in scheduled waves, with consent respected.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">The queue, triaged</h3>
                <p className="mkt-ruled__body">
                  Awaiting confirmation, confirmed today, no-shows to review.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="mkt-section mkt-section--gap-wide">
          <div className="mkt-container">
            <h2 className="mkt-pricing__head">No per-booking fees. One flat monthly rate.</h2>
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

        {/* Close: the hero's action */}
        <section className="mkt-close">
          <div className="mkt-container">
            <p className="mkt-close__statement">
              Set up your services, connect a calendar, and take your first booking.
            </p>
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

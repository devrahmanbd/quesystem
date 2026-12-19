import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ChevronDown } from "lucide-react";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { isPlatformHost } from "@/lib/public-host";
import {
  BRAND_DESCRIPTION,
  buildWebSiteJsonLd,
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
} from "@/lib/public-seo";
import marketingCss from "../styles/marketing-v3.css?url";

const HOME_ORIGIN = "https://que.qubickle.com";

/** Visible homepage FAQ. The same list feeds the FAQPage structured
 *  data, so schema text always matches what a visitor can read. */
export const HOME_FAQS = [
  {
    q: "What is QUE, and who is it for?",
    a: "QUE is appointment booking and management software for salons, studios, clinics and other businesses that sell time. Customers book online from your booking page, and your team manages services, staff availability and bookings in one workspace. QUE is a product of Qubickle and is currently in beta.",
  },
  {
    q: "Can I move my existing appointments into QUE?",
    a: "Talk to us first. We do not offer a self-service import from other booking systems in the current release, and we will not promise a migration until we have looked at what you need to move and agreed how it will be done.",
  },
  {
    q: "Does QUE take a percentage of my bookings?",
    a: "No. QUE is a subscription, and we do not take a commission on customers you sourced yourself. Plan prices and limits are on the pricing page.",
  },
  {
    q: "Can my staff have their own logins?",
    a: "Yes. Owners, managers and staff members each sign in with their own account, and what each person can see and change depends on their role. The number of staff accounts depends on your plan.",
  },
  {
    q: "Can customers pay a deposit when they book?",
    a: "Not in the current release. Online payments and deposits are deferred, so bookings are made without card payment today. We will say so plainly here when that changes.",
  },
  {
    q: "Does QUE send SMS or WhatsApp reminders?",
    a: "Not in the current release. Booking confirmations and reminders are sent by email. SMS and WhatsApp messaging are not part of QUE today, so do not rely on QUE for text reminders yet.",
  },
];

const TenantHomeInline = lazy(() =>
  import("@/components/tenant-host-render").then((m) => ({
    default: m.TenantHomeInline,
  })),
);

export const Route = createFileRoute("/")({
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
    // SSR only: the client head re-run would otherwise append a
    // second copy of each block. Canonical/OG URLs always use the
    // production origin, including on preview deployments.
    const structuredData: Record<string, unknown>[] =
      typeof window === "undefined"
        ? [
            // Child head scripts replace root head scripts in TanStack,
            // so Organization + SoftwareApplication are declared here
            // explicitly alongside WebSite + FAQPage.
            buildOrganizationJsonLd({ baseUrl: HOME_ORIGIN, tagline: BRAND_DESCRIPTION }),
            buildSoftwareApplicationJsonLd({ baseUrl: HOME_ORIGIN, tagline: BRAND_DESCRIPTION }),
            buildWebSiteJsonLd({ baseUrl: HOME_ORIGIN, tagline: BRAND_DESCRIPTION }),
            buildFaqJsonLd(HOME_FAQS.map((f) => ({ question: f.q, answer: f.a }))),
          ]
        : [];
    return {
      meta: publicMetaFor("/", {
        keywords: keywordsFor("/"),
        title: "QUE — Appointment booking and management software",
        description:
          "QUE lets customers book appointments online and gives salons, studios and clinics one workspace to manage services, staff availability and bookings.",
      }),
      links: [
        canonicalLink("/"),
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
  return <MarketingHome loaderHost={loaderHost} />;
}

/** Homepage body, shared with the /landing preview alias. The alias
 *  cannot render HomeRoute directly: useLoaderData is bound to the
 *  "/" route and throws an invariant under /landing. */
export function MarketingHome({ loaderHost }: { loaderHost?: string }) {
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
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container">
            <div className="mkt-hero">
              <div className="mkt-hero__copy">
                <h1 className="mkt-hero__title">
                  Appointment booking software for salons, studios and clinics
                </h1>
                <p className="mkt-lede">
                  Customers book appointments online from your booking page. Your team manages
                  services, staff availability and every booking from one workspace, instead of
                  keeping the diary in messages, spreadsheets and separate calendars.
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
                    to="/features"
                    className="mkt-btn mkt-btn-secondary mkt-btn--hero mkt-btn--block-mobile"
                  >
                    See how QUE works
                  </Link>
                </div>
                <p className="mkt-body mkt-muted">
                  QUE is currently in beta. The core booking workflow is live, and this page
                  describes only what is available today.
                </p>
              </div>
              <figure className="mkt-hero__figure">
                <div className="mkt-slot mkt-slot--capture">
                  <picture>
                    <source
                      media="(max-width: 768px)"
                      srcSet="/marketing/capture-booking-narrow.webp"
                    />
                    <img
                      src="/marketing/capture-booking-services.webp"
                      alt="A sample salon booking page in QUE, listing services with durations and prices: haircut, colour, balayage, blowout, manicure and facial treatment."
                      width={1100}
                      height={1292}
                      loading="eager"
                    />
                  </picture>
                </div>
                <figcaption className="mkt-caption">
                  A sample salon booking page, captured from QUE. Sample business, services and
                  prices.
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">How a customer books an appointment</h2>
            <p className="mkt-lede mt-6">
              You publish a booking page for your business and share its link wherever customers
              already find you. The customer does the rest without calling the front desk.
            </p>
            <div className="mkt-flow">
              <div className="mkt-flow__step">
                <h3 className="mkt-flow__title">They choose a service</h3>
                <p className="mkt-flow__body">
                  Your page lists the services you have made bookable, with the duration and price
                  you set for each one. Services you do not want booked online stay off the page.
                </p>
              </div>
              <div className="mkt-flow__step">
                <h3 className="mkt-flow__title">They pick an available time</h3>
                <p className="mkt-flow__body">
                  QUE works out availability from your opening hours, each staff member&rsquo;s
                  schedule, the length of the service and any buffer time you add around it. Times
                  that are already booked, or blocked by a connected calendar, are not offered.
                </p>
              </div>
              <div className="mkt-flow__step">
                <h3 className="mkt-flow__title">The booking reaches your team</h3>
                <p className="mkt-flow__body">
                  The appointment appears in your workspace with the customer, service, staff member
                  and time attached. Depending on how you configure booking, it is either confirmed
                  straight away or held as pending until someone on your team accepts it.
                  Confirmation and reminder emails are sent to the customer.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-navy-band">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Managing the day in your workspace</h2>
            <p className="mkt-lede mt-6">
              The workspace is where the team runs the diary. It shows what is confirmed, what is
              still waiting for a decision, and what has changed, so nobody has to reconstruct the
              day from an inbox.
            </p>
            <figure className="mkt-strip">
              <div className="mkt-slot mkt-slot--capture">
                <picture>
                  <img
                    src="/marketing/capture-workspace-bookings.webp"
                    alt="The QUE bookings list for a sample salon day: twelve bookings across four staff, with confirmed, pending and cancelled appointments."
                    width={1600}
                    height={1120}
                    loading="lazy"
                  />
                </picture>
              </div>
              <figcaption className="mkt-caption">
                One day in the QUE workspace, captured with sample data: confirmed bookings, two
                awaiting confirmation, and one cancellation.
              </figcaption>
            </figure>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Pending, confirmed and changed bookings</h3>
                <p className="mkt-ruled__body">
                  New requests that need approval sit in a queue until a team member confirms or
                  declines them. Reschedules and cancellations update the same booking record, and a
                  cancelled appointment releases its time so another customer can book it. If you
                  keep a waitlist, a released slot can be offered to the next customer waiting for
                  it.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">No double bookings</h3>
                <p className="mkt-ruled__body">
                  QUE checks availability and creates the booking as one transaction. Two customers
                  cannot take the same slot, and time that is busy in a connected Google or Outlook
                  calendar blocks availability in QUE.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Customer records stay with the booking</h3>
                <p className="mkt-ruled__body">
                  Each booking is attached to a customer record, so the team can see who is coming,
                  what they booked and what happened on previous visits without searching through
                  messages.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-audience">
              <figure className="mkt-photo">
                <img
                  src="/marketing/photo-salon-desk.webp"
                  alt="A receptionist at the front desk of a salon as customers arrive."
                  width={960}
                  height={1239}
                  loading="lazy"
                />
              </figure>
              <div>
                <h2 className="mkt-section-head">Setting up takes an afternoon, not a project</h2>
                <div className="mkt-prose mt-6">
                  <p className="mkt-body">
                    Create your workspace, add the services customers can book with their durations
                    and prices, and invite the staff who deliver them. Set each person&rsquo;s
                    working hours, add your branch or branches, then publish your booking page and
                    share the link.
                  </p>
                  <p className="mkt-body">
                    Owners control services, prices, staff access and business settings. Managers
                    and reception staff work the diary for their branch, confirming requests and
                    handling changes. Staff members see their own schedule and the customers booked
                    with them. Each person signs in with their own account and sees only what their
                    role allows.
                  </p>
                  <p className="mkt-body">
                    <Link to="/features" className="mkt-link">
                      Read what each part of QUE does
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-green-band">
              <h2 className="mkt-section-head">What QUE does not do yet</h2>
              <p className="mkt-body mt-6">
                We would rather tell you now than after you sign up. Online payments and deposits
                are not available in the current release, so QUE does not collect card payments for
                bookings today. SMS and WhatsApp messages are also not part of the current release;
                customer confirmation and reminders go by email. If either of those is essential for
                your business today, talk to us before you rely on QUE for it.
              </p>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-pricing-panel">
              <div>
                <h2 className="mkt-section-head">Pricing</h2>
                <p className="mkt-body mt-6">
                  QUE is priced as a flat subscription for your business. We do not charge a
                  commission on bookings from customers you sourced yourself. Current plan names,
                  prices and limits are published on the pricing page, generated from the same plan
                  data our team uses to run QUE, so the figure you read there is the figure that
                  applies.
                </p>
                <p className="mt-6">
                  <Link to="/pricing" className="mkt-btn mkt-btn--lime mkt-btn--block-mobile">
                    See current plans and prices
                  </Link>
                </p>
              </div>
              <ul className="mkt-pricing-panel__points">
                <li>One subscription for the business, not a fee per booking.</li>
                <li>Plans differ in bookings, staff accounts, branches and customers.</li>
                <li>Options such as your own domain depend on the plan you choose.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-faq-head">Questions business owners ask us</h2>
            <div className="mkt-faq-list">
              {HOME_FAQS.map((faq) => (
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

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Set up your booking page</h2>
            <p className="mkt-close__lede">
              Add your services and staff, publish your page, and start taking bookings online.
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

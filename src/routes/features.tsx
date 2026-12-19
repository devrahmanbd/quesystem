import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { breadcrumbScripts, publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      keywords: keywordsFor("/features"),
      title: "Features — QUE appointment booking software",
      description:
        "How QUE handles services, staff availability, booking pages, confirmations, calendar connections and customer records, and what is not available yet.",
    }),
    links: [
      canonicalLink("/features"),
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
    scripts: breadcrumbScripts([
      ["Home", "/"],
      ["Features", "/features"],
    ]),
  }),
  component: FeaturesPage,
});

const SECTIONS: Array<{
  heading: string;
  intro: string;
  rows: Array<{ title: string; body: string }>;
}> = [
  {
    heading: "Taking bookings",
    intro:
      "Your booking page is where customers make appointments. You decide what appears on it and when people can book.",
    rows: [
      {
        title: "Services you control",
        body: "Add each service with its duration and price, and choose which staff members offer it. Only the services you publish can be booked online, so treatments that need a consultation first can stay off the page.",
      },
      {
        title: "A booking page in your name",
        body: "Publish a page for your business and share its link from your website, social profiles or messages. Depending on your plan, you can use your own domain and remove QUE branding. The page builder lets you arrange the page without writing code.",
      },
      {
        title: "Availability worked out for the customer",
        body: "Customers only see times that can actually be booked. QUE combines your opening hours, staff schedules, service duration and buffer time, and removes times that are already taken.",
      },
    ],
  },
  {
    heading: "Running the diary",
    intro:
      "Once bookings arrive, the workspace keeps the whole team working from the same diary.",
    rows: [
      {
        title: "Confirm or decline requests",
        body: "If you want to approve appointments before they are fixed, new bookings wait as pending until a team member confirms or declines them. If you prefer, bookings can be confirmed as soon as the customer makes them.",
      },
      {
        title: "Changes and cancellations",
        body: "Rescheduling and cancelling update the booking itself, so the diary never shows two versions of the same appointment. A cancelled slot is released and can be booked by someone else, or offered to a customer on your waitlist.",
      },
      {
        title: "Staff schedules and branches",
        body: "Each staff member has their own working hours and services, and businesses with more than one location can organise staff and bookings by branch. Managers see the diary for the branch they run.",
      },
      {
        title: "Buffer time between appointments",
        body: "Add padding before or after a service for setup and cleanup. Customers are never offered a start time that would run into that buffer.",
      },
    ],
  },
  {
    heading: "Customers and communication",
    intro: "Booking details and customer history stay together, and customers hear from you by email.",
    rows: [
      {
        title: "Customer records",
        body: "Every booking is attached to a customer record with their contact details and booking history. Staff can see the customers booked with them, and access to customer information follows each person's role.",
      },
      {
        title: "Confirmation and reminder emails",
        body: "Customers receive email confirmation when a booking is made or changed, and reminder email before the appointment. SMS and WhatsApp messaging are not part of the current release, so QUE does not send text messages today.",
      },
      {
        title: "Roles for owners, managers and staff",
        body: "Owners control business settings, services, prices and who has access. Managers and reception staff run the diary. Staff members work from their own schedule. Nobody needs to share a login.",
      },
    ],
  },
  {
    heading: "Calendar connections",
    intro:
      "If your team already keeps personal or work calendars, QUE can take that busy time into account.",
    rows: [
      {
        title: "Google Calendar and Outlook",
        body: "Connect Google Calendar or Microsoft Outlook so busy time blocks availability in QUE and booked appointments are reflected in the connected calendar. This is how a staff member's existing commitments stop customers booking over them.",
      },
    ],
  },
  {
    heading: "Payments and deposits",
    intro: "This is the part we are not selling you yet, because it is not ready.",
    rows: [
      {
        title: "Not available in the current release",
        body: "QUE does not collect online payments, deposits or card details for bookings today. Payment processing is deferred while we finish the core booking product, and checkout is switched off rather than left half working. If taking a deposit at booking time is essential for your business, QUE is not the right choice yet, and we would rather you know that before signing up.",
      },
    ],
  },
];

function FeaturesPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">What QUE does, task by task</h1>
            <p className="mkt-lede">
              QUE is appointment booking and management software for salons, studios and clinics.
              This page explains how the main parts work in practice, including the parts that are
              not available yet.
            </p>
            <div className="mkt-statement__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
              <Link to="/pricing" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                See pricing
              </Link>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-anchor">
              <figure>
                <div className="mkt-slot mkt-slot--capture">
                  <picture>
                    <source
                      media="(max-width: 768px)"
                      srcSet="/marketing/capture-booking-narrow.webp"
                    />
                    <img
                      src="/marketing/capture-booking-times.webp"
                      alt="Choosing a time on a sample salon booking page in QUE, with a calendar and the available appointment times for the chosen service and staff member."
                      width={1100}
                      height={1292}
                      loading="lazy"
                    />
                  </picture>
                </div>
                <figcaption className="mkt-caption">
                  Choosing a time on a sample salon booking page, captured from QUE with sample
                  data.
                </figcaption>
              </figure>
              <div>
                <h2 className="mkt-section-head">The page your customers book from</h2>
                <p className="mkt-body mt-6">
                  Customers see the services you publish, with the duration and price you set, and
                  the times that are genuinely available. Your team works from the same diary
                  behind that page, so what the customer books is what the front desk sees.
                </p>
                <p className="mt-6">
                  <Link to="/auth" search={{ mode: "signup" }} className="mkt-link">
                    Create your workspace and publish your page
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        {SECTIONS.map((section) => (
          <section key={section.heading} className="mkt-section">
            <div className="mkt-container">
              <h2 className="mkt-section-head">{section.heading}</h2>
              <p className="mkt-lede mt-6">{section.intro}</p>
              {section.heading === "Running the diary" ? (
                <figure className="mkt-strip">
                  <div className="mkt-slot mkt-slot--capture">
                    <img
                      src="/marketing/capture-workspace-calendar.webp"
                      alt="The QUE calendar for a sample salon day, with a column per staff member and confirmed, pending and cancelled appointments."
                      width={1600}
                      height={1325}
                      loading="lazy"
                    />
                  </div>
                  <figcaption className="mkt-caption">
                    A sample salon day in the QUE calendar, captured with sample data. Each column
                    is one staff member.
                  </figcaption>
                </figure>
              ) : null}
              <div className="mkt-ruled">
                {section.rows.map((row) => (
                  <div key={row.title} className="mkt-ruled__row">
                    <h3 className="mkt-ruled__title">{row.title}</h3>
                    <p className="mkt-ruled__body">{row.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">Try it with your own services</h2>
            <p className="mkt-close__lede">
              Create a workspace, add a service and a staff member, and see the booking page your
              customers would use.
            </p>
            <div className="mkt-close__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
              <Link to="/why-que" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                Why businesses choose QUE
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

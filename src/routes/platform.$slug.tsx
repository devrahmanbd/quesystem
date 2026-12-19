import { createFileRoute, notFound } from "@tanstack/react-router";
import { MarketingSolutionPage, type SolutionPageData } from "@/components/marketing-solution-page";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { keywordsFor } from "@/lib/seo-keywords";
import { siteStructuredDataScripts } from "@/lib/public-meta";
import marketingCss from "../styles/marketing-v3.css?url";

const PLATFORM_ORIGIN = "https://que.qubickle.com";

const PAGES: Record<string, SolutionPageData & { description: string }> = {
  "booking-engine": {
    title: "A booking engine built for real schedules",
    lede: "Availability computed from staff schedules, buffers, and calendar sync, with every booking created in one guarded transaction.",
    description: "Availability, buffers, and calendar sync in one booking engine.",
    rows: [
      {
        title: "Availability is computed",
        body: "Staff schedules, buffers, and busy blocks from Google and Outlook calendars decide what shows open. The calendar is the source of truth, not a list of guesses.",
      },
      {
        title: "One transaction per booking",
        body: "QUE checks availability and creates the booking in one transaction, guarded by an advisory lock, so the same slot cannot be booked twice.",
      },
      {
        title: "Buffers that hold",
        body: "Padding before or after appointments for setup and cleanup, per service. Buffers are part of the availability check, not an afterthought.",
      },
      {
        title: "Cancellations that release cleanly",
        body: "A cancellation is recorded once, with a version check, and the slot returns to the book. The calendar stays honest after every change.",
      },
    ],
    faqs: [
      {
        q: "How does QUE prevent double bookings?",
        a: "Availability and booking creation happen in one database transaction, guarded by an advisory lock on the slot. Two requests for the same slot cannot both succeed.",
      },
      {
        q: "Which calendars sync with QUE?",
        a: "Google Calendar and Outlook. Busy time on a connected calendar blocks availability across all staff.",
      },
      {
        q: "What happens when a booking is cancelled?",
        a: "The cancellation is recorded once and the slot is released, so it returns to the book and can be booked again.",
      },
    ],
    closeHead: "Create your workspace",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  payments: {
    title: "Prices and payment in the current release",
    lede: "Customers see the price of each service when they book. QUE does not collect online payments or deposits in the current release.",
    description:
      "How service prices work in QUE, and what payment capability is not available yet.",
    rows: [
      {
        title: "Prices customers can see",
        body: "Each service carries the price you set, shown on your booking page before the customer chooses a time.",
      },
      {
        title: "No card payment at booking",
        body: "Bookings are made without card payment today. QUE does not collect or store card details for appointments in the current release.",
      },
      {
        title: "Payment stays with your business",
        body: "You take payment the way you do today, in person or through your existing arrangements, while QUE manages the appointment itself.",
      },
      {
        title: "No commission on your bookings",
        body: "QUE is a flat subscription. We do not take a percentage of bookings from customers you sourced yourself.",
      },
    ],
    faqs: [
      {
        q: "Can customers pay a deposit when they book?",
        a: "Not in the current release. Online payments and deposits are deferred, and we will update this page when that changes.",
      },
      {
        q: "Are there per-booking fees?",
        a: "No. QUE is priced as a subscription for your business. Current plans and limits are on the pricing page.",
      },
      {
        q: "What happens when a customer cancels?",
        a: "The booking is cancelled and its time is released, so another customer can book it or it can be offered to your waitlist.",
      },
    ],
    closeHead: "Create your workspace",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  analytics: {
    title: "Booking reports for owners",
    lede: "Owners can review booking activity across the business. QUE reports booking counts, not invented revenue figures.",
    description: "Booking activity reporting for appointment businesses.",
    rows: [
      {
        title: "Today in the workspace",
        body: "The workspace shows confirmed bookings, requests waiting for a decision, and changes that need attention.",
      },
      {
        title: "Booking counts",
        body: "Reports are based on bookings recorded in QUE. Because QUE does not process payments in the current release, it does not present booking value as collected revenue.",
      },
      {
        title: "Across branches",
        body: "Businesses with more than one branch can review booking activity for the whole business, subject to plan limits.",
      },
      {
        title: "Staff schedules",
        body: "Owners and managers control staff schedules and availability, and connected calendar busy time blocks booking.",
      },
    ],
    faqs: [
      {
        q: "What reports does QUE include?",
        a: "Booking activity reporting for owners, based on appointments recorded in QUE.",
      },
      {
        q: "Who can see business reporting?",
        a: "Reporting is for owners. Staff and reception see the bookings and customer information their role allows.",
      },
      {
        q: "Where are plan limits published?",
        a: "On the pricing page, which is generated from the current plan data.",
      },
    ],
    closeHead: "Create your workspace",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  integrations: {
    title: "Calendar connections",
    lede: "Connect Google Calendar or Outlook so existing commitments block availability in QUE.",
    description: "QUE calendar connections: Google Calendar and Outlook.",
    rows: [
      {
        title: "Email confirmation and reminders",
        body: "Customers receive confirmation and reminder emails. SMS and WhatsApp messaging are not part of the current release.",
      },
      {
        title: "Google Calendar",
        body: "Calendar sync with Google Calendar. Busy time blocks availability across all staff.",
      },
      {
        title: "Outlook",
        body: "Calendar sync with Outlook. Busy time blocks availability across all staff.",
      },
      {
        title: "Payments are not connected yet",
        body: "Online payments and deposits are deferred in the current release, so there is no payment provider to connect today.",
      },
      {
        title: "Video meetings",
        body: "QUE does not create Zoom, Google Meet or Teams links for appointments in the current release.",
      },
    ],
    faqs: [
      {
        q: "Which calendars sync with QUE?",
        a: "Google Calendar and Outlook. Busy time on a connected calendar blocks availability across all staff.",
      },
      {
        q: "Does QUE create video meeting links?",
        a: "No. If an appointment is remote, share your meeting link with the customer through your usual channel.",
      },
      {
        q: "Can I connect a payment provider?",
        a: "Not in the current release. Payment processing is deferred while we finish the core booking product.",
      },
    ],
    closeHead: "Create your workspace",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
};

function PlatformPage() {
  const page = Route.useLoaderData();
  return <MarketingSolutionPage page={page} />;
}

export const Route = createFileRoute("/platform/$slug")({
  loader: ({ params }) => {
    const page = PAGES[params.slug];
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData)
      return {
        meta: [{ title: "Not found — QUE" }],
        links: [
          {
            rel: "stylesheet",
            href: marketingCss,
            media: "print",
            fetchPriority: "high",
            "data-que-deferred-css": "true",
          },
        ],
      };
    const url = `${PLATFORM_ORIGIN}/platform/${params.slug}`;
    const keywords = keywordsFor(`/platform/${params.slug}`).join(", ");
    return {
      meta: [
        { title: `${loaderData.title} — QUE` },
        { name: "description", content: loaderData.description },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: `${loaderData.title} — QUE` },
        { property: "og:description", content: loaderData.description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: `${PLATFORM_ORIGIN}/og-preview.jpg` },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        {
          property: "og:image:alt",
          content: "QUE — appointment booking software for salons, studios and clinics",
        },
        { name: "robots", content: "index, follow, noarchive" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${loaderData.title} — QUE` },
        { name: "twitter:description", content: loaderData.description },
        { name: "twitter:image", content: `${PLATFORM_ORIGIN}/og-preview.jpg` },
      ],
      links: [
        { rel: "canonical", href: url },
        {
          rel: "stylesheet",
          href: marketingCss,
          media: "print",
          fetchPriority: "high",
          "data-que-deferred-css": "true",
        },
      ],
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              ...siteStructuredDataScripts(),
              {
                type: "application/ld+json" as const,
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: loaderData.faqs.map((faq) => ({
                    "@type": "Question",
                    name: faq.q,
                    acceptedAnswer: { "@type": "Answer", text: faq.a },
                  })),
                }),
              },
            ],
    };
  },
  notFoundComponent: () => (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">Page not found</h1>
            <div>
              <Link to="/" className="mkt-btn mkt-btn-secondary">
                Back home
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">Something went wrong</h1>
            <p className="mkt-body">{error.message}</p>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  ),
  component: PlatformPage,
});

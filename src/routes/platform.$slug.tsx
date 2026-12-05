import { createFileRoute, notFound } from "@tanstack/react-router";
import { MarketingSolutionPage, type SolutionPageData } from "@/components/marketing-solution-page";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { keywordsFor } from "@/lib/seo-keywords";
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
    closeHead: "Try QUE on your own floor",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  payments: {
    title: "Deposits and payments through Stripe",
    lede: "Deposits at booking time, collected through Stripe Checkout. Invoices with payment links, sent from the dashboard.",
    description: "Stripe deposits, checkout, and invoicing for appointment businesses.",
    rows: [
      {
        title: "Deposits at booking time",
        body: "Require a flat fee or percentage deposit to secure an appointment slot. The deposit is collected through Stripe Checkout when the booking is made.",
      },
      {
        title: "Secure card capture",
        body: "Card details are captured through Stripe Checkout when the deposit is paid. QUE never sees or stores the card itself.",
      },
      {
        title: "Invoicing from the dashboard",
        body: "Send professional invoices with payment links directly from the dashboard, for the work that happens off the booking page.",
      },
      {
        title: "Refunds, recorded",
        body: "When Stripe reports a refund, QUE records it against the booking. The record and the money stay in step.",
      },
    ],
    faqs: [
      {
        q: "How are deposits collected?",
        a: "Through Stripe Checkout, at booking time. You set a flat fee or a percentage per service.",
      },
      {
        q: "Are there per-booking fees?",
        a: "No. QUE charges a flat monthly rate. If you use Stripe for payments, you pay their standard processing fees directly to them.",
      },
      {
        q: "What happens to a deposit on cancellation?",
        a: "Refunds are recorded when Stripe reports them.",
      },
    ],
    closeHead: "Try QUE on your own floor",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  analytics: {
    title: "Reporting for the whole floor",
    lede: "The workline for the day, and reports for the month. Advanced analytics on the Multi-Location plan, with financial data private to owners.",
    description: "Workline visibility, revenue reports, and analytics for appointment businesses.",
    rows: [
      {
        title: "The day, at a glance",
        body: "The workline shows now, next, and at-risk appointments in one view, with the status of every booking on the day.",
      },
      {
        title: "Revenue reports",
        body: "Owners see revenue reports and staff schedule controls, with financial data private to owners under role-based access.",
      },
      {
        title: "Advanced analytics",
        body: "Advanced analytics on the Multi-Location plan, covering the whole business across every storefront on the account.",
      },
      {
        title: "Staff schedules, controlled",
        body: "Owners control staff schedules and availability, with personal calendar views and blocked personal time for staff.",
      },
    ],
    faqs: [
      {
        q: "What reports does QUE include?",
        a: "Revenue reports and staff schedule controls for owners, and advanced analytics on the Multi-Location plan.",
      },
      {
        q: "Can owners restrict financial data?",
        a: "Yes. Role-based access keeps financial data private to owners, while staff and reception see only what their role allows.",
      },
      {
        q: "Which plan includes advanced analytics?",
        a: "Multi-Location, at $199 per month, with multi-storefront support, API access, and priority support.",
      },
    ],
    closeHead: "Try QUE on your own floor",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  integrations: {
    title: "Connect the tools you already use",
    lede: "Stripe, Google Calendar, Outlook, Zoom, and Google Meet. Calendar sync, payments, and video meetings from one floor.",
    description: "QUE integrations: Stripe, Google Calendar, Outlook, Zoom, and Google Meet.",
    rows: [
      {
        title: "Stripe",
        body: "Deposits and payments through Stripe Checkout, with invoices and payment links from the dashboard.",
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
        title: "Zoom",
        body: "Video meetings for remote appointments, attached to the booking once Zoom is connected.",
      },
      {
        title: "Google Meet",
        body: "Video meetings for remote appointments, attached to the booking once Google Meet is connected.",
      },
    ],
    faqs: [
      {
        q: "Which calendars sync with QUE?",
        a: "Google Calendar and Outlook. Busy time on a connected calendar blocks availability across all staff.",
      },
      {
        q: "How do video meetings work?",
        a: "Zoom and Google Meet meetings attach to the booking once connected, so remote appointments carry their meeting link with them.",
      },
      {
        q: "Can I connect Stripe?",
        a: "Yes. Stripe connects for deposits and payments through Checkout, with invoicing from the dashboard.",
      },
    ],
    closeHead: "Try QUE on your own floor",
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

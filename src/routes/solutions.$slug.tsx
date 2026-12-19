import { createFileRoute, notFound } from "@tanstack/react-router";
import { MarketingSolutionPage, type SolutionPageData } from "@/components/marketing-solution-page";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { keywordsFor } from "@/lib/seo-keywords";
import { siteStructuredDataScripts } from "@/lib/public-meta";
import marketingCss from "../styles/marketing-v3.css?url";

const SOLUTIONS_ORIGIN = "https://que.qubickle.com";

const PAGES: Record<string, SolutionPageData & { description: string; breadcrumb: string }> = {
  "clinics-medspas": {
    title: "Booking software for clinics and medspas",
    lede: "Online booking and a shared diary for clinics, medspas and aesthetic practices, with email confirmation and reminders.",
    description:
      "Booking, confirmations and reminders for clinics, medspas and aesthetic practices.",
    breadcrumb: "Clinics & MedSpas",
    rows: [
      {
        title: "Prices shown before booking",
        body: "Customers see the price and duration of each treatment before they book. QUE does not collect deposits in the current release.",
      },
      {
        title: "Reminders that respect consent",
        body: "Customers receive confirmation and reminder emails before the appointment. SMS and WhatsApp messaging are not part of the current release.",
      },
      {
        title: "Buffers between appointments",
        body: "Add padding before or after appointments for setup and cleanup, per service. Back-to-back never means burned out.",
      },
      {
        title: "One calendar per provider",
        body: "Staff schedules, Google and Outlook sync, and every booking created in one guarded transaction, so the same slot cannot be booked twice.",
      },
    ],
    faqs: [
      {
        q: "Can patients book for themselves?",
        a: "Yes. Booking pages are built in the page builder, without writing code, and can be hosted on your own domain.",
      },
      {
        q: "Do reminders go out automatically?",
        a: "Confirmation and reminder emails are sent to the customer. Text messaging is not available in the current release.",
      },
      {
        q: "What happens when an appointment is cancelled?",
        a: "The cancellation is recorded once and the slot is released, so it returns to the book and can be booked again.",
      },
    ],
    closeHead: "Try QUE on your own floor",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  "studios-salons": {
    title: "For studios that sell time and craft",
    lede: "One diary for sessions, staff schedules and the front desk, with email confirmation and reminders for customers.",
    description:
      "Booking, confirmations and reminders for salons, fitness studios and creative spaces.",
    breadcrumb: "Studios & Salons",
    rows: [
      {
        title: "The floor in one view",
        body: "The workline shows now, next, and at-risk appointments in one view, with the status of every booking on the day.",
      },
      {
        title: "Waitlist for released slots",
        body: "When a customer cancels, the time is released and can be offered to someone on your waitlist.",
      },
      {
        title: "Pages that read as your brand",
        body: "Build booking pages in the page builder, without writing code, and host them on your own domain.",
      },
      {
        title: "Roles for the team",
        body: "Control who sees what. Owners, staff, and reception see only what their role allows, and financial data stays private to owners.",
      },
    ],
    faqs: [
      {
        q: "Can staff manage their own schedules?",
        a: "Staff get a personal calendar view, client intake notes, and the ability to block personal time.",
      },
      {
        q: "Can clients rebook themselves?",
        a: "Yes. Clients book for themselves on your booking page, at any hour, without calling the front desk.",
      },
      {
        q: "Does QUE handle more than one location?",
        a: "The Multi-Location plan covers multiple storefronts on one account, with advanced analytics and API access.",
      },
    ],
    closeHead: "Try QUE on your own floor",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  "multi-location-teams": {
    title: "One platform, every location",
    lede: "One account across every storefront, with reporting that covers the whole business. The Multi-Location plan, built for teams that outgrew one calendar.",
    description: "Multi-location booking, shared services, and reporting across storefronts.",
    breadcrumb: "Multi-Location Teams",
    rows: [
      {
        title: "One account, every storefront",
        body: "Multi-storefront support on one account, with reporting that covers the whole business from a single dashboard.",
      },
      {
        title: "Reporting across the business",
        body: "Advanced analytics on the Multi-Location plan, with revenue reports and staff schedule controls for owners.",
      },
      {
        title: "Roles for every level",
        body: "Role-based access for owners, staff, and reception. Financial data stays private to owners, at every location.",
      },
      {
        title: "One calendar per location",
        body: "Staff schedules and availability per storefront, with Google and Outlook sync, and every booking guarded against double booking.",
      },
    ],
    faqs: [
      {
        q: "Which plan covers multiple locations?",
        a: "Multi-Location, at $199 per month, with multi-storefront support, advanced analytics, API access, and priority support.",
      },
      {
        q: "Can each location have its own booking page?",
        a: "Booking pages are built in the page builder and can be hosted on your own domain.",
      },
      {
        q: "Who do we talk to about a larger rollout?",
        a: "Write to us through the contact page and choose the sales route. Tell us how many locations you run and how your team is shaped.",
      },
    ],
    closeHead: "Try QUE on your own floor",
    closeLabel: "Create your workspace",
    closeTo: "/auth",
  },
  enterprise: {
    title: "Enterprise without the enterprise drag",
    lede: "Role-based access, reporting, and API access for larger teams. The same calm product, on the Multi-Location plan.",
    description: "Role-based access, reporting, and API access for larger teams on QUE.",
    breadcrumb: "Enterprise",
    rows: [
      {
        title: "Roles and access",
        body: "Role-based access for owners, staff, and reception, with financial data private to owners. Control who sees what, at every level.",
      },
      {
        title: "Reporting for the business",
        body: "Advanced analytics, revenue reports, and staff schedule controls for owners, across every storefront on the account.",
      },
      {
        title: "API access and webhooks",
        body: "API access and webhooks on the Multi-Location plan, for teams that connect QUE to the rest of their operation.",
      },
      {
        title: "Your brand, your domain",
        body: "Booking pages built in the page builder, hosted on your own custom domain, reading as your brand throughout.",
      },
    ],
    faqs: [
      {
        q: "Which plan covers larger teams?",
        a: "Multi-Location, at $199 per month. For a larger rollout, write to us through the contact page and choose the sales route.",
      },
      {
        q: "Can we control who sees financial data?",
        a: "Yes. Role-based access keeps financial data private to owners, while staff and reception see only what their role allows.",
      },
      {
        q: "How do we start an evaluation?",
        a: "Write to us through the contact page and choose the sales route. Tell us about your team, your locations, and what you need to see.",
      },
    ],
    closeHead: "Talk to us about your team",
    closeLabel: "Contact sales",
    closeTo: "/contact",
  },
};

function SolutionPage() {
  const page = Route.useLoaderData();
  return <MarketingSolutionPage page={page} />;
}

export const Route = createFileRoute("/solutions/$slug")({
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
    const url = `${SOLUTIONS_ORIGIN}/solutions/${params.slug}`;
    const keywords = keywordsFor(`/solutions/${params.slug}`).join(", ");
    return {
      meta: [
        { title: `${loaderData.title} — QUE` },
        { name: "description", content: loaderData.description },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: `${loaderData.title} — QUE` },
        { property: "og:description", content: loaderData.description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: `${SOLUTIONS_ORIGIN}/og-preview.jpg` },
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
        { name: "twitter:image", content: `${SOLUTIONS_ORIGIN}/og-preview.jpg` },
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
      // Breadcrumb + FAQ structured data. SSR-only guard: the client-side
      // head re-run would otherwise append a second copy of each block.
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              ...siteStructuredDataScripts(),
              {
                type: "application/ld+json" as const,
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    {
                      "@type": "ListItem",
                      position: 1,
                      name: "Home",
                      item: `${SOLUTIONS_ORIGIN}/`,
                    },
                    {
                      "@type": "ListItem",
                      position: 2,
                      name: "Solutions",
                      item: `${SOLUTIONS_ORIGIN}/solutions`,
                    },
                    { "@type": "ListItem", position: 3, name: loaderData.breadcrumb, item: url },
                  ],
                }),
              },
              {
                type: "application/ld+json" as const,
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: loaderData.faqs.map((f) => ({
                    "@type": "Question",
                    name: f.q,
                    acceptedAnswer: { "@type": "Answer", text: f.a },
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
  component: SolutionPage,
});

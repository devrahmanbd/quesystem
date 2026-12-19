import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import marketingCss from "../styles/marketing-v3.css?url";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export const Route = createFileRoute("/support")({
  // Phase 3.4: governed meta block from the public-seo contract;
  head: () => ({
    links: [canonicalLink("/support"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/support", {
      keywords: keywordsFor("/support"),
      title: "Support — get help with QUE",
      description:
        "Get help with QUE in beta: documentation, the contact form, and platform status.",
    }),
  }),
  component: SupportPage,
});

const channels = [
  {
    t: "Documentation",
    d: "Setup guides for services, staff, availability, and bookings.",
    href: "/docs",
    cta: "Browse docs",
  },
  {
    t: "Contact",
    d: "Send a support, sales, or security message through the contact form.",
    href: "/contact",
    cta: "Open contact form",
  },
  {
    t: "Status",
    d: "Current platform health check. Per-subsystem history is not published.",
    href: "/status",
    cta: "View status",
  },
  {
    t: "Help form",
    d: "Account recovery, billing, and technical help requests.",
    href: "/help",
    cta: "Request help",
  },
];

const faqs = [
  {
    q: "How fast do you reply?",
    a: "QUE is in beta and support is handled by a small team. We do not publish a response-time guarantee; use the contact or help form and include your business name and what you were doing.",
  },
  {
    q: "Do you offer onboarding or migration?",
    a: "Setup is self-serve: create services, add staff and availability, then publish your booking page. Automated import from other booking tools is not available in beta.",
  },
  {
    q: "What languages does the booking page support?",
    a: "The customer booking flow is available in English, Spanish, French, and German. The business workspace is in English.",
  },
  {
    q: "Can I move my data out?",
    a: "Some workspace lists (such as reports and leads) can be exported to CSV. A full workspace export is not available in beta; contact us if you need your data.",
  },
  {
    q: "Does QUE send SMS or WhatsApp reminders?",
    a: "Not in beta v1. Email is the notification channel that can be enabled; SMS, WhatsApp, Telegram, and Discord are off and planned for beta v2.",
  },
  {
    q: "Can QUE take deposits or card payments?",
    a: "Not yet. Payments and deposits are deferred in beta, so bookings are taken without charging the customer through QUE.",
  },
];

function SupportPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="border-b border-hairline">
          <div className="mx-auto max-w-4xl px-6 pt-24 pb-16 lg:px-8">
            <p className="text-sm font-medium text-ink-muted">Support</p>
            <h1 className="mt-4 font-display text-5xl font-bold tracking-tight text-ink">
              Help with QUE, honestly scoped.
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-ink-muted">
              QUE is in beta. Documentation covers setup; for anything else, use the contact or help
              form.
            </p>
          </div>
        </section>

        <section className="border-b border-hairline">
          <div className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
            <div className="grid gap-6 md:grid-cols-2">
              {channels.map((c) => (
                <div key={c.t} className="rounded-2xl border border-hairline bg-surface-1 p-6">
                  <h2 className="font-display text-lg font-semibold text-ink">{c.t}</h2>
                  <p className="mt-2 text-sm text-ink-muted">{c.d}</p>
                  {c.href.startsWith("/") ? (
                    <Link
                      to={c.href}
                      className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
                    >
                      {c.cta} →
                    </Link>
                  ) : (
                    <a
                      href={c.href}
                      className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
                    >
                      {c.cta} →
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
            <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
              Frequent questions
            </h2>
            <dl className="mt-10 divide-y divide-hairline border-t border-hairline">
              {faqs.map((f) => (
                <div key={f.q} className="py-6">
                  <dt className="font-display text-lg font-semibold text-ink">{f.q}</dt>
                  <dd className="mt-2 text-sm text-ink-muted">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}

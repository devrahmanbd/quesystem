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
        "Get help with QUE: account recovery, billing and technical questions, documentation, and how to contact the team.",
    }),
  }),
  component: SupportPage,
});

const channels = [
  {
    t: "Documentation",
    d: "Setup guides, API reference, recipes.",
    href: "/docs",
    cta: "Browse docs",
  },
  {
    t: "Email support",
    d: "Replies within one business day on every plan.",
    href: "mailto:help@que.app",
    cta: "help@que.app",
  },
  {
    t: "Status & incidents",
    d: "Live platform health and history.",
    href: "/status",
    cta: "View status",
  },
  {
    t: "Enterprise success",
    d: "Named engineer, private channel, QBRs.",
    href: "/contact",
    cta: "Talk to sales",
  },
];

const faqs = [
  {
    q: "How fast do you reply?",
    a: "Within one business day for all plans. Enterprise gets a 4-hour first response and a named success engineer.",
  },
  {
    q: "Do you offer onboarding?",
    a: "Yes — self-serve for everyone, white-glove migration for Team and Enterprise, including data import from Calendly, Acuity, Mindbody and Square Appointments.",
  },
  {
    q: "What languages do you support?",
    a: "English, Spanish, French, German, Portuguese and Hindi. Customer-facing booking pages support 20+ locales.",
  },
  {
    q: "Can I move my data out?",
    a: "Always. One-click CSV export for every table. JSON export and S3-compatible backup on Team and Enterprise.",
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
              We answer. Quickly.
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-ink-muted">
              Real humans, on every plan. Choose the channel that fits the moment.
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

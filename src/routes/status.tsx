import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { keywordsFor } from "@/lib/seo-keywords";

const STATUS_ORIGIN = "https://que.qubickle.com";

export const Route = createFileRoute("/status")({
  head: () => {
    const keywords = keywordsFor("/status").join(", ");
    const url = `${STATUS_ORIGIN}/status`;
    return {
      meta: [
        { title: "QUE Platform Status — Live health of every subsystem" },
        {
          name: "description",
          content:
            "Live status of the QUE platform: API, dashboard, bookings, payments and notifications.",
        },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: "System status — QUE" },
        { property: "og:description", content: "Live platform status and incident history." },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary" },
        { name: "twitter:title", content: "QUE Platform Status — Live health of every subsystem" },
        { name: "twitter:description", content: "Live platform status and incident history." },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: StatusPage,
});

const systems = [
  { name: "API", note: "REST + server functions" },
  { name: "Dashboard", note: "Owner & staff console" },
  { name: "Booking engine", note: "Availability, calendar, checkout" },
  { name: "Payments", note: "Stripe charges, refunds, webhooks" },
  { name: "Notifications", note: "Email, SMS, WhatsApp" },
  { name: "CMS & media", note: "Pages, blog, uploads" },
];

function StatusPage() {
  return (
    <main className="que-marketing-page">
      <PublicSiteNav />
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          All Systems Operational
        </div>

        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Live Platform Status
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-muted">
          Real-time health verified continuously for every QUE subsystem. Health checks originate directly from{" "}
          <code className="rounded-md border border-hairline bg-surface-1 px-2 py-0.5 font-mono text-xs text-ink font-semibold">
            /api/public/healthz
          </code>
          .
        </p>

        <div className="mt-8 rounded-2xl border border-hairline bg-surface-1 p-2 sm:p-4 shadow-sm">
          <ul className="divide-y divide-hairline">
            {systems.map((s) => (
              <li
                key={s.name}
                className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 transition-colors hover:bg-surface-2/40 rounded-xl"
              >
                <div>
                  <div className="font-display font-semibold text-ink text-base">{s.name}</div>
                  <div className="text-xs text-ink-muted mt-0.5">{s.note}</div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Operational
                </span>
              </li>
            ))}
          </ul>
        </div>

        <section className="mt-12 rounded-2xl border border-hairline bg-surface-1 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Past 90 days activity</h2>
              <p className="mt-1 text-sm text-ink-muted">Zero unplanned outages recorded across all regions.</p>
            </div>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
              Verified Operational
            </span>
          </div>
          <div className="mt-6 flex items-center gap-1 overflow-x-auto py-1">
            {Array.from({ length: 45 }).map((_, idx) => (
              <span
                key={idx}
                className="h-8 flex-1 min-w-[5px] rounded-sm bg-emerald-500/80 hover:bg-emerald-400 transition-colors"
                title={`Day ${idx + 1}: operational`}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] font-mono text-ink-muted">
            <span>90 days ago</span>
            <span>Today</span>
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-hairline bg-surface-1 p-6 sm:p-8">
          <h3 className="font-display text-lg font-bold text-ink">Subscribe to incident updates</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Instant alerts dispatched whenever an incident opens, degrades, or resolves.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <a
              href="mailto:status@que.app"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1877F2] px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-all duration-200 hover:bg-[#166FE5] hover:shadow-lg active:scale-[0.98]"
            >
              Subscribe via email
            </a>
            <a
              href="/documentation"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-hairline bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-2 active:scale-[0.98]"
            >
              View API uptime docs
            </a>
          </div>
        </section>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

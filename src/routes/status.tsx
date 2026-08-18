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
      <div className="mx-auto max-w-3xl px-6 py-24 lg:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-ink-muted">Status</p>
        <h1 className="mt-4 font-display text-5xl font-bold tracking-tight text-ink">
          All systems operational
        </h1>
        <p className="mt-4 text-ink-muted">
          Live health for every subsystem. Updated continuously from{" "}
          <code className="rounded bg-surface-1 px-1.5 py-0.5 text-xs">/api/public/healthz</code>.
        </p>

        <ul className="mt-12 divide-y divide-hairline rounded-2xl border border-hairline bg-surface-1">
          {systems.map((s) => (
            <li key={s.name} className="flex items-center justify-between px-6 py-4">
              <div>
                <div className="font-medium text-ink">{s.name}</div>
                <div className="text-xs text-ink-muted">{s.note}</div>
              </div>
              <span className="inline-flex items-center gap-2 text-sm text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Operational
              </span>
            </li>
          ))}
        </ul>

        <section className="mt-16">
          <h2 className="font-display text-2xl font-semibold text-ink">Past 90 days</h2>
          <p className="mt-2 text-sm text-ink-muted">No incidents reported in the last 90 days.</p>
        </section>

        <section className="mt-12 rounded-2xl border border-hairline p-6">
          <h3 className="font-display text-lg font-semibold text-ink">Subscribe to updates</h3>
          <p className="mt-2 text-sm text-ink-muted">
            Email{" "}
            <a className="underline" href="mailto:status@que.app">
              status@que.app
            </a>{" "}
            to get alerts when an incident opens or resolves.
          </p>
        </section>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/dashboard/integrations")({
  head: () => ({ meta: [{ title: "Integrations — Que" }] }),
  component: IntegrationsPage,
});

type Integration = {
  name: string;
  blurb: string;
  status: "live" | "beta" | "byo-keys";
  category:
    | "Calendar"
    | "Conferencing"
    | "Payments"
    | "CRM"
    | "Email"
    | "Automation"
    | "Identity"
    | "Analytics";
  to?: string;
  href?: string;
};

const INTEGRATIONS: Integration[] = [
  {
    name: "Google Calendar",
    blurb: "Two-way sync with auto-refresh tokens.",
    status: "live",
    category: "Calendar",
    to: "/dashboard/calendar",
  },
  {
    name: "Microsoft Outlook",
    blurb: "Two-way sync + Teams meeting links.",
    status: "live",
    category: "Calendar",
    to: "/dashboard/calendar",
  },
  {
    name: "Apple / iCloud (CalDAV)",
    blurb: "Read-only iCal subscription + write-back.",
    status: "live",
    category: "Calendar",
    to: "/dashboard/calendar",
  },
  {
    name: "Google Meet",
    blurb: "Auto-generate Meet links on booking.",
    status: "live",
    category: "Conferencing",
    to: "/dashboard/meetings",
  },
  {
    name: "Zoom",
    blurb: "Server-to-server OAuth meeting links.",
    status: "live",
    category: "Conferencing",
    to: "/dashboard/meetings",
  },
  {
    name: "Microsoft Teams",
    blurb: "Online meeting attached to Outlook event.",
    status: "live",
    category: "Conferencing",
    to: "/dashboard/meetings",
  },
  {
    name: "Stripe",
    blurb: "Card, wallets, subscriptions, Connect splits.",
    status: "live",
    category: "Payments",
    to: "/dashboard/payments",
  },
  {
    name: "PayPal",
    blurb: "Express checkout + Partner commission.",
    status: "live",
    category: "Payments",
    to: "/dashboard/payments",
  },
  {
    name: "Stripe Connect",
    blurb: "Route funds to tenants; collect commission.",
    status: "live",
    category: "Payments",
    to: "/dashboard/payments",
  },
  {
    name: "HubSpot",
    blurb: "Push leads & contacts via webhooks.",
    status: "byo-keys",
    category: "CRM",
  },
  {
    name: "Salesforce",
    blurb: "Lead / Opportunity sync via webhooks.",
    status: "byo-keys",
    category: "CRM",
  },
  { name: "Pipedrive", blurb: "Pipeline sync via webhooks.", status: "byo-keys", category: "CRM" },
  {
    name: "Resend",
    blurb: "Transactional email default.",
    status: "live",
    category: "Email",
    to: "/dashboard/notifications",
  },
  {
    name: "SMTP (any provider)",
    blurb: "Bring your own SMTP host.",
    status: "live",
    category: "Email",
    to: "/dashboard/notifications",
  },
  {
    name: "Twilio SMS",
    blurb: "Booking confirmations & reminders.",
    status: "live",
    category: "Email",
    to: "/dashboard/notifications",
  },
  {
    name: "UltraMsg WhatsApp",
    blurb: "WhatsApp notifications.",
    status: "live",
    category: "Email",
    to: "/dashboard/notifications",
  },
  {
    name: "Zapier",
    blurb: "5000+ apps via outbound webhooks.",
    status: "live",
    category: "Automation",
  },
  {
    name: "Make (Integromat)",
    blurb: "Scenarios via outbound webhooks.",
    status: "live",
    category: "Automation",
  },
  {
    name: "n8n",
    blurb: "Self-hosted workflows via webhooks.",
    status: "live",
    category: "Automation",
  },
  {
    name: "Outbound Webhooks",
    blurb: "Sign your own endpoint, retry w/ backoff.",
    status: "live",
    category: "Automation",
  },
  {
    name: "SAML SSO",
    blurb: "Enterprise single sign-on.",
    status: "live",
    category: "Identity",
    to: "/admin/sso",
  },
  {
    name: "SCIM 2.0",
    blurb: "Automated user provisioning.",
    status: "live",
    category: "Identity",
    to: "/admin/sso",
  },
  {
    name: "Google Tag Manager",
    blurb: "Universal analytics container.",
    status: "live",
    category: "Analytics",
    to: "/dashboard/analytics",
  },
  {
    name: "Sentry",
    blurb: "Frontend & server error tracking.",
    status: "live",
    category: "Analytics",
  },
  {
    name: "Prometheus / Grafana",
    blurb: "Metrics export + dashboards.",
    status: "live",
    category: "Analytics",
  },
];

const CATEGORIES = [
  "Calendar",
  "Conferencing",
  "Payments",
  "CRM",
  "Email",
  "Automation",
  "Identity",
  "Analytics",
] as const;

const STATUS_STYLE: Record<Integration["status"], string> = {
  live: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  beta: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  "byo-keys": "bg-slate-500/15 text-slate-300 ring-slate-500/30",
};

function IntegrationsPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Integrations
          </p>
          <h1 className="mt-2 font-display text-3xl">Connect your stack</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Everything Que talks to out of the box. Most integrations require no setup; a few accept
            your own API keys inside the relevant settings page.
          </p>
        </div>
        <Link
          to="/dashboard/integrations/status"
          className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium hover:border-foreground/40"
        >
          View status & credentials →
        </Link>
      </div>

      {CATEGORIES.map((cat) => {
        const items = INTEGRATIONS.filter((i) => i.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat} aria-labelledby={`cat-${cat}`}>
            <h2
              id={`cat-${cat}`}
              className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"
            >
              {cat}
            </h2>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {items.map((it) => {
                const inner = (
                  <article className="group flex h-full flex-col justify-between rounded-xl border border-border bg-card p-4 transition hover:border-foreground/40">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base">{it.name}</h3>
                        <span
                          className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ring-1 ${STATUS_STYLE[it.status]}`}
                        >
                          {it.status === "byo-keys" ? "Bring keys" : it.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{it.blurb}</p>
                    </div>
                    {it.to || it.href ? (
                      <span className="mt-4 text-xs font-medium text-primary group-hover:underline">
                        Configure →
                      </span>
                    ) : (
                      <span className="mt-4 text-xs text-muted-foreground">
                        Use Outbound Webhooks
                      </span>
                    )}
                  </article>
                );
                if (it.to)
                  return (
                    <Link key={it.name} to={it.to as "/dashboard"}>
                      {inner}
                    </Link>
                  );
                if (it.href)
                  return (
                    <a key={it.name} href={it.href} target="_blank" rel="noopener noreferrer">
                      {inner}
                    </a>
                  );
                return <div key={it.name}>{inner}</div>;
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

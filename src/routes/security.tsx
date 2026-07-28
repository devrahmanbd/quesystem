import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/security")({
  head: () => ({
    meta: [
      { title: "Security — QUE" },
      {
        name: "description",
        content:
          "How QUE protects your data: encryption, access control, audit logs, backups and responsible disclosure.",
      },
      { property: "og:title", content: "Security — QUE" },
      {
        property: "og:description",
        content: "Encryption, access control, audit logs, backups and responsible disclosure.",
      },
      { property: "og:url", content: "/security" },
    ],
    links: [{ rel: "canonical", href: "/security" }],
  }),
  component: SecurityPage,
});

const pillars = [
  {
    t: "Encryption",
    d: "TLS 1.3 in transit. AES-256 at rest. Secrets stored in an isolated vault, never in application code.",
  },
  {
    t: "Access control",
    d: "Granular RBAC, per-tenant data isolation enforced at the database layer with row-level security.",
  },
  {
    t: "Audit & logging",
    d: "Every privileged action is logged with actor, timestamp and diff. Streamable to your SIEM on Enterprise.",
  },
  {
    t: "Backups & DR",
    d: "Continuous point-in-time recovery. Daily encrypted snapshots retained for 30 days.",
  },
  {
    t: "Identity",
    d: "Email/password, magic link and Google sign-in for everyone. SAML SSO and SCIM on Enterprise.",
  },
  {
    t: "Vendor management",
    d: "Subprocessors reviewed annually. Data residency in EU, US and APAC regions on request.",
  },
];

function SecurityPage() {
  return (
    <main className="bg-background">
      <section className="border-b border-hairline">
        <div className="mx-auto max-w-4xl px-6 pt-24 pb-16 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-ink-muted">Security</p>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight text-ink">
            Security you can read in one sitting
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-ink-muted">
            This page is maintained by QUE to answer common security and privacy questions about the
            QUE platform. It describes enabled controls and current practices — it is not an
            independent certification.
          </p>
        </div>
      </section>

      <section className="border-b border-hairline">
        <div className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
          <div className="grid gap-6 md:grid-cols-2">
            {pillars.map((p) => (
              <div key={p.t} className="rounded-2xl border border-hairline bg-surface-1 p-6">
                <h2 className="font-display text-lg font-semibold text-ink">{p.t}</h2>
                <p className="mt-2 text-sm text-ink-muted">{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-hairline">
        <div className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
            Responsible disclosure
          </h2>
          <p className="mt-4 text-ink-muted">
            Found a vulnerability? We want to hear from you. Email{" "}
            <a className="underline" href="mailto:security@que.app">
              security@que.app
            </a>{" "}
            with a clear description and reproduction steps. We acknowledge within one business day
            and aim to resolve critical issues within seven.
          </p>
          <p className="mt-4 text-sm text-ink-muted">
            Please don't run automated scanners against production tenants, exfiltrate data beyond
            proving a vulnerability, or test against other customers' accounts.
          </p>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
            Looking for paperwork?
          </h2>
          <p className="mt-4 text-ink-muted">
            DPA, subprocessor list and security questionnaire are available on request.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/contact"
              className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Contact us
            </Link>
            <Link
              to="/legal/$slug"
              params={{ slug: "dpa" }}
              className="rounded-lg border border-hairline px-6 py-3 text-sm font-medium text-ink hover:bg-surface-1"
            >
              Read the DPA
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

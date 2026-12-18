/** Wave 3: Overview command center — dense measured sections, explicit unavailable states. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getControlOverview } from "@/lib/control-overview.functions";
import type { Section } from "@/lib/control-plane/wave3-shared";

type Overview = Awaited<ReturnType<typeof getControlOverview>>;

function StateBadge({ state }: { state: Section<unknown>["state"] }) {
  const cls =
    state === "healthy"
      ? "bg-emerald-500/10 text-emerald-600"
      : state === "degraded"
        ? "bg-amber-500/10 text-amber-600"
        : state === "stale"
          ? "bg-orange-500/10 text-orange-600"
          : "bg-muted text-muted-foreground";
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${cls}`}>{state}</span>;
}

function Panel<T>({
  title,
  section,
  tab,
  onNavigate,
  children,
}: {
  title: string;
  section: Section<T>;
  tab?: string;
  onNavigate?: (tab: string) => void;
  children: (data: T) => React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <div className="flex items-center gap-2">
          <StateBadge state={section.state} />
          {tab && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(tab)}
              className="min-h-9 text-xs underline"
            >
              Open
            </button>
          )}
        </div>
      </div>
      {section.data === null ? (
        <p className="text-sm text-muted-foreground">{section.detail}</p>
      ) : (
        <>
          {section.detail && <p className="mb-2 text-xs text-muted-foreground">{section.detail}</p>}
          {children(section.data)}
        </>
      )}
    </section>
  );
}

function Rows({ items }: { items: [string, string | number | null][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="font-medium tabular-nums">{v === null ? "—" : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function OverviewPanel({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const fn = useServerFn(getControlOverview);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["control-overview"],
    queryFn: () => fn(),
    staleTime: 60_000,
  });
  if (isLoading) return <p className="text-sm text-muted-foreground">Measuring platform state…</p>;
  if (isError || !data)
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-sm">
        <p>
          Overview unavailable — the aggregate query failed. No numbers are shown rather than
          invented ones.
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-3 min-h-11 rounded-md border border-border px-3"
        >
          Retry
        </button>
      </div>
    );
  const o: Overview = data;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Measured {new Date(o.generatedAt).toLocaleString()} · each section reports its own state
      </p>
      {o.alerts.length > 0 && (
        <section
          aria-label="Actionable alerts"
          className="rounded-xl border border-border bg-card p-4"
        >
          <h2 className="mb-2 text-sm font-semibold">Needs attention</h2>
          <ul className="space-y-2 text-sm">
            {o.alerts.map((a) => (
              <li key={a.title} className="flex flex-wrap items-baseline gap-2">
                <span
                  className={
                    a.severity === "critical"
                      ? "font-semibold text-destructive"
                      : a.severity === "warning"
                        ? "font-semibold text-amber-600"
                        : "font-medium"
                  }
                >
                  {a.title}
                </span>
                <span className="text-muted-foreground">{a.detail}</span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate(a.tab)}
                    className="min-h-9 text-xs underline"
                  >
                    Review
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Businesses" section={o.businesses} tab="tenants" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Total", d.total],
                ["Active", d.active],
                ["Suspended", d.suspended],
                ["Published", d.published],
                ["Onboarding (unpublished)", d.onboarding],
                ["With a service", d.withService],
                ["With staff", d.withStaff],
              ]}
            />
          )}
        </Panel>
        <Panel title="Users & teams" section={o.people} tab="users" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Owner memberships", d.ownerMemberships],
                ["Manager memberships", d.managerMemberships],
                ["Staff memberships", d.staffMemberships],
                ["Distinct members", d.distinctMembers],
                ["Staff profiles", d.staffProfiles],
                ["Customer accounts", d.customerAccounts],
                ["Pending invitations", d.pendingInvitations],
              ]}
            />
          )}
        </Panel>
        <Panel
          title="Plans & subscriptions"
          section={o.commercial}
          tab="plans"
          onNavigate={onNavigate}
        >
          {(d) => (
            <>
              <Rows
                items={[
                  ["Subscriptions", d.subscriptionsTotal],
                  ["Trialing", d.trialing],
                  ["Active", d.active],
                  ["Past due", d.pastDue],
                  ["Cancelled", d.cancelled],
                  ["No subscription", d.businessesWithoutSubscription],
                ]}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                By plan:{" "}
                {Object.entries(d.businessesByPlan)
                  .map(([k, v]) => `${k} ${v}`)
                  .join(" · ") || "none"}
              </p>
            </>
          )}
        </Panel>
        <Panel title="Booking activity" section={o.bookings} tab="tenants" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Created 7d", d.created7d],
                ["Created 30d", d.created30d],
                ["Upcoming", d.upcoming],
                ["Cancelled 30d", d.cancelled30d],
              ]}
            />
          )}
        </Panel>
        <Panel title="Quota consumption" section={o.quotas} tab="tenants" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Subscribed tenants", d.subscribedTenants],
                ["Staff at/over cap", d.staff.atOrOverCap],
                ["Staff near cap (≥80%)", d.staff.nearCap],
                ["Bookings at/over cap", d.bookings30d.atOrOverCap],
                ["Bookings near cap", d.bookings30d.nearCap],
              ]}
            />
          )}
        </Panel>
        <Panel title="Support" section={o.support} tab="support" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Open tickets", d.ticketsOpen],
                ["Open AI sessions", d.sessionsOpen],
                ["Open tenant tickets", d.tenantTicketsOpen],
                ["Total open", d.totalOpen],
              ]}
            />
          )}
        </Panel>
        <Panel
          title="Errors & security"
          section={o.incidents}
          tab="observability"
          onNavigate={onNavigate}
        >
          {(d) => (
            <Rows
              items={[
                ["Errors 24h", d.errors24h],
                ["Errors 7d", d.errors7d],
                ["Critical security 7d", d.securityCritical7d],
                ["Security events 7d", d.securityEvents7d],
              ]}
            />
          )}
        </Panel>
        <Panel title="Email health" section={o.email} tab="observability" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Sent 24h", d.sent24h],
                ["Failed 24h", d.failed24h],
                ["Log failures 7d", d.logFailures7d],
              ]}
            />
          )}
        </Panel>
        <Panel
          title="Availability & infrastructure"
          section={o.availability}
          tab="observability"
          onNavigate={onNavigate}
        >
          {(d) => (
            <Rows
              items={[
                ["App status", d.status],
                ["Database", d.db],
                ["DB latency ms", d.dbMs],
              ]}
            />
          )}
        </Panel>
        <Panel
          title="Infrastructure detail"
          section={o.infra}
          tab="observability"
          onNavigate={onNavigate}
        >
          {(d) => (
            <Rows
              items={[
                ["Integrations", d.integrationsTotal],
                ["Jobs pending", d.jobsPending],
                ["Jobs with error", d.jobsWithError],
              ]}
            />
          )}
        </Panel>
        <Panel title="Backups" section={o.backups} tab="backups" onNavigate={onNavigate}>
          {(d) => (
            <Rows
              items={[
                ["Latest status", d.latestStatus],
                ["Latest recorded", d.latestAt ? new Date(d.latestAt).toLocaleString() : null],
                ["Age (hours)", d.ageHours === null ? null : Math.floor(d.ageHours)],
              ]}
            />
          )}
        </Panel>
        <Panel title="Deployment" section={o.deployment}>
          {(d) => (
            <Rows
              items={[
                ["Build SHA", d.buildSha],
                ["Environment", d.nodeEnv],
              ]}
            />
          )}
        </Panel>
      </div>
      <Panel
        title="Recent admin activity"
        section={o.activity}
        tab="activity"
        onNavigate={onNavigate}
      >
        {(rows) => (
          <ul className="space-y-1 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-2">
                <span className="font-medium">{r.action}</span>
                <span className="text-muted-foreground">
                  {r.targetType} · {new Date(r.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
            {rows.length === 0 && (
              <li className="text-muted-foreground">No admin activity recorded.</li>
            )}
          </ul>
        )}
      </Panel>
    </div>
  );
}

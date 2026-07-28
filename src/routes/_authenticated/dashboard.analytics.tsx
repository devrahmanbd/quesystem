import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { getTenantAnalytics } from "@/lib/analytics.functions";

const analyticsQuery = (days: number) =>
  queryOptions({
    queryKey: ["tenant-analytics", days],
    queryFn: () => getTenantAnalytics({ data: { days } }),
  });

export const Route = createFileRoute("/_authenticated/dashboard/analytics")({
  head: () => ({ meta: [{ title: "Analytics · QUE" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(analyticsQuery(30)),
  errorComponent: ({ error, reset }) => (
    <DashboardShell>
      <div className="p-6 text-sm text-destructive">
        {(error as Error).message}
        <button className="ml-3 underline" onClick={reset}>
          retry
        </button>
      </div>
    </DashboardShell>
  ),
  notFoundComponent: () => (
    <DashboardShell>
      <div className="p-6">Not found</div>
    </DashboardShell>
  ),
  component: AnalyticsPage,
});

function Card({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-2 text-3xl font-display font-semibold">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function List({ title, rows }: { title: string; rows: { key: string; count: number }[] }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <h3 className="text-sm font-medium mb-3">{title}</h3>
      {rows.length === 0 ? (
        <div className="text-xs text-muted-foreground">No data yet.</div>
      ) : (
        <ul className="space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.key} className="flex justify-between gap-2">
              <span className="truncate text-muted-foreground">{r.key}</span>
              <span className="font-mono tabular-nums">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const router = useRouter();
  const { data } = useSuspenseQuery(analyticsQuery(days));

  if (!data) {
    return (
      <DashboardShell>
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Create your company first to see analytics for your public pages.
        </div>
      </DashboardShell>
    );
  }

  const maxViews = Math.max(1, ...data.series.map((s) => s.views));

  const funnelOrder: { key: keyof typeof data.funnel; label: string }[] = [
    { key: "checkout_started", label: "Started" },
    { key: "service", label: "Service" },
    { key: "staff", label: "Staff" },
    { key: "slot", label: "Slot" },
    { key: "details", label: "Details" },
    { key: "checkout_completed", label: "Completed" },
  ];
  const funnelMax = Math.max(1, ...funnelOrder.map((f) => data.funnel[f.key] ?? 0));

  return (
    <DashboardShell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Traffic and checkout funnel for your public pages.
          </p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => {
                setDays(d);
                router.invalidate();
              }}
              className={`rounded-md border border-border px-3 py-1.5 text-sm ${days === d ? "bg-foreground text-background" : "bg-card hover:bg-accent"}`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Page views" value={data.pageViews} />
        <Card label="Unique sessions" value={data.uniqueSessions} />
        <Card label="Checkouts started" value={data.checkoutStarts} />
        <Card
          label="Conversion rate"
          value={`${data.conversionRate}%`}
          sub={`${data.checkoutCompletes} completed`}
        />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          label="Abandoned carts"
          value={data.abandonment.abandoned}
          sub={`${data.abandonment.rate}% of ${data.abandonment.total}`}
        />
        <Card label="In progress" value={data.abandonment.inProgress} />
        <Card label="Completed checkouts" value={data.abandonment.completed} />
        <Card
          label="Lost revenue"
          value={`$${(data.abandonment.lostRevenueCents / 100).toFixed(2)}`}
          sub="from abandoned carts"
        />
      </div>

      <div className="mt-6">
        <List title="Abandonment by step" rows={data.abandonment.byStep} />
      </div>

      <div className="mt-6 rounded-lg border border-border bg-card p-5">
        <h3 className="text-sm font-medium mb-4">Traffic over time</h3>
        {data.series.length === 0 ? (
          <div className="text-xs text-muted-foreground">No page views captured in this range.</div>
        ) : (
          <div className="flex items-end gap-1 h-40">
            {data.series.map((s) => (
              <div
                key={s.day}
                className="flex-1 flex flex-col items-center gap-1"
                title={`${s.day}: ${s.views} views`}
              >
                <div
                  className="w-full bg-primary/80 rounded-t"
                  style={{ height: `${(s.views / maxViews) * 100}%` }}
                />
                <div className="text-[10px] text-muted-foreground rotate-45 origin-left mt-1">
                  {s.day.slice(5)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6 rounded-lg border border-border bg-card p-5">
        <h3 className="text-sm font-medium mb-4">Booking funnel</h3>
        <div className="space-y-2">
          {funnelOrder.map((f) => {
            const v = data.funnel[f.key] ?? 0;
            return (
              <div key={f.key} className="flex items-center gap-3">
                <div className="w-24 text-xs text-muted-foreground">{f.label}</div>
                <div className="flex-1 h-6 bg-muted rounded overflow-hidden">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${(v / funnelMax) * 100}%` }}
                  />
                </div>
                <div className="w-12 text-right text-sm font-mono tabular-nums">{v}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <List title="Top pages" rows={data.topPaths} />
        <List title="Referrers" rows={data.topReferrers} />
        <List title="Countries" rows={data.topCountries} />
        <List title="UTM sources" rows={data.utm} />
      </div>
    </DashboardShell>
  );
}

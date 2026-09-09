import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";
import { queryOptions } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { getTenantAnalytics } from "@/lib/analytics.functions";

/*
 * Phase 7.1 code-splitting: the analytics page is heavy (series, funnel,
 * abandonment and UTM breakdowns) and is never the user's first task. It
 * loads through `lazyRouteComponent` so its JavaScript never blocks the
 * workspace shell. The route shell — head, loader, error boundary, not-found —
 * stays inline and mounts instantly.
 */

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
  component: lazyRouteComponent(() => import("./-dashboard.analytics-page"), "AnalyticsPage"),
});

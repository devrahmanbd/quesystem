// @ts-nocheck
/**
 * Phase 7 integration status: calendar observability and unrelated payment
 * configuration only. Communication credentials and webhook delivery controls
 * remain unavailable until their governed delivery slice is independently proven.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { DashboardShell } from "@/components/dashboard-shell";
import { disconnectStaffCalendar, getIntegrationStatus } from "@/lib/integrations.functions";

export const Route = createFileRoute("/_authenticated/dashboard/integrations/status")({
  head: () => ({ meta: [{ title: "Integration status — Que" }] }),
  component: StatusPage,
});

function timeAgo(iso: string | null) {
  if (!iso) return "Never";
  const seconds = Math.round((Date.now() - Number(new Date(iso))) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

function StatusBadge({ status, error }: { status?: string | null; error?: string | null }) {
  const healthy = !error && ["idle", "ok", "success"].includes(status ?? "");
  const className = error
    ? "bg-red-500/15 text-red-300 ring-red-500/30"
    : healthy
      ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
      : "bg-amber-500/15 text-amber-300 ring-amber-500/30";
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ring-1 ${className}`}>{error ? "Error" : (status ?? "—")}</span>;
}

function StatusPage() {
  const getStatus = useServerFn(getIntegrationStatus);
  const disconnect = useServerFn(disconnectStaffCalendar);
  const queryClient = useQueryClient();
  const statusQuery = useQuery({
    queryKey: ["integration-status"],
    queryFn: () => getStatus(),
    refetchInterval: 30_000,
  });
  const disconnectMutation = useMutation({
    mutationFn: (id: string) => disconnect({ data: { id } }),
    onSuccess: () => {
      toast.success("Calendar disconnected");
      void queryClient.invalidateQueries({ queryKey: ["integration-status"] });
    },
    onError: (error: Error) => toast.error(error.message || "Calendar disconnect failed"),
  });

  if (statusQuery.isLoading) return <DashboardShell><p className="text-sm text-muted-foreground">Loading integration status…</p></DashboardShell>;
  const data = statusQuery.data;
  if (!data?.companyId) {
    return <DashboardShell><p className="text-sm text-muted-foreground">You need to own or join a workspace to view integration status. <Link to="/dashboard" className="underline">Back</Link></p></DashboardShell>;
  }

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Integrations</p>
          <h1 className="mt-2 font-display text-3xl">Calendar status</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            View calendar and feed sync state. Communication credentials, webhooks, message delivery, and provider tests are intentionally unavailable.
          </p>
          <Link to="/dashboard/integrations" className="mt-3 inline-block text-xs underline text-muted-foreground">← Integrations directory</Link>
        </header>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Calendar connections</h2>
          {data.calendars.length === 0 ? <p className="text-sm text-muted-foreground">No calendars connected. <Link className="underline" to="/dashboard/calendar" search={{ connected: undefined }}>Calendar settings</Link>.</p> : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[42rem] text-sm">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Provider</th><th className="p-3">Account</th><th className="p-3">Status</th><th className="p-3">Last sync</th><th className="p-3">Events</th><th className="p-3" /></tr></thead>
                <tbody>{data.calendars.map((calendar: any) => <tr key={calendar.id} className="border-t border-border"><td className="p-3 capitalize">{calendar.provider}</td><td className="p-3 text-muted-foreground">{calendar.google_email ?? "—"}</td><td className="p-3"><StatusBadge status={calendar.sync_status} error={calendar.last_sync_error} /></td><td className="p-3 text-muted-foreground">{timeAgo(calendar.last_sync_at)}</td><td className="p-3">{calendar.last_sync_event_count}</td><td className="p-3 text-right">{data.canManage ? <button type="button" onClick={() => { if (window.confirm("Disconnect this calendar?")) disconnectMutation.mutate(calendar.id); }} className="text-xs text-red-600 hover:underline">Disconnect</button> : <span className="text-[10px] text-muted-foreground">view only</span>}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">External calendar feeds</h2>
          {data.feeds.length === 0 ? <p className="text-sm text-muted-foreground">No feeds added.</p> : (
            <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[38rem] text-sm"><thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Label</th><th className="p-3">Kind</th><th className="p-3">Status</th><th className="p-3">Last sync</th><th className="p-3">Events</th></tr></thead><tbody>{data.feeds.map((feed: any) => <tr key={feed.id} className="border-t border-border"><td className="p-3">{feed.label}</td><td className="p-3 text-muted-foreground uppercase">{feed.kind}</td><td className="p-3"><StatusBadge status={feed.sync_status} error={feed.last_sync_error} /></td><td className="p-3 text-muted-foreground">{timeAgo(feed.last_sync_at)}</td><td className="p-3">{feed.last_sync_event_count}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}

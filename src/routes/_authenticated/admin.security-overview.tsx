import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  getAdminSecurityOverview,
  type SecurityOpsOverview,
} from "@/lib/admin.security-ops.functions";
import { useState, useEffect } from "react";

export const Route = createFileRoute("/_authenticated/admin/security-overview")({
  component: AdminSecurityOverviewPage,
});

/** Human-friendly duration from seconds. */
function humanDuration(seconds: number): string {
  if (seconds <= 0) return "none";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  return `${Math.round(seconds / 86400)}d`;
}

/** Severity badge color. */
function severityColor(severity: number): string {
  switch (severity) {
    case 1:
      return "text-muted-foreground";
    case 2:
      return "text-amber-400";
    case 3:
      return "text-orange-400";
    case 4:
      return "text-red-400";
    default:
      return "text-muted-foreground";
  }
}

function AdminSecurityOverviewPage() {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const overviewFn = useServerFn(getAdminSecurityOverview);
  const q = useQuery<SecurityOpsOverview>({
    queryKey: ["admin-security-overview"],
    queryFn: () => overviewFn(),
    enabled: !!access.data?.isAdmin,
    refetchInterval: autoRefresh ? 15_000 : undefined,
  });

  useEffect(() => {
    if (q.isError) {
      console.error("[security-overview] refresh failed", q.error);
    }
  }, [q.isError, q.error]);

  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Super-admin only.</p>
      </DashboardShell>
    );
  }

  const d = q.data;
  if (!d) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading security-ops overview…</p>
      </DashboardShell>
    );
  }

  const chainHealthPct =
    d.chainedEvents + d.preChainEvents > 0
      ? ((d.chainedEvents / (d.chainedEvents + d.preChainEvents)) * 100).toFixed(1)
      : "0";
  const disputeRatePct = (d.disputeRate * 100).toFixed(2);
  const backupOverRpo = d.backupAgeSeconds > 86400;
  const drillOverdue = d.lastDrillAgeSeconds > 7776000;
  const auditChainConcern = d.preChainEvents > 0 || d.chainedEvents === 0;

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header className="flex items-start justify-between">
          <div>
            <h1 className="font-display text-2xl">Security operations overview</h1>
            <p className="text-sm text-muted-foreground">
              Fleet-level SecOps view: abuse queue, blocklist, API-key anomalies, dispute rate,
              backup age, and audit-chain integrity. Super-admins only.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto-refresh (15s)
          </label>
        </header>

        {/* Top-level stats */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Open abuse reports"
            value={String(d.openAbuseReports)}
            highlight={d.openAbuseReports > 0}
          />
          <Stat label="Blocklist (7d)" value={String(d.recentBlocklistEntries)} />
          <Stat
            label="API keys in review"
            value={String(d.apiKeysInReview)}
            highlight={d.apiKeysInReview > 0}
          />
          <Stat label="API keys banned" value={String(d.apiKeysBanned)} />
          <Stat
            label="Active disputes"
            value={String(d.activeDisputes)}
            highlight={d.activeDisputes > 0}
          />
          <Stat label="Dispute rate" value={`${disputeRatePct}%`} highlight={d.disputeRate > 0.1} />
          <Stat
            label="Backup age"
            value={humanDuration(d.backupAgeSeconds)}
            highlight={backupOverRpo}
          />
          <Stat
            label="Last drill age"
            value={humanDuration(d.lastDrillAgeSeconds)}
            highlight={drillOverdue}
          />
          <Stat
            label="Fail-closed events (1h)"
            value={String(d.failClosedEvents)}
            highlight={d.failClosedEvents > 0}
          />
          <Stat
            label="Cross-tenant attempts (1h)"
            value={String(d.crossTenantAttempts)}
            highlight={d.crossTenantAttempts > 0}
          />
          <Stat
            label="ATO pattern events (1h)"
            value={String(d.atoAttempts)}
            highlight={d.atoAttempts > 0}
          />
          <Stat
            label="Webhook failures (1h)"
            value={String(d.webhookDeliveryFailures)}
            highlight={d.webhookDeliveryFailures > 50}
          />
        </section>

        {/* Chain health */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">Audit chain integrity</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Total security events</p>
              <p className="font-display text-xl">{d.totalSecurityEvents}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Chained events</p>
              <p className="font-display text-xl">{d.chainedEvents}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pre-chain (pending backfill)</p>
              <p className={`font-display text-xl ${auditChainConcern ? "text-amber-400" : ""}`}>
                {d.preChainEvents}
              </p>
            </div>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{ width: `${chainHealthPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {auditChainConcern
              ? `${chainHealthPct}% of events are chained. Run the chain-backfill pass to close the audit trail.`
              : `${chainHealthPct}% of events carry a tamper-evident chain hash.`}
          </p>
        </section>

        {/* Blocklist queue */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            Open abuse reports ({d.openAbuseReportRows.length})
          </h2>
          {d.openAbuseReportRows.length === 0 ? (
            <p className="text-xs text-muted-foreground">No open reports.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-1 pr-3">Report</th>
                    <th className="py-1 pr-3">Booking</th>
                    <th className="py-1 pr-3">Tenant</th>
                    <th className="py-1 pr-3">Reporter</th>
                    <th className="py-1 pr-3">Reason</th>
                    <th className="py-1">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {d.openAbuseReportRows.map((r) => (
                    <tr key={r.id} className="border-b border-border/50">
                      <td className="py-1 pr-3 font-mono">{r.id.slice(0, 8)}</td>
                      <td className="py-1 pr-3 font-mono">{r.booking_id.slice(0, 8)}</td>
                      <td className="py-1 pr-3 font-mono">{r.tenant_id.slice(0, 8)}</td>
                      <td className="py-1 pr-3">{r.reported_by_email}</td>
                      <td className="py-1 pr-3">{r.reason.slice(0, 60)}</td>
                      <td className="py-1 text-muted-foreground">
                        {r.created_at.slice(0, 16).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Blocklist entries */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            Recent blocklist entries ({d.recentBlocklistRows.length})
          </h2>
          {d.recentBlocklistRows.length === 0 ? (
            <p className="text-xs text-muted-foreground">No blocklist entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-1 pr-3">Entry</th>
                    <th className="py-1 pr-3">Type</th>
                    <th className="py-1 pr-3">Scope</th>
                    <th className="py-1 pr-3">Tenant</th>
                    <th className="py-1 pr-3">Reason</th>
                    <th className="py-1">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recentBlocklistRows.map((b) => (
                    <tr key={b.id} className="border-b border-border/50">
                      <td className="py-1 pr-3 font-mono">{b.entry_value}</td>
                      <td className="py-1 pr-3">{b.entry_type}</td>
                      <td className="py-1 pr-3">{b.scope}</td>
                      <td className="py-1 pr-3 font-mono">{b.tenant_id.slice(0, 8)}</td>
                      <td className="py-1 pr-3">{b.reason.slice(0, 60)}</td>
                      <td className="py-1 text-muted-foreground">
                        {b.created_at.slice(0, 16).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent security events */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">Recent security events</h2>
          {d.recentEvents.length === 0 ? (
            <p className="text-xs text-muted-foreground">No events yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-1 pr-3">Event</th>
                    <th className="py-1 pr-3">Tenant</th>
                    <th className="py-1 pr-3">Severity</th>
                    <th className="py-1 pr-3">IP</th>
                    <th className="py-1 pr-3">Chain</th>
                    <th className="py-1">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recentEvents.map((e) => (
                    <tr key={e.id} className="border-b border-border/50">
                      <td className="py-1 pr-3 font-mono">{e.event}</td>
                      <td className="py-1 pr-3 font-mono">{e.tenant_id.slice(0, 8)}</td>
                      <td className={`py-1 pr-3 font-semibold ${severityColor(e.severity)}`}>
                        {e.severity}
                      </td>
                      <td className="py-1 pr-3 font-mono">{e.ip ?? "—"}</td>
                      <td className="py-1 pr-3 font-mono text-xs">
                        {e.chain_hash ? e.chain_hash.slice(0, 8) : "—"}
                      </td>
                      <td className="py-1 text-muted-foreground">
                        {e.created_at.slice(0, 16).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}

function Stat({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`font-display text-xl ${highlight ? "text-amber-400" : "text-foreground"}`}>
        {value}
      </p>
    </div>
  );
}

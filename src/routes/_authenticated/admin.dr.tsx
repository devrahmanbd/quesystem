/**
 * Phase 18: Admin Disaster Recovery Dashboard
 *
 * Super-admin-only page showing:
 * - RPO/RTO compliance across all workload tiers
 * - Last backup age vs RPO target
 * - WAL gap detection
 * - Last verified restore drill time
 * - Recent drill results table
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useRoles } from "@/hooks/use-roles";
import { getDrHealth, getDrillResults, getLastRestore } from "@/lib/admin.dr.functions";
import type { BackupHealthSummary, DrillRecord } from "@/lib/disaster-recovery.server";

export const Route = createFileRoute("/_authenticated/admin/dr")({
  component: AdminDrPage,
});

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

function ComplianceBadge({ compliant, label }: { compliant: boolean | null; label: string }) {
  if (compliant === null) return <Badge variant="outline">{label}: N/A</Badge>;
  return (
    <Badge variant={compliant ? "default" : "destructive"}>
      {label}: {compliant ? "OK" : "BREACHED"}
    </Badge>
  );
}

function WalEvidenceBadge({ summary }: { summary: BackupHealthSummary }) {
  const variant =
    summary.wal_evidence_state === "current"
      ? "default"
      : summary.wal_evidence_state === "stale"
        ? "destructive"
        : "outline";
  const label =
    summary.wal_evidence_state === "current"
      ? "WAL: VERIFIED"
      : summary.wal_evidence_state === "stale"
        ? "WAL: STALE"
        : "WAL: UNKNOWN";

  return <Badge variant={variant}>{label}</Badge>;
}

function TierHealthCard({
  summary,
  title,
}: {
  summary: BackupHealthSummary;
  title: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          {title}
          <Badge variant="secondary" className="text-xs">
            RPO {formatDuration(summary.rpo_target_seconds)} / RTO {formatDuration(summary.rto_target_seconds)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-muted-foreground">Backup age</span>
            <p className="font-mono">{formatDuration(summary.last_backup_age_seconds)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">WAL evidence</span>
            <p className="font-mono">{formatDuration(summary.wal_gap_seconds)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Last archive</span>
            <p className="font-mono">{formatDuration(summary.wal_last_archived_age_seconds)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Last drill</span>
            <p className="font-mono">{summary.last_drill_status ?? "never"}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Last drill RTO</span>
            <p className="font-mono">{formatDuration(summary.last_drill_duration_seconds)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1 pt-1">
          <ComplianceBadge compliant={summary.rpo_compliant} label="RPO" />
          <WalEvidenceBadge summary={summary} />
          <ComplianceBadge compliant={summary.last_drill_rto_compliant} label="Drill RTO" />
        </div>
      </CardContent>
    </Card>
  );
}

function AdminDrPage() {
  const { isSuperAdmin, loading } = useRoles();

  const healthFn = useServerFn(getDrHealth);
  const drillsFn = useServerFn(getDrillResults);
  const lastRestoreFn = useServerFn(getLastRestore);

  const health = useQuery({
    queryKey: ["admin-dr-health"],
    queryFn: () => healthFn(),
    enabled: isSuperAdmin,
    refetchInterval: 30000,
  });

  const drills = useQuery({
    queryKey: ["admin-dr-drills"],
    queryFn: () => drillsFn({ data: { limit: 10 } }),
    enabled: isSuperAdmin,
    refetchInterval: 60000,
  });

  const lastRestore = useQuery({
    queryKey: ["admin-dr-last-restore"],
    queryFn: () => lastRestoreFn({ data: { tier: "tier_1" } }),
    enabled: isSuperAdmin,
    refetchInterval: 60000,
  });

  if (loading) {
    return (
      <DashboardShell>
        <div className="p-8 text-center text-muted-foreground">Loading…</div>
      </DashboardShell>
    );
  }

  if (!isSuperAdmin) {
    return (
      <DashboardShell>
        <div className="p-8 text-center">
          <h1 className="text-xl font-bold">Forbidden</h1>
          <p className="text-muted-foreground mt-2">This page requires super-admin access.</p>
        </div>
      </DashboardShell>
    );
  }

  const tiers = health.data?.tiers ?? [];
  const breaches = health.data?.breaches ?? [];
  const compliant = health.data?.compliant ?? false;
  const evidenceUnavailable = health.isError || !health.data;

  return (
    <DashboardShell>
      <div className="p-6 space-y-6 max-w-6xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Disaster Recovery</h1>
            <p className="text-sm text-muted-foreground mt-1">
              RPO/RTO compliance, backup age, WAL gap, and restore drill history
            </p>
          </div>
          <Badge variant={compliant ? "default" : "destructive"} className="text-sm px-3 py-1">
            {evidenceUnavailable
              ? "EVIDENCE UNAVAILABLE"
              : compliant
                ? "ALL TIERS COMPLIANT"
                : `${breaches.length} BREACH${breaches.length > 1 ? "ES" : ""}`}
          </Badge>
        </div>

        {evidenceUnavailable && (
          <Card className="border-destructive">
            <CardContent className="pt-4 text-sm text-destructive">
              Recovery evidence is unavailable. Do not assume backup or WAL coverage until the health check succeeds.
            </CardContent>
          </Card>
        )}

        {breaches.length > 0 && (
          <Card className="border-destructive">
            <CardContent className="pt-4">
              <ul className="space-y-1 text-sm text-destructive">
                {breaches.map((b, i) => (
                  <li key={i}>⚠ {b}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Tier Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {tiers.map((s, i) => (
            <TierHealthCard
              key={s.tier}
              summary={s}
              title={
                i === 0
                  ? "Tier 1 — Critical"
                  : i === 1
                    ? "Tier 2 — Operational"
                    : "Tier 3 — Content"
              }
            />
          ))}
        </div>

        {/* Last Verified Restore */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Last Verified Restore</CardTitle>
          </CardHeader>
          <CardContent>
            {lastRestore.data?.at ? (
              <div className="text-sm">
                <p className="font-mono">{new Date(lastRestore.data.at).toLocaleString()}</p>
                <p className="text-muted-foreground mt-1">
                  Age: {formatDuration(lastRestore.data.age_seconds)} (monthly drill)
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No monthly restore drill on record yet.</p>
            )}
          </CardContent>
        </Card>

        {/* Drill Results Table */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Recent Drill Results</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 pr-3">Type</th>
                    <th className="pb-2 pr-3">Tier</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2 pr-3">Duration</th>
                    <th className="pb-2 pr-3">RTO Target</th>
                    <th className="pb-2 pr-3">RTO Met</th>
                    <th className="pb-2 pr-3">Backup Age</th>
                    <th className="pb-2 pr-3">Started</th>
                    <th className="pb-2">Operator</th>
                  </tr>
                </thead>
                <tbody>
                  {(drills.data ?? []).map((d: DrillRecord) => (
                    <tr key={d.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">{d.drill_type}</td>
                      <td className="py-2 pr-3">{d.tier}</td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant={
                            d.status === "success"
                              ? "default"
                              : d.status === "failure" || d.status === "timeout"
                                ? "destructive"
                                : "secondary"
                          }
                          className="text-xs"
                        >
                          {d.status}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 font-mono">{formatDuration(d.duration_seconds)}</td>
                      <td className="py-2 pr-3 font-mono">{formatDuration(d.rto_target_seconds)}</td>
                      <td className="py-2 pr-3">
                        {d.rto_compliant === null
                          ? "—"
                          : d.rto_compliant
                            ? "✓"
                            : "✗"}
                      </td>
                      <td className="py-2 pr-3 font-mono">{formatDuration(d.last_backup_age_seconds)}</td>
                      <td className="py-2 pr-3">{new Date(d.started_at).toLocaleString()}</td>
                      <td className="py-2">{d.operator}</td>
                    </tr>
                  ))}
                  {(!drills.data || drills.data.length === 0) && (
                    <tr>
                      <td colSpan={9} className="py-4 text-center text-muted-foreground">
                        No drill results yet. Run a restore drill to populate this table.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}

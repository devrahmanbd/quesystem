/**
 * Super-Admin Disaster Recovery & Time-Machine Console (Phase 17.2)
 *
 * READ-ONLY evidence surface. It shows:
 * - Recorded snapshot archives (filename, commit SHA, size, checksum, timestamp)
 * - ML training vault counts and the newest recorded drill evidence
 *
 * Snapshot, restore, and drill actions run outside the application boundary
 * (Phase 9 design). The previous revision offered one-click buttons that
 * executed shell scripts from the app server; those scripts had no database
 * connection in any service env, so the buttons produced simulated
 * snapshots and fabricated drill evidence. The buttons were removed in 17.2
 * and the execution functions retired. Operators run the scripts under
 * scripts/ops/ from the host; results appear here as recorded evidence.
 * Tier-level backup / WAL / drill evidence lives in /dashboard/reliability.
 */

import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  DatabaseBackup,
  RefreshCw,
  ShieldCheck,
  Activity,
  Archive,
  FileText,
} from "../icons";
import {
  listTimeMachineSnapshots,
  getVaultPreservationMetrics,
  type SnapshotMeta,
} from "@/lib/time-machine.functions";

export function BackupsPanel() {
  const qc = useQueryClient();

  const fetchSnapshots = useServerFn(listTimeMachineSnapshots);
  const fetchMetrics = useServerFn(getVaultPreservationMetrics);

  // Queries
  const {
    data: snapshotsData,
    isLoading: loadingSnapshots,
    isError: snapshotsError,
  } = useQuery({
    queryKey: ["time-machine-snapshots"],
    queryFn: () => fetchSnapshots(),
  });

  const {
    data: metricsData,
    isLoading: loadingMetrics,
    isError: metricsError,
  } = useQuery({
    queryKey: ["vault-preservation-metrics"],
    queryFn: () => fetchMetrics(),
  });

  // A failed query is not an empty vault: errors render as unavailable,
  // never as zero counts.
  const metricValue = (value: number | undefined): string =>
    metricsError ? "Unavailable" : loadingMetrics ? "…" : String(value ?? 0);

  const snapshots: SnapshotMeta[] = snapshotsData?.snapshots ?? [];
  const metrics = metricsData;
  const drill = metrics?.lastDrillEvidence ?? null;

  return (
    <div className="space-y-6">
      {/* 1. Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl">Time-Machine Disaster Recovery Console</h2>
          <p className="text-sm text-muted-foreground">
            Recorded snapshot archives and ML training vault metrics. Snapshot,
            restore, and drill actions run outside the application boundary;
            this console shows recorded evidence only and starts nothing.
          </p>
        </div>

        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p className="font-medium">No WAL archiving is configured.</p>
          <p className="mt-1 text-muted-foreground">
            Point-in-time recovery is not available: the database has WAL
            archiving off and no archiver runs. Snapshots below are full
            archives only. Tier-level backup, WAL, and drill evidence lives in
            the reliability console.
          </p>
          <Link
            to="/dashboard/reliability"
            className="mt-2 inline-block font-medium underline underline-offset-4"
          >
            View recovery evidence
          </Link>
        </div>
      </div>

      {/* 2. ML Training Data Immortality & Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wider">Immortal Sessions</span>
            <Archive className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">
            {metricValue(metrics?.immortalizedSessions)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Sessions flagged is_immortalized. Retention design: foreign keys
            use ON DELETE SET NULL.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wider">Dialogue Turns in Vault</span>
            <FileText className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">
            {metricValue(metrics?.totalMessages)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Conversation messages recorded. Exports use the RLHF dataset
            exporter.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wider">GDPR Pseudonymized</span>
            <ShieldCheck className="h-4 w-4 text-purple-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold">
            {metricValue(metrics?.pseudonymizedMessages)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Messages flagged is_pseudonymized.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wider">Last Drill Status</span>
            <Activity className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-lg font-bold">
            {metricsError
              ? "Unavailable"
              : loadingMetrics
                ? "…"
                : drill?.status ?? "No verified drill recorded"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {drill?.durationSeconds !== undefined
              ? `Duration: ${drill.durationSeconds}s`
              : "Duration: —"}
            {drill?.timestamp ? ` · ${drill.timestamp}` : ""}
            {drill && metrics?.lastDrillStale
              ? " · Stale (older than 30 days)"
              : ""}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Restore-script RTO:{" "}
            {drill?.rtoCompliant === undefined
              ? "—"
              : drill.rtoCompliant
                ? "Compliant"
                : "Breached"}
            {" · Vault health: "}
            {metricsError || loadingMetrics
              ? "—"
              : metrics?.vaultHealthStatus ?? "—"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Application recovery:{" "}
            {drill?.appRecovery === undefined || drill?.appRecovery === null
              ? "Not recorded"
              : drill.appRecovery === "passed"
                ? `Passed${drill.serviceRecoverySeconds !== undefined && drill.serviceRecoverySeconds !== null ? ` in ${drill.serviceRecoverySeconds}s` : ""}`
                : drill.appRecovery === "failed"
                  ? "Failed"
                  : "Not run"}
            {" · Service RTO: "}
            {drill?.serviceRtoTargetSeconds === undefined ||
            drill?.serviceRtoTargetSeconds === null
              ? "No target approved"
              : drill.serviceRtoCompliant === undefined ||
                  drill.serviceRtoCompliant === null
                ? "Not measured"
                : drill.serviceRtoCompliant
                  ? "Compliant"
                  : "Breached"}
          </p>
        </div>
      </div>

      {/* 3. Snapshots Explorer Table */}
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-center justify-between pb-4">
          <div>
            <h3 className="font-display text-lg">Time-Machine Snapshots</h3>
            <p className="text-xs text-muted-foreground">
              Archives found in the backup directory. Presence here is not a
              restore guarantee; an archive is evidence only once a drill has
              restored it and measured the result.
            </p>
          </div>
          <button
            type="button"
            onClick={() => qc.invalidateQueries({ queryKey: ["time-machine-snapshots"] })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {loadingSnapshots ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading snapshots…</p>
        ) : snapshotsError ? (
          <div className="rounded-lg border border-dashed border-border py-12 text-center">
            <DatabaseBackup className="mx-auto h-8 w-8 text-muted-foreground opacity-50" />
            <p className="mt-2 text-sm font-medium">Snapshots unavailable</p>
            <p className="text-xs text-muted-foreground">
              The backup directory could not be read. This is not the same
              as having no snapshots.
            </p>
          </div>
        ) : snapshots.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-12 text-center">
            <DatabaseBackup className="mx-auto h-8 w-8 text-muted-foreground opacity-50" />
            <p className="mt-2 text-sm font-medium">No snapshots found</p>
            <p className="text-xs text-muted-foreground">
              No snapshot archive has been recorded. Snapshots are created by
              an operator from the host, outside the application.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="pb-3 font-medium">Snapshot Archive</th>
                  <th className="pb-3 font-medium">Commit SHA</th>
                  <th className="pb-3 font-medium">Size</th>
                  <th className="pb-3 font-medium">Checksum sidecar (SHA-256)</th>
                  <th className="pb-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {snapshots.map((snap) => (
                  <tr key={snap.filename} className="hover:bg-muted/30">
                    <td className="py-3 font-mono text-xs font-semibold">{snap.filename}</td>
                    <td className="py-3">
                      <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                        {snap.commitSha.slice(0, 10)}
                      </span>
                    </td>
                    <td className="py-3 text-xs">{snap.sizeFormatted}</td>
                    <td className="py-3">
                      {snap.hasChecksum ? (
                        <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                          {snap.checksum.slice(0, 12) + "…"}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">No checksum</span>
                      )}
                    </td>
                    <td className="py-3 font-mono text-xs text-muted-foreground">{snap.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function BackupHealthWidget() {
  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-muted-foreground" />
        <p className="text-xs font-semibold uppercase tracking-wider">Recovery evidence</p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        No backup, WAL, or drill state is shown here. Recovery evidence lives
        in the reliability console, which never treats missing evidence as
        healthy.
      </p>
      <Link
        to="/dashboard/reliability"
        className="mt-2 inline-block text-xs font-medium underline underline-offset-4"
      >
        View recovery evidence
      </Link>
    </div>
  );
}

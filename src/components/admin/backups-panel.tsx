import { Link } from "@tanstack/react-router";

/**
 * Phase 9 design reminder: backup and restoration are operator-run procedures,
 * not browser actions. This legacy component contains no query, mutation,
 * polling, secret, snapshot, checksum, or restore mechanism.
 */
export function BackupsPanel() {
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Disaster recovery operations retired
        </p>
        <h2 className="font-display text-xl">Backup and restore controls are unavailable</h2>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          This application cannot start backups, browse snapshots, restore data, update archive state,
          run drills, or send recovery alerts. Use the read-only reliability console to review the
          bounded evidence available to platform administrators.
        </p>
      </div>
      <Link
        to="/dashboard/reliability"
        className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 py-2 text-sm font-medium underline-offset-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        View recovery evidence
      </Link>
    </section>
  );
}

export function BackupHealthWidget() {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="text-xs font-semibold uppercase tracking-wider">Backup status unavailable</p>
      <p className="mt-1">
        Automated backup status is not asserted by this application. Consult the governed recovery
        evidence and approved operations procedure.
      </p>
    </div>
  );
}

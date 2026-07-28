import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  listBackupRuns,
  runBackupNow,
  restoreFromLatestBackup,
  getBackupHealth,
} from "@/lib/backup.functions";

export function BackupsPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(listBackupRuns);
  const runFn = useServerFn(runBackupNow);
  const restoreFn = useServerFn(restoreFromLatestBackup);
  const healthFn = useServerFn(getBackupHealth);

  const { data: runs = [] } = useQuery({
    queryKey: ["backup-runs"],
    queryFn: () => listFn(),
    refetchInterval: 30_000,
  });
  const { data: health } = useQuery({
    queryKey: ["backup-health"],
    queryFn: () => healthFn(),
    refetchInterval: 30_000,
  });

  const run = useMutation({
    mutationFn: () => runFn({} as any),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backup-runs"] });
      qc.invalidateQueries({ queryKey: ["backup-health"] });
    },
  });

  const [confirmOpen, setConfirmOpen] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const restore = useMutation({
    mutationFn: (runId?: string) => restoreFn({ data: { confirm: "RESTORE" as const, runId } }),
    onSuccess: () => {
      setConfirmOpen(null);
      setConfirmText("");
      qc.invalidateQueries({ queryKey: ["backup-runs"] });
    },
  });

  return (
    <div className="space-y-6">
      <HealthBanner health={health} />

      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl">Backups</h2>
            <p className="text-sm text-muted-foreground">
              Daily snapshots with sha256 checksum verification per destination.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => run.mutate()}
              disabled={run.isPending}
              className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background"
            >
              {run.isPending ? "Running…" : "Run backup now"}
            </button>
            <button
              onClick={() => setConfirmOpen("latest")}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium"
            >
              Restore latest…
            </button>
          </div>
        </div>
        {run.data && (
          <pre className="mt-4 max-h-48 overflow-auto rounded-lg bg-muted/40 p-3 text-xs">
            {run.data.body}
          </pre>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="p-3">When</th>
              <th className="p-3">Status</th>
              <th className="p-3">Size</th>
              <th className="p-3">SHA-256</th>
              <th className="p-3">Destinations</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r: any) => (
              <tr key={r.id} className="border-t border-border align-top">
                <td className="p-3 text-xs whitespace-nowrap">
                  {new Date(r.created_at).toLocaleString()}
                </td>
                <td className="p-3">
                  <StatusBadge status={r.status} />
                </td>
                <td className="p-3 text-xs">{(r.bytes / 1024).toFixed(1)} KB</td>
                <td className="p-3 font-mono text-[10px] text-muted-foreground" title={r.sha256}>
                  {String(r.sha256).slice(0, 12)}…
                </td>
                <td className="p-3 text-xs">
                  <div className="flex flex-wrap gap-1">
                    {(r.destinations ?? []).map((d: any) => (
                      <span
                        key={d.name}
                        title={d.error ?? d.sha256 ?? ""}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          d.skipped
                            ? "bg-slate-100 text-slate-600"
                            : d.ok
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                        }`}
                      >
                        {d.name}
                        {d.verified ? " ✓" : ""}
                        {d.skipped ? " ·skip" : ""}
                      </span>
                    ))}
                  </div>
                  {r.error_message && (
                    <p className="mt-1 text-[10px] text-red-600">{r.error_message}</p>
                  )}
                </td>
                <td className="p-3">
                  <button onClick={() => setConfirmOpen(r.id)} className="text-xs underline">
                    Restore
                  </button>
                </td>
              </tr>
            ))}
            {runs.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-muted-foreground">
                  No backup runs yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl">
            <h3 className="font-display text-lg">Restore database</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              This will upsert all rows from snapshot{" "}
              <code>{confirmOpen === "latest" ? "latest" : confirmOpen.slice(0, 8)}</code> back into
              the database. Checksum is verified before any write. Type <b>RESTORE</b> to confirm.
            </p>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="mt-4 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              placeholder="RESTORE"
            />
            {restore.error && (
              <p className="mt-2 text-xs text-red-600">{(restore.error as Error).message}</p>
            )}
            {restore.data && (
              <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-muted/40 p-2 text-[10px]">
                {JSON.stringify(restore.data.report, null, 2)}
              </pre>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setConfirmOpen(null);
                  setConfirmText("");
                }}
                className="rounded-lg border border-border px-3 py-1.5 text-sm"
              >
                Cancel
              </button>
              <button
                disabled={confirmText !== "RESTORE" || restore.isPending}
                onClick={() => restore.mutate(confirmOpen === "latest" ? undefined : confirmOpen)}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {restore.isPending ? "Restoring…" : "Restore"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function BackupHealthWidget() {
  const healthFn = useServerFn(getBackupHealth);
  const { data } = useQuery({
    queryKey: ["backup-health"],
    queryFn: () => healthFn(),
    refetchInterval: 30_000,
  });
  if (!data) return null;
  const tone =
    data.alert.level === "critical"
      ? "border-red-300 bg-red-50 text-red-800"
      : data.alert.level === "warning"
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : "border-emerald-300 bg-emerald-50 text-emerald-800";
  return (
    <div className={`rounded-xl border p-4 text-sm ${tone}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider">Backup status</p>
          <p className="mt-1">{data.alert.message}</p>
        </div>
        {data.last && (
          <div className="text-right text-xs">
            <div>{new Date(data.last.created_at).toLocaleString()}</div>
            <div className="font-mono opacity-70">{String(data.last.sha256).slice(0, 10)}…</div>
          </div>
        )}
      </div>
    </div>
  );
}

function HealthBanner({ health }: { health: any }) {
  if (!health) return null;
  return <BackupHealthWidget />;
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "ok"
      ? "bg-emerald-100 text-emerald-700"
      : status === "partial"
        ? "bg-amber-100 text-amber-700"
        : "bg-red-100 text-red-700";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{status}</span>;
}

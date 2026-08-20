import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { listDbHotspots, resetDbHotspots, type Hotspot } from "@/lib/db-hotspots.functions";
import { checkIsAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/db-health")({ component: DbHealth });

function DbHealth() {
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const list = useServerFn(listDbHotspots);
  const reset = useServerFn(resetDbHotspots);
  const qc = useQueryClient();
  const q = useQuery<Hotspot[]>({
    queryKey: ["db-hotspots"],
    queryFn: () => list({ data: { limit: 50 } }),
    enabled: !!access.data?.isAdmin,
    refetchInterval: 15_000,
  });
  const m = useMutation({
    mutationFn: () => reset(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["db-hotspots"] }),
  });

  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Super-admin only.</p>
      </DashboardShell>
    );
  }

  const rows = q.data ?? [];
  const totalCalls = rows.reduce((a, r) => a + Number(r.calls || 0), 0);
  const totalMs = rows.reduce((a, r) => a + Number(r.total_ms || 0), 0);
  const hottest = rows.slice().sort((a, b) => Number(b.mean_ms) - Number(a.mean_ms))[0];

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header className="flex items-end justify-between">
          <div>
            <h1 className="font-display text-2xl">Database hotspots</h1>
            <p className="text-sm text-muted-foreground">
              Live snapshot from pg_stat_statements. Auto-refreshes every 15s.
            </p>
          </div>
          <button
            onClick={() => m.mutate()}
            className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
          >
            Reset statistics
          </button>
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Tracked queries" value={rows.length.toString()} />
          <Stat label="Total calls" value={totalCalls.toLocaleString()} />
          <Stat label="Total exec time" value={`${(totalMs / 1000).toFixed(1)} s`} />
        </div>

        {hottest && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            <p className="font-medium text-amber-300">Hottest query (mean {hottest.mean_ms} ms)</p>
            <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs text-amber-200">
              {hottest.query_preview}
            </pre>
          </div>
        )}

        <div className="overflow-auto rounded-xl border border-border">
          <table className="min-w-full text-xs">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2">Query</th>
                <th className="p-2">Calls</th>
                <th className="p-2">Mean ms</th>
                <th className="p-2">Max ms</th>
                <th className="p-2">Total ms</th>
                <th className="p-2">Cache / Disk</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const flag = Number(r.mean_ms) > 100 || Number(r.disk_reads) > Number(r.cache_hits);
                return (
                  <tr key={r.query_hash} className={flag ? "bg-red-500/10" : ""}>
                    <td className="max-w-[420px] p-2 font-mono text-[11px]">
                      <div className="truncate" title={r.query_preview}>
                        {r.query_preview}
                      </div>
                    </td>
                    <td className="p-2">{Number(r.calls).toLocaleString()}</td>
                    <td className="p-2">{r.mean_ms}</td>
                    <td className="p-2">{r.max_ms}</td>
                    <td className="p-2">{Number(r.total_ms).toFixed(0)}</td>
                    <td className="p-2">
                      {Number(r.cache_hits).toLocaleString()} /{" "}
                      {Number(r.disk_reads).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    No data yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import { getRetentionStatus, runPruneNow, type RetentionStatus } from "@/lib/retention.functions";

export const Route = createFileRoute("/_authenticated/admin/retention")({
  component: RetentionPage,
});

function fmt(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString();
}
function ago(d: string | null) {
  if (!d) return "never";
  const ms = Date.now() - new Date(d).getTime();
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return `${Math.floor(ms / 60_000)}m ago`;
  if (h < 48) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function RetentionPage() {
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const fetcher = useServerFn(getRetentionStatus);
  const prune = useServerFn(runPruneNow);
  const qc = useQueryClient();

  const q = useQuery<RetentionStatus>({
    queryKey: ["retention-status"],
    queryFn: () => fetcher(),
    enabled: !!access.data?.isAdmin,
    refetchInterval: 30_000,
  });
  const m = useMutation({
    mutationFn: () => prune(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["retention-status"] }),
  });

  if (access.isLoading)
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </DashboardShell>
    );
  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Super-admin only.</p>
      </DashboardShell>
    );
  }
  const d = q.data;
  const sec = d?.security;
  const secOk = sec?.failed === 0 && sec?.passed != null;
  const lastPrune = d?.lastPrune;
  const prunStale =
    !lastPrune || Date.now() - new Date(lastPrune.ran_at).getTime() > 36 * 3600 * 1000;

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header className="flex items-end justify-between">
          <div>
            <h1 className="font-display text-2xl">Retention & security audit</h1>
            <p className="text-sm text-muted-foreground">
              Observability table sizes, nightly prune status, and the latest infrastructure audit
              result.
            </p>
          </div>
          <button
            onClick={() => m.mutate()}
            disabled={m.isPending}
            className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
          >
            {m.isPending ? "Running…" : "Run prune now"}
          </button>
        </header>

        <section>
          <h2 className="mb-3 text-sm font-medium">Retention</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {d?.tables.map((t) => {
              const overCap = t.cap != null && t.rows > t.cap;
              return (
                <div key={t.name} className="rounded-md border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{t.name}</p>
                  <p className="font-display text-xl">{t.rows.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    keep {t.retentionDays}d · oldest {fmt(t.oldest)}
                  </p>
                  {t.cap != null && (
                    <p
                      className={`mt-1 text-xs ${overCap ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      cap {t.cap.toLocaleString()} {overCap ? "· OVER" : ""}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-sm font-medium">Last prune</h2>
          <div
            className={`rounded-md border p-4 ${prunStale ? "border-destructive/40 bg-destructive/5" : "border-border bg-card"}`}
          >
            {lastPrune ? (
              <>
                <p className="text-sm">
                  {fmt(lastPrune.ran_at)}{" "}
                  <span className="text-muted-foreground">({ago(lastPrune.ran_at)})</span>
                  {prunStale && (
                    <span className="ml-2 text-xs text-destructive">stale (&gt;36h)</span>
                  )}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  analytics −{lastPrune.analytics_deleted.toLocaleString()} · errors −
                  {lastPrune.errors_deleted.toLocaleString()} · notifications −
                  {lastPrune.notifications_deleted.toLocaleString()} · {lastPrune.duration_ms}ms ·
                  {lastPrune.ok ? " ok" : ` failed: ${lastPrune.error ?? "unknown"}`}
                </p>
              </>
            ) : (
              <p className="text-sm text-destructive">
                Prune has never run. Schedule with pg_cron.
              </p>
            )}
          </div>
          {d && d.recentPrunes.length > 1 && (
            <details className="mt-3 text-xs text-muted-foreground">
              <summary className="cursor-pointer">Recent runs ({d.recentPrunes.length})</summary>
              <ul className="mt-2 space-y-1">
                {d.recentPrunes.map((r) => (
                  <li key={r.ran_at}>
                    {fmt(r.ran_at)} — a−{r.analytics_deleted} e−{r.errors_deleted} n−
                    {r.notifications_deleted} {r.ok ? "✓" : "✗"}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-sm font-medium">Security audit (9.13–9.18)</h2>
          <div
            className={`rounded-md border p-4 ${
              sec?.ran_at == null
                ? "border-border bg-card"
                : secOk
                  ? "border-emerald-500/40 bg-emerald-500/5"
                  : "border-destructive/40 bg-destructive/5"
            }`}
          >
            {sec?.ran_at ? (
              <>
                <p className="text-sm">
                  Last run {fmt(sec.ran_at)}{" "}
                  <span className="text-muted-foreground">({ago(sec.ran_at)})</span>
                </p>
                <p className="mt-1 text-xs">
                  <span className="text-emerald-300">{sec.passed ?? 0} passed</span>
                  {" · "}
                  <span className={sec.failed ? "text-destructive" : "text-muted-foreground"}>
                    {sec.failed ?? 0} failed
                  </span>
                </p>
                {sec.output && (
                  <pre className="mt-3 max-h-64 overflow-auto rounded bg-muted p-3 text-xs">
                    {sec.output}
                  </pre>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No audit recorded yet. Run{" "}
                <code>scripts/remediate/security-audit-9.13-9.18.sh</code> from your deployment
                pipeline; it writes results to <code>platform_settings.security_audit_last</code>.
              </p>
            )}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

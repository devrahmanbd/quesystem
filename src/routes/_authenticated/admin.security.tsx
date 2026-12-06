import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import { listSecurityEvents, type SecurityEventRow } from "@/lib/admin.security.functions";
import { useState } from "react";
import {
  getAdminDomainHealth,
  triggerAdminDomainRecheck,
} from "@/lib/admin.domain-health.functions";
import type { DomainHealthSummary } from "@/lib/domain-health.server";

export const Route = createFileRoute("/_authenticated/admin/security")({
  component: AdminSecurityPage,
});

function AdminSecurityPage() {
  const [rechecking, setRechecking] = useState(false);
  const [recheckMsg, setRecheckMsg] = useState<string | null>(null);
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const listFn = useServerFn(listSecurityEvents);
  const domainHealthFn = useServerFn(getAdminDomainHealth);
  const recheckFn = useServerFn(triggerAdminDomainRecheck);
  const q = useQuery<SecurityEventRow[]>({
    queryKey: ["security-events"],
    queryFn: () => listFn({ data: { limit: 50 } }),
    enabled: !!access.data?.isAdmin,
  });
  const domainQ = useQuery<DomainHealthSummary>({
    queryKey: ["domain-health"],
    queryFn: () => domainHealthFn(),
    enabled: !!access.data?.isAdmin,
    refetchInterval: 60_000,
  });

  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Super-admin only.</p>
      </DashboardShell>
    );
  }

  const rows = q.data ?? [];
  const failClosed = rows.filter((r) => r.event === "abuse.rate_limit_fail_closed");
  const limitTriggered = rows.filter((r) => r.event === "abuse.rate_limit_triggered");

  const handleRecheck = async () => {
    setRechecking(true);
    setRecheckMsg(null);
    try {
      const out = await recheckFn();
      setRecheckMsg(
        `Rechecked ${out.rechecked}; revoked ${out.revoked}; still verified ${out.stillVerified}; unverifiable ${out.unverifiable}`,
      );
      domainQ.refetch();
    } catch (e) {
      setRecheckMsg(`Error: ${(e as Error).message}`);
    } finally {
      setRechecking(false);
    }
  };

  const riskColor = (risk: string) =>
    risk === "high" ? "text-red-400" : risk === "low" ? "text-amber-400" : "text-emerald-400";

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-2xl">Security audit surface</h1>
          <p className="text-sm text-muted-foreground">
            Append-only evidence trail. Super-admins only; tenant members cannot observe it.
          </p>
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Total events" value={rows.length.toString()} />
          <Stat label="Rate-limit failures" value={failClosed.length.toString()} />
          <Stat label="Rate-limit triggers" value={limitTriggered.length.toString()} />
        </div>

        {/* Phase 20: Domain health */}
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg">Domain health</h2>
            <button
              onClick={handleRecheck}
              disabled={rechecking}
              className="text-xs px-3 py-1.5 rounded bg-accent/20 hover:bg-accent/30 disabled:opacity-50 transition-colors"
            >
              {rechecking ? "Rechecking…" : "Recheck now"}
            </button>
          </div>
          {recheckMsg && <p className="text-xs text-muted-foreground mb-3">{recheckMsg}</p>}
          {domainQ.data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-4 mb-4">
                <MiniStat label="Total" value={domainQ.data.total} />
                <MiniStat label="Verified" value={domainQ.data.verified} tone="emerald" />
                <MiniStat label="Revoked" value={domainQ.data.revoked} tone="red" />
                <MiniStat label="Expiring ≤14d" value={domainQ.data.expiringSoon} tone="amber" />
              </div>
              <div className="overflow-auto max-h-[320px] rounded border border-border/50">
                <table className="min-w-full text-xs">
                  <thead className="bg-muted/50 text-left sticky top-0">
                    <tr>
                      <th className="p-2">Hostname</th>
                      <th className="p-2">Company</th>
                      <th className="p-2">Status</th>
                      <th className="p-2">Cert</th>
                      <th className="p-2">Risk</th>
                      <th className="p-2">Verified age</th>
                      <th className="p-2">Cert runway</th>
                      <th className="p-2">Last check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {domainQ.data.entries.map((e) => (
                      <tr key={e.id} className="border-t border-border/50">
                        <td className="p-2 font-mono">{e.hostname}</td>
                        <td className="p-2">
                          {e.companyName}{" "}
                          <span className="text-muted-foreground">({e.companySlug})</span>
                        </td>
                        <td className="p-2">{e.status}</td>
                        <td className="p-2">{e.certStatus ?? "—"}</td>
                        <td className={`p-2 font-semibold ${riskColor(e.revocationRisk)}`}>
                          {e.revocationRisk}
                        </td>
                        <td className="p-2">
                          {e.verificationAgeDays !== null ? `${e.verificationAgeDays}d` : "—"}
                        </td>
                        <td className="p-2">
                          {e.daysUntilCertExpiry !== null ? `${e.daysUntilCertExpiry}d` : "—"}
                        </td>
                        <td className="p-2 whitespace-nowrap">
                          {e.lastCheckedAt ? new Date(e.lastCheckedAt).toLocaleString() : "never"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Loading domain health…</p>
          )}
        </section>

        <div className="overflow-auto rounded-xl border border-border">
          <table className="min-w-full text-xs">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2">Created</th>
                <th className="p-2">Tenant</th>
                <th className="p-2">Event</th>
                <th className="p-2">Severity</th>
                <th className="p-2">IP</th>
                <th className="p-2">Payload</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border/50">
                  <td className="p-2 whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString()}
                  </td>
                  <td className="p-2 font-mono">{r.tenant_id?.slice(0, 8)}...</td>
                  <td className="p-2">{r.event}</td>
                  <td className="p-2">{r.severity}</td>
                  <td className="p-2 font-mono">{r.ip ?? "—"}</td>
                  <td className="p-2 max-w-[240px] truncate font-mono text-[11px]">
                    {r.payload ? JSON.stringify(r.payload) : "—"}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    No security events yet.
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

function MiniStat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  const toneClass =
    tone === "emerald"
      ? "text-emerald-400"
      : tone === "red"
        ? "text-red-400"
        : tone === "amber"
          ? "text-amber-400"
          : "";
  return (
    <div className="rounded-lg border border-border/50 p-3">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-0.5 font-display text-lg ${toneClass}`}>{value}</p>
    </div>
  );
}

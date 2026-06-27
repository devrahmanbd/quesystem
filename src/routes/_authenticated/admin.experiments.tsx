import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  getExperimentMetrics,
  exportExperimentCsv,
  type ExperimentRow,
} from "@/lib/experiments.functions";

export const Route = createFileRoute("/_authenticated/admin/experiments")({
  component: ExperimentsPage,
});

function ExperimentsPage() {
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const fetcher = useServerFn(getExperimentMetrics);
  const exporter = useServerFn(exportExperimentCsv);
  const [days, setDays] = useState(30);

  const q = useQuery<ExperimentRow[]>({
    queryKey: ["experiment-metrics", days],
    queryFn: () => fetcher({ data: { days } }),
    enabled: !!access.data?.isAdmin,
  });

  const summary = useMemo(() => {
    const rows = q.data ?? [];
    const variants = new Map<string, { events: number; visitors: Set<string>; byType: Record<string, number> }>();
    for (const r of rows) {
      const v = variants.get(r.ab_variant) ?? { events: 0, visitors: new Set(), byType: {} };
      v.events += Number(r.n);
      v.byType[r.event_type] = (v.byType[r.event_type] ?? 0) + Number(r.n);
      variants.set(r.ab_variant, v);
    }
    return Array.from(variants.entries()).map(([variant, v]) => ({
      variant,
      events: v.events,
      cta_clicks: v.byType["cta_click"] ?? 0,
      scroll_depth: v.byType["scroll_depth"] ?? 0,
      pricing_engage: v.byType["pricing_engage"] ?? 0,
      page_views: v.byType["page_view"] ?? 0,
    }));
  }, [q.data]);

  async function download() {
    const res = await exporter({ data: { days } });
    const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (access.isLoading)
    return <DashboardShell><p className="text-sm text-muted-foreground">Loading…</p></DashboardShell>;
  if (!access.data?.isAdmin)
    return <DashboardShell><p className="text-sm text-muted-foreground">Super-admin only.</p></DashboardShell>;

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl">A/B experiments</h1>
            <p className="text-sm text-muted-foreground">
              Landing CTA clicks, scroll depth, and pricing engagement segmented by ab_variant.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground">Window</label>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="rounded-md border border-border bg-background px-2 py-1.5 text-xs"
            >
              {[7, 14, 30, 60, 90].map((d) => (
                <option key={d} value={d}>last {d}d</option>
              ))}
            </select>
            <button
              onClick={download}
              disabled={!q.data?.length}
              className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
            >
              Export CSV
            </button>
          </div>
        </header>

        <section>
          <h2 className="mb-3 text-sm font-medium">Variant summary</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {summary.length === 0 && (
              <p className="text-xs text-muted-foreground">No events yet for the selected window.</p>
            )}
            {summary.map((s) => (
              <div key={s.variant} className="rounded-md border border-border bg-card p-4">
                <div className="flex items-baseline justify-between">
                  <p className="font-display text-lg">Variant {s.variant}</p>
                  <p className="text-xs text-muted-foreground">{s.events.toLocaleString()} events</p>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">CTA clicks</dt><dd className="text-right">{s.cta_clicks}</dd>
                  <dt className="text-muted-foreground">Pricing engage</dt><dd className="text-right">{s.pricing_engage}</dd>
                  <dt className="text-muted-foreground">Scroll depth</dt><dd className="text-right">{s.scroll_depth}</dd>
                  <dt className="text-muted-foreground">Page views</dt><dd className="text-right">{s.page_views}</dd>
                </dl>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-sm font-medium">Event breakdown</h2>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="min-w-full text-xs">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2">Variant</th>
                  <th className="px-3 py-2">Event</th>
                  <th className="px-3 py-2">ID / depth</th>
                  <th className="px-3 py-2">Page</th>
                  <th className="px-3 py-2 text-right">Count</th>
                  <th className="px-3 py-2 text-right">Visitors</th>
                  <th className="px-3 py-2">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {(q.data ?? []).map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="px-3 py-1.5 font-mono">{r.ab_variant}</td>
                    <td className="px-3 py-1.5">{r.event_type}</td>
                    <td className="px-3 py-1.5 font-mono">{r.event_id || "—"}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{r.page || "—"}</td>
                    <td className="px-3 py-1.5 text-right">{Number(r.n).toLocaleString()}</td>
                    <td className="px-3 py-1.5 text-right">{Number(r.visitors).toLocaleString()}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">
                      {r.last_seen ? new Date(r.last_seen).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
                {q.isLoading && (
                  <tr><td className="px-3 py-3 text-muted-foreground" colSpan={7}>Loading…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

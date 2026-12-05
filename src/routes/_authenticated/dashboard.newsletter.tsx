import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { listSubscribers, updateSubscriber, deleteSubscriber } from "@/lib/newsletter.functions";

export const Route = createFileRoute("/_authenticated/dashboard/newsletter")({
  component: NewsletterPage,
});

function NewsletterPage() {
  const listFn = useServerFn(listSubscribers);
  const updateFn = useServerFn(updateSubscriber);
  const deleteFn = useServerFn(deleteSubscriber);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data, isLoading } = useQuery({ queryKey: ["newsletter"], queryFn: () => listFn() });
  const subs = useMemo(() => data?.subscribers ?? [], [data?.subscribers]);
  const companyId = data?.companyId ?? "";

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    return subs.filter((r: any) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!s) return true;
      return [r.email, r.name, (r.tags ?? []).join(",")]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(s);
    });
  }, [subs, q, statusFilter]);

  const stats = useMemo(
    () => ({
      total: subs.length,
      active: subs.filter((s: any) => s.status === "subscribed").length,
      unsub: subs.filter((s: any) => s.status === "unsubscribed").length,
    }),
    [subs],
  );

  function exportCsv() {
    if (!filtered.length) return;
    const header = ["email", "name", "status", "source", "tags", "created_at"];
    const csv = [header.join(",")]
      .concat(
        filtered.map((r: any) =>
          [r.email, r.name ?? "", r.status, r.source ?? "", (r.tags ?? []).join("|"), r.created_at]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(","),
        ),
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  async function setStatus(id: string, status: "subscribed" | "unsubscribed") {
    await updateFn({ data: { id, status } });
    qc.invalidateQueries({ queryKey: ["newsletter"] });
  }
  async function remove(id: string) {
    if (!confirm("Delete this subscriber?")) return;
    await deleteFn({ data: { id } });
    qc.invalidateQueries({ queryKey: ["newsletter"] });
  }

  const embedSnippet = `<form onsubmit="event.preventDefault();fetch('/api/public/newsletter/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({companyId:'${companyId}',email:event.target.email.value,source:'embed'})}).then(()=>event.target.reset())">
  <input name="email" type="email" required placeholder="you@example.com" />
  <button type="submit">Subscribe</button>
</form>`;

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header>
          <h1 className="font-display text-3xl font-bold">Newsletter</h1>
          <p className="text-muted-foreground mt-1">
            Collect email signups and manage your subscriber list.
          </p>
        </header>

        <div className="grid grid-cols-3 gap-4">
          <Stat label="Total" value={stats.total} />
          <Stat label="Subscribed" value={stats.active} />
          <Stat label="Unsubscribed" value={stats.unsub} />
        </div>

        <section className="rounded-lg border border-border bg-card p-6">
          <h2 className="font-semibold mb-3">Signup form snippet</h2>
          <p className="text-sm text-muted-foreground mb-3">
            Paste this anywhere on your site. Submissions land in this list automatically.
          </p>
          <pre className="text-xs bg-muted p-3 rounded overflow-x-auto">
            <code>{embedSnippet}</code>
          </pre>
          <button
            onClick={() => navigator.clipboard.writeText(embedSnippet)}
            className="mt-3 text-sm underline"
          >
            Copy snippet
          </button>
        </section>

        <section className="rounded-lg border border-border bg-card">
          <div className="flex flex-wrap gap-2 p-4 border-b border-border">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search email, name, tags…"
              className="flex-1 min-w-[200px] rounded border border-border bg-background px-3 py-2 text-sm"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All statuses</option>
              <option value="subscribed">Subscribed</option>
              <option value="unsubscribed">Unsubscribed</option>
              <option value="pending">Pending</option>
            </select>
            <button
              onClick={exportCsv}
              className="rounded bg-primary text-primary-foreground px-4 py-2 text-sm"
            >
              Export CSV
            </button>
          </div>
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">Loading…</div>
          ) : !filtered.length ? (
            <div className="p-8 text-center text-muted-foreground">No subscribers yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/30">
                  <tr className="text-left">
                    <th className="p-3">Email</th>
                    <th className="p-3">Name</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Source</th>
                    <th className="p-3">Added</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r: any) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="p-3 font-mono">{r.email}</td>
                      <td className="p-3">{r.name ?? "—"}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-xs ${
                            r.status === "subscribed"
                              ? "bg-green-500/15 text-green-300"
                              : r.status === "unsubscribed"
                                ? "bg-red-500/15 text-red-300"
                                : "bg-yellow-500/15 text-yellow-300"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="p-3 text-muted-foreground">{r.source ?? "—"}</td>
                      <td className="p-3 text-muted-foreground">
                        {new Date(r.created_at).toLocaleDateString()}
                      </td>
                      <td className="p-3 text-right space-x-2">
                        {r.status === "subscribed" ? (
                          <button
                            onClick={() => setStatus(r.id, "unsubscribed")}
                            className="text-xs underline"
                          >
                            Unsubscribe
                          </button>
                        ) : (
                          <button
                            onClick={() => setStatus(r.id, "subscribed")}
                            className="text-xs underline"
                          >
                            Resubscribe
                          </button>
                        )}
                        <button
                          onClick={() => remove(r.id)}
                          className="text-xs text-red-600 underline"
                        >
                          Delete
                        </button>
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

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="text-xs text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className="font-display text-3xl font-bold mt-1">{value}</div>
    </div>
  );
}

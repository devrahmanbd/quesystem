import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  listOpenAbuseReports,
  listBlocklistEntries,
  reviewAbuseReport,
  adminAddBlocklistEntry,
  type AbuseReportRow,
  type BlocklistRow,
} from "@/lib/admin.moderation.functions";

export const Route = createFileRoute("/_authenticated/admin/moderation")({
  component: AdminModerationPage,
});

type Tab = "reports" | "blocklist" | "add-entry";

function AdminModerationPage() {
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const [tab, setTab] = useState<Tab>("reports");
  const qc = useQueryClient();

  const reportsFn = useServerFn(listOpenAbuseReports);
  const blocklistFn = useServerFn(listBlocklistEntries);
  const reviewFn = useServerFn(reviewAbuseReport);
  const addEntryFn = useServerFn(adminAddBlocklistEntry);

  const reportsQ = useQuery<AbuseReportRow[]>({
    queryKey: ["abuse-reports-open"],
    queryFn: () => reportsFn({ data: { limit: 50 } }),
    enabled: !!access.data?.isAdmin && tab === "reports",
  });

  const blocklistQ = useQuery<BlocklistRow[]>({
    queryKey: ["blocklist-entries"],
    queryFn: () => blocklistFn({ data: { limit: 100 } }),
    enabled: !!access.data?.isAdmin && (tab === "blocklist" || tab === "add-entry"),
  });

  const reviewMutation = useMutation({
    mutationFn: (vars: { reportId: string; action: "ignore" | "block_email" | "block_domain" }) =>
      reviewFn({ data: vars }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["abuse-reports-open"] });
      qc.invalidateQueries({ queryKey: ["blocklist-entries"] });
    },
  });

  const [addForm, setAddForm] = useState({
    tenantId: "",
    scope: "global" as "global" | "org",
    entryType: "email" as "email" | "domain",
    entryValue: "",
    reason: "",
  });
  const [addError, setAddError] = useState<string | null>(null);

  const handleAdd = () => {
    if (!addForm.tenantId || !addForm.entryValue || !addForm.reason) {
      setAddError("Fill in tenant ID, entry value, and reason.");
      return;
    }
    addEntryFn({ data: addForm })
      .then(() => {
        setAddError(null);
        setAddForm({
          tenantId: "",
          scope: "global",
          entryType: "email",
          entryValue: "",
          reason: "",
        });
        qc.invalidateQueries({ queryKey: ["blocklist-entries"] });
      })
      .catch((e) => setAddError(e.message));
  };

  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Super-admin only.</p>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-2xl">Abuse moderation</h1>
          <p className="text-sm text-muted-foreground">
            Review flagged bookings, apply blocklist entries, and manage the platform-wide abuse
            pipeline.
          </p>
        </header>

        {/* Tab bar */}
        <div className="flex gap-1 border-b border-border">
          {(["reports", "blocklist", "add-entry"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                tab === t
                  ? "border-b-2 border-[--qf-acid] text-[--qf-ink]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "reports"
                ? `Open reports (${reportsQ.data?.length ?? 0})`
                : t === "blocklist"
                  ? `Blocklist (${blocklistQ.data?.length ?? 0})`
                  : "Add entry"}
            </button>
          ))}
        </div>

        {/* Reports tab */}
        {tab === "reports" && (
          <div className="overflow-auto rounded-xl border border-border">
            <table className="min-w-full text-xs">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Reported</th>
                  <th className="p-2">Reporter</th>
                  <th className="p-2">Booking ID</th>
                  <th className="p-2">Tenant</th>
                  <th className="p-2">Reason</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(reportsQ.data ?? []).map((r) => (
                  <tr key={r.id} className="border-t border-border/50">
                    <td className="p-2 whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="p-2">
                      {r.reported_by_email} ({r.reported_by_role})
                    </td>
                    <td className="p-2 font-mono">{r.booking_id.slice(0, 8)}…</td>
                    <td className="p-2 font-mono">{r.tenant_id.slice(0, 8)}…</td>
                    <td className="p-2 max-w-[200px] truncate">{r.reason}</td>
                    <td className="p-2 whitespace-nowrap">
                      <button
                        onClick={() => reviewMutation.mutate({ reportId: r.id, action: "ignore" })}
                        disabled={reviewMutation.isPending}
                        className="mr-1 rounded border border-border px-2 py-0.5 text-[10px] hover:bg-muted"
                      >
                        Ignore
                      </button>
                      <button
                        onClick={() =>
                          reviewMutation.mutate({ reportId: r.id, action: "block_email" })
                        }
                        disabled={reviewMutation.isPending}
                        className="mr-1 rounded border border-red-300 px-2 py-0.5 text-[10px] text-red-700 hover:bg-red-50"
                      >
                        Block email
                      </button>
                      <button
                        onClick={() =>
                          reviewMutation.mutate({ reportId: r.id, action: "block_domain" })
                        }
                        disabled={reviewMutation.isPending}
                        className="rounded border border-red-500 px-2 py-0.5 text-[10px] text-red-800 hover:bg-red-50"
                      >
                        Block domain
                      </button>
                    </td>
                  </tr>
                ))}
                {(reportsQ.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No open abuse reports.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Blocklist tab */}
        {tab === "blocklist" && (
          <div className="overflow-auto rounded-xl border border-border">
            <table className="min-w-full text-xs">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Added</th>
                  <th className="p-2">Scope</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Value</th>
                  <th className="p-2">Tenant</th>
                  <th className="p-2">Reason</th>
                  <th className="p-2">Creator</th>
                </tr>
              </thead>
              <tbody>
                {(blocklistQ.data ?? []).map((b) => (
                  <tr key={b.id} className="border-t border-border/50">
                    <td className="p-2 whitespace-nowrap">
                      {new Date(b.created_at).toLocaleString()}
                    </td>
                    <td className="p-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${b.scope === "global" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}
                      >
                        {b.scope}
                      </span>
                    </td>
                    <td className="p-2">{b.entry_type}</td>
                    <td className="p-2 font-mono">{b.entry_value}</td>
                    <td className="p-2 font-mono">{b.tenant_id.slice(0, 8)}…</td>
                    <td className="p-2 max-w-[200px] truncate">{b.reason}</td>
                    <td className="p-2 font-mono">{b.created_by.slice(0, 8)}…</td>
                  </tr>
                ))}
                {(blocklistQ.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      No blocklist entries.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Add entry tab */}
        {tab === "add-entry" && (
          <div className="max-w-xl space-y-4 rounded-xl border border-border p-6">
            <h2 className="font-display text-lg">Add blocklist entry</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs">
                Tenant ID
                <input
                  type="text"
                  value={addForm.tenantId}
                  onChange={(e) => setAddForm({ ...addForm, tenantId: e.target.value })}
                  className="mt-1 w-full rounded border border-border px-2 py-1.5 font-mono text-xs"
                  placeholder="uuid"
                />
              </label>
              <label className="text-xs">
                Scope
                <select
                  value={addForm.scope}
                  onChange={(e) =>
                    setAddForm({ ...addForm, scope: e.target.value as "global" | "org" })
                  }
                  className="mt-1 w-full rounded border border-border px-2 py-1.5 text-xs"
                >
                  <option value="global">Global (platform)</option>
                  <option value="org">Org-level</option>
                </select>
              </label>
              <label className="text-xs">
                Entry type
                <select
                  value={addForm.entryType}
                  onChange={(e) =>
                    setAddForm({ ...addForm, entryType: e.target.value as "email" | "domain" })
                  }
                  className="mt-1 w-full rounded border border-border px-2 py-1.5 text-xs"
                >
                  <option value="email">Email</option>
                  <option value="domain">Domain</option>
                </select>
              </label>
              <label className="text-xs">
                Entry value
                <input
                  type="text"
                  value={addForm.entryValue}
                  onChange={(e) => setAddForm({ ...addForm, entryValue: e.target.value })}
                  className="mt-1 w-full rounded border border-border px-2 py-1.5 font-mono text-xs"
                  placeholder="spam@example.com or example.com"
                />
              </label>
              <label className="col-span-2 text-xs">
                Reason
                <input
                  type="text"
                  value={addForm.reason}
                  onChange={(e) => setAddForm({ ...addForm, reason: e.target.value })}
                  className="mt-1 w-full rounded border border-border px-2 py-1.5 text-xs"
                  placeholder="Why is this blocked?"
                />
              </label>
            </div>
            {addError && <p className="text-xs text-red-600">{addError}</p>}
            <button
              onClick={handleAdd}
              className="rounded bg-[--qf-acid] px-4 py-2 text-sm font-medium text-[--qf-ink] hover:opacity-90"
            >
              Add to blocklist
            </button>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

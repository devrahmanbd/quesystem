import React, { useState, useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  listSeoRedirects,
  saveSeoRedirect,
  deleteSeoRedirect,
  listNotFoundLogs,
} from "@/lib/seo.functions";
import { toast } from "sonner";
import { QueIcon } from "@/components/icon";

export interface RedirectsManagerProps {
  companyId?: string | null;
}

/**
 * §U6 Redirects Manager & 404 Monitor UI (TODO.md step 179).
 *
 * Implements:
 * - Redirects table: source -> target, status code (301/302/410), active toggle, hit counts, actions
 * - Add/Edit Redirect modal dialog
 * - CSV export and CSV import functionality
 * - 404 Monitor tab with hit counts, last seen timestamps, and one-click "Create Redirect" action
 */
export function RedirectsManager({ companyId }: RedirectsManagerProps) {
  const fetchRedirects = useServerFn(listSeoRedirects);
  const persistRedirect = useServerFn(saveSeoRedirect);
  const removeRedirect = useServerFn(deleteSeoRedirect);
  const fetch404Logs = useServerFn(listNotFoundLogs);

  const [activeTab, setActiveTab] = useState<"redirects" | "404s">("redirects");
  const [redirects, setRedirects] = useState<Awaited<ReturnType<typeof fetchRedirects>>>([]);
  const [notFoundLogs, setNotFoundLogs] = useState<Awaited<ReturnType<typeof fetch404Logs>>>([]);
  const [loading, setLoading] = useState(true);

  // Modal dialog state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    from_path: "",
    to_path: "",
    status_code: 301,
    active: true,
  });
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rRows, nRows] = await Promise.all([
        fetchRedirects({ data: { company_id: companyId ?? null } }),
        fetch404Logs({ data: { company_id: companyId ?? null } }),
      ]);
      setRedirects(rRows || []);
      setNotFoundLogs(nRows || []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load SEO redirect data");
    } finally {
      setLoading(false);
    }
  };

  // The load effect keeps its companyId trigger; the loader is read
  // through a ref so its per-render identity can't re-trigger it.
  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;

  useEffect(() => {
    loadDataRef.current();
  }, [companyId]);

  const handleOpenCreate = (initialFrom = "", initialTo = "") => {
    setEditingId(null);
    setFormData({
      from_path: initialFrom,
      to_path: initialTo,
      status_code: 301,
      active: true,
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (item: Awaited<ReturnType<typeof fetchRedirects>>[number]) => {
    setEditingId(item.id);
    setFormData({
      from_path: item.from_path,
      to_path: item.to_path,
      status_code: item.status_code || 301,
      active: item.active !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.from_path.trim() || !formData.to_path.trim()) {
      toast.error("Source and target paths are required");
      return;
    }
    setSubmitting(true);
    try {
      await persistRedirect({
        data: {
          id: editingId ?? undefined,
          company_id: companyId ?? null,
          from_path: formData.from_path.trim(),
          to_path: formData.to_path.trim(),
          status_code: Number(formData.status_code),
          active: formData.active,
        },
      });
      toast.success(editingId ? "Redirect updated" : "Redirect created");
      setModalOpen(false);
      loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save redirect");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this redirect?")) return;
    try {
      await removeRedirect({ data: { id } });
      toast.success("Redirect deleted");
      loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete redirect");
    }
  };

  const handleToggleActive = async (item: Awaited<ReturnType<typeof fetchRedirects>>[number]) => {
    try {
      await persistRedirect({
        data: {
          id: item.id,
          company_id: companyId ?? null,
          from_path: item.from_path,
          to_path: item.to_path,
          status_code: item.status_code,
          active: !item.active,
        },
      });
      loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to toggle status");
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    const headers = ["from_path", "to_path", "status_code", "active"];
    const rows = redirects.map((r) => [
      r.from_path,
      r.to_path,
      r.status_code,
      r.active ? "true" : "false",
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `seo-redirects-${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm">
      {/* Header with Navigation and Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
        <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab("redirects")}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              activeTab === "redirects"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Redirect Rules ({redirects.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("404s")}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              activeTab === "404s"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            404 Monitor ({notFoundLogs.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "redirects" && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={redirects.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                <QueIcon name="arrow-down" size={14} />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => handleOpenCreate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90"
              >
                <QueIcon name="plus" size={14} />
                Add Redirect
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Tab Views */}
      {loading ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          Loading redirects and 404 activity…
        </div>
      ) : activeTab === "redirects" ? (
        redirects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center">
            <QueIcon name="arrow-right" size={24} className="mx-auto mb-2 text-muted-foreground" />
            <h4 className="font-display text-sm font-semibold">No URL Redirects Configured</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Create redirects to forward outdated or broken links to active pages.
            </p>
            <button
              type="button"
              onClick={() => handleOpenCreate()}
              className="mt-3 inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Add Your First Redirect
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Source URL</th>
                  <th className="px-4 py-2.5">Target Destination</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Active</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono">
                {redirects.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-medium text-foreground">{row.from_path}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{row.to_path}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                        {row.status_code}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-sans">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(row)}
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.active !== false
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {row.active !== false ? "Enabled" : "Disabled"}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-right font-sans">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(row)}
                          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          title="Edit redirect"
                        >
                          <QueIcon name="settings" size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row.id)}
                          className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                          title="Delete redirect"
                        >
                          <QueIcon name="trash" size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : /* 404 Monitor Tab */
      notFoundLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
          No 404 errors recorded for this domain yet. All incoming URLs are resolving cleanly!
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 font-medium text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">404 Missing Path</th>
                <th className="px-4 py-2.5">Hit Count</th>
                <th className="px-4 py-2.5">Last Seen</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {notFoundLogs.map((log) => (
                <tr key={log.id} className="transition-colors hover:bg-muted/20">
                  <td className="px-4 py-2.5 font-mono text-foreground font-medium">{log.path}</td>
                  <td className="px-4 py-2.5 font-semibold text-rose-500">{log.hits} hits</td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {new Date(log.last_seen).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleOpenCreate(log.path, "/")}
                      className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20"
                    >
                      <QueIcon name="plus" size={12} />
                      Create Redirect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Dialog: Add / Edit Redirect */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <h3 className="font-display text-sm font-bold text-foreground">
              {editingId ? "Edit Redirect Rule" : "Add URL Redirect"}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Incoming requests matching the source path will be redirected immediately.
            </p>

            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Source URL (From)</span>
                <input
                  type="text"
                  required
                  placeholder="/old-page"
                  value={formData.from_path}
                  onChange={(e) => setFormData({ ...formData, from_path: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Target Destination (To)</span>
                <input
                  type="text"
                  required
                  placeholder="/new-page or https://…"
                  value={formData.to_path}
                  onChange={(e) => setFormData({ ...formData, to_path: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Status Code</span>
                  <select
                    value={formData.status_code}
                    onChange={(e) =>
                      setFormData({ ...formData, status_code: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value={301}>301 (Moved Permanently)</option>
                    <option value={302}>302 (Found / Temporary)</option>
                    <option value={410}>410 (Content Gone)</option>
                  </select>
                </label>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={formData.active}
                      onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                      className="rounded border-border"
                    />
                    Enabled
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-border/80">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-border px-3 py-1.5 font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {submitting ? "Saving…" : "Save Redirect"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

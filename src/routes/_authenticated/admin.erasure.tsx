/**
 * Admin erasure management page — GDPR Article 17 erasure pipeline.
 *
 * Super-admin-only dashboard for managing data erasure requests:
 *   - Stats grid: total, pending, completed, failed requests
 *   - Recent requests table with status badges
 *   - Create new erasure request form (customer / tenant / retention)
 *   - Confirm and execute confirmed requests
 *
 * Phase 29 of TODO-HARDENING.md.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  getErasureOverview,
  createAdminErasureRequest,
  confirmAdminErasureRequest,
  executeAdminErasure,
  type ErasureOverview,
} from "@/lib/admin.erasure.functions";

export const Route = createFileRoute("/_authenticated/admin/erasure")({
  component: AdminErasurePage,
});

/** Status badge color mapping. */
function statusColor(status: string): string {
  switch (status) {
    case "requested":
      return "border-amber-300 text-amber-700";
    case "confirmed":
      return "border-blue-300 text-blue-700";
    case "processing":
      return "border-violet-300 text-violet-700";
    case "completed":
      return "border-emerald-300 text-emerald-700";
    case "failed":
      return "border-red-300 text-red-700";
    case "expired":
      return "border-muted-foreground/30 text-muted-foreground";
    default:
      return "border-muted-foreground/30 text-muted-foreground";
  }
}

/** Human-readable request type. */
function requestTypeLabel(type: string): string {
  switch (type) {
    case "customer_erasure":
      return "Customer erasure";
    case "tenant_deletion":
      return "Tenant deletion";
    case "retention_prune":
      return "Retention prune";
    default:
      return type;
  }
}

function AdminErasurePage() {
  const queryClient = useQueryClient();
  const access = useQuery({ queryKey: ["is-admin"], queryFn: () => checkIsAdmin() });
  const overviewFn = useServerFn(getErasureOverview);
  const createFn = useServerFn(createAdminErasureRequest);
  const confirmFn = useServerFn(confirmAdminErasureRequest);
  const executeFn = useServerFn(executeAdminErasure);

  // Form state
  const [newTenantId, setNewTenantId] = useState("");
  const [newRequestType, setNewRequestType] = useState<
    "customer_erasure" | "tenant_deletion" | "retention_prune"
  >("customer_erasure");
  const [newSubjectEmail, setNewSubjectEmail] = useState("");
  const [newSubjectId, setNewSubjectId] = useState("");
  const [confirmToken, setConfirmToken] = useState("");
  const [createdRequestId, setCreatedRequestId] = useState<string | null>(null);

  // Queries
  const q = useQuery<ErasureOverview>({
    queryKey: ["admin-erasure-overview"],
    queryFn: () => overviewFn({ data: { tenantId: "", limit: 50 } }),
    enabled: !!access.data?.isAdmin,
    refetchInterval: 15_000,
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (vars: {
      tenantId: string;
      requestType: string;
      subjectEmail?: string;
      subjectId?: string;
    }) => createFn({ data: vars }),
    onSuccess: (data) => {
      setCreatedRequestId(data.requestId);
      setConfirmToken(data.confirmToken);
      queryClient.invalidateQueries({ queryKey: ["admin-erasure-overview"] });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (vars: { requestId: string; confirmToken: string }) => confirmFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-erasure-overview"] });
      setCreatedRequestId(null);
      setConfirmToken("");
    },
  });

  const executeMutation = useMutation({
    mutationFn: (vars: { requestId: string }) => executeFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-erasure-overview"] });
    },
  });

  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground p-6">Super-admin only.</p>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="space-y-6 p-6">
        {/* Header */}
        <div>
          <h1 className="font-display text-2xl">Data Erasure (GDPR Article 17)</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage GDPR erasure requests. Tier 1 PII is deleted; Tier 2 audit records are preserved
            but masked.
          </p>
        </div>

        {/* Stats grid */}
        {q.data && (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Total requests</p>
              <p className="font-display text-xl mt-1">{q.data.stats.totalRequests}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Pending</p>
              <p
                className={`font-display text-xl mt-1 ${q.data.stats.pendingRequests > 0 ? "text-amber-600" : ""}`}
              >
                {q.data.stats.pendingRequests}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Completed</p>
              <p
                className={`font-display text-xl mt-1 ${q.data.stats.completedRequests > 0 ? "text-emerald-600" : ""}`}
              >
                {q.data.stats.completedRequests}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Failed</p>
              <p
                className={`font-display text-xl mt-1 ${q.data.stats.failedRequests > 0 ? "text-red-600" : ""}`}
              >
                {q.data.stats.failedRequests}
              </p>
            </div>
          </section>
        )}

        {/* Create new request */}
        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="font-display text-lg">Create Erasure Request</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-xs">
              Tenant ID
              <input
                type="text"
                value={newTenantId}
                onChange={(e) => setNewTenantId(e.target.value)}
                placeholder="e.g. a1b2c3d4-..."
                className="mt-1 w-full rounded border border-border px-2 py-1.5 font-mono text-xs"
              />
            </label>
            <label className="text-xs">
              Request Type
              <select
                value={newRequestType}
                onChange={(e) => setNewRequestType(e.target.value as typeof newRequestType)}
                className="mt-1 w-full rounded border border-border px-2 py-1.5 text-xs"
              >
                <option value="customer_erasure">Customer erasure</option>
                <option value="tenant_deletion">Tenant deletion</option>
                <option value="retention_prune">Retention prune</option>
              </select>
            </label>
            <label className="text-xs">
              Subject Email (optional)
              <input
                type="email"
                value={newSubjectEmail}
                onChange={(e) => setNewSubjectEmail(e.target.value)}
                placeholder="customer@example.com"
                className="mt-1 w-full rounded border border-border px-2 py-1.5 text-xs"
              />
            </label>
            <label className="text-xs">
              Subject ID (optional)
              <input
                type="text"
                value={newSubjectId}
                onChange={(e) => setNewSubjectId(e.target.value)}
                placeholder="e.g. c1d2e3f4-..."
                className="mt-1 w-full rounded border border-border px-2 py-1.5 font-mono text-xs"
              />
            </label>
          </div>
          <button
            onClick={() =>
              createMutation.mutate({
                tenantId: newTenantId,
                requestType: newRequestType,
                subjectEmail: newSubjectEmail || undefined,
                subjectId: newSubjectId || undefined,
              })
            }
            disabled={!newTenantId || createMutation.isPending}
            className="rounded bg-[--qf-acid] px-4 py-2 text-sm font-medium text-[--qf-ink] hover:opacity-90 disabled:opacity-50"
          >
            {createMutation.isPending ? "Creating..." : "Create Request"}
          </button>
          {createMutation.isError && (
            <p className="text-sm text-red-600">{String(createMutation.error)}</p>
          )}
        </section>

        {/* Confirm/execute flow */}
        {createdRequestId && (
          <section className="rounded-xl border border-border bg-card p-6 space-y-4">
            <h2 className="font-display text-lg">Confirm & Execute</h2>
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Request ID</p>
              <p className="font-mono text-xs bg-muted px-3 py-2 rounded">{createdRequestId}</p>
            </div>
            <div className="space-y-2">
              <label className="text-xs">
                Confirmation Token
                <input
                  type="text"
                  value={confirmToken}
                  onChange={(e) => setConfirmToken(e.target.value)}
                  placeholder="Paste the confirmation token"
                  className="mt-1 w-full rounded border border-border px-2 py-1.5 font-mono text-xs"
                />
              </label>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() =>
                  confirmMutation.mutate({ requestId: createdRequestId, confirmToken })
                }
                disabled={!confirmToken || confirmMutation.isPending}
                className="rounded border border-blue-300 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
              >
                {confirmMutation.isPending ? "Confirming..." : "Confirm"}
              </button>
              <button
                onClick={() => executeMutation.mutate({ requestId: createdRequestId })}
                disabled={executeMutation.isPending}
                className="rounded border border-red-500 px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50 disabled:opacity-50"
              >
                {executeMutation.isPending ? "Executing..." : "Execute"}
              </button>
            </div>
            {confirmMutation.isError && (
              <p className="text-sm text-red-600">{String(confirmMutation.error)}</p>
            )}
            {executeMutation.isError && (
              <p className="text-sm text-red-600">{String(executeMutation.error)}</p>
            )}
            {executeMutation.isSuccess && (
              <p className="text-sm text-emerald-700">
                Erasure completed: {executeMutation.data.tablesTouched.join(", ")} (
                {executeMutation.data.rowsAffected} rows)
              </p>
            )}
          </section>
        )}

        {/* Recent requests table */}
        {q.data && (
          <section className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="p-4 border-b border-border">
              <h2 className="font-display text-lg">Recent Requests</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="p-2">ID</th>
                    <th className="p-2">Type</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Rows</th>
                    <th className="p-2">Tables</th>
                    <th className="p-2">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.recentRequests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-muted-foreground">
                        No erasure requests yet.
                      </td>
                    </tr>
                  ) : (
                    q.data.recentRequests.map((req) => (
                      <tr key={req.id} className="border-b border-border/50">
                        <td className="p-2 font-mono">{req.id.slice(0, 8)}…</td>
                        <td className="p-2">{requestTypeLabel(req.request_type)}</td>
                        <td className="p-2">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[10px] ${statusColor(req.status)}`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="p-2">{req.rows_affected}</td>
                        <td className="p-2 font-mono max-w-[200px] truncate">
                          {req.tables_touched}
                        </td>
                        <td className="p-2">{new Date(req.requested_at).toLocaleDateString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}

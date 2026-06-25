import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  checkIsAdmin,
  listTenants,
  setTenantSuspension,
  listPlans,
  setTenantPlan,
  listAuditLog,
  listAllPlans,
  upsertPlan,
  deletePlan,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({ component: AdminPage });

function AdminPage() {
  const check = useServerFn(checkIsAdmin);
  const { data: access, isLoading } = useQuery({ queryKey: ["is-admin"], queryFn: () => check() });

  if (isLoading) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Checking access…</p>
      </DashboardShell>
    );
  }
  if (!access?.isAdmin) {
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <h1 className="font-display text-2xl">Restricted area</h1>
          <p className="mt-2 text-sm text-muted-foreground">You don't have super admin access.</p>
        </div>
      </DashboardShell>
    );
  }
  return (
    <DashboardShell>
      <AdminConsole />
    </DashboardShell>
  );
}

function AdminConsole() {
  const [tab, setTab] = useState<"tenants" | "plans" | "audit">("tenants");
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Platform admin</p>
        <h1 className="mt-2 font-display text-3xl">Super admin console</h1>
      </div>
      <div className="flex gap-2 border-b border-border">
        {(["tenants", "plans", "audit"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize ${tab === t ? "border-b-2 border-foreground font-medium" : "text-muted-foreground"}`}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "tenants" && <TenantsPanel />}
      {tab === "plans" && <PlansPanel />}
      {tab === "audit" && <AuditPanel />}
    </div>
  );
}

function TenantsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listTenants);
  const plansFn = useServerFn(listPlans);
  const suspend = useServerFn(setTenantSuspension);
  const setPlan = useServerFn(setTenantPlan);

  const { data: tenants } = useQuery({ queryKey: ["admin-tenants"], queryFn: () => list() });
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });

  const suspendM = useMutation({
    mutationFn: (v: { companyId: string; suspended: boolean; reason?: string }) =>
      suspend({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-tenants"] }),
  });
  const planM = useMutation({
    mutationFn: (v: { companyId: string; planId: string }) => setPlan({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-tenants"] }),
  });

  return (
    <div className="rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Tenant</th>
            <th className="px-4 py-3">Slug</th>
            <th className="px-4 py-3">Plan</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tenants?.map((t: any) => {
            const sub = t.subscriptions?.[0];
            return (
              <tr key={t.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 font-medium">{t.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{t.slug}</td>
                <td className="px-4 py-3">
                  <select
                    className="rounded border border-border bg-background px-2 py-1 text-xs"
                    value={sub?.plans?.code ? plans?.find((p: any) => p.code === sub.plans.code)?.id ?? "" : ""}
                    onChange={(e) =>
                      e.target.value && planM.mutate({ companyId: t.id, planId: e.target.value })
                    }
                  >
                    <option value="">— set plan —</option>
                    {plans?.map((p: any) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  {t.is_suspended ? (
                    <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                      Suspended
                    </span>
                  ) : (
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-600">
                      Active
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() =>
                      suspendM.mutate({
                        companyId: t.id,
                        suspended: !t.is_suspended,
                        reason: t.is_suspended ? undefined : "Admin action",
                      })
                    }
                    className="text-xs underline"
                  >
                    {t.is_suspended ? "Unsuspend" : "Suspend"}
                  </button>
                </td>
              </tr>
            );
          })}
          {tenants?.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                No tenants yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function PlansPanel() {
  const plansFn = useServerFn(listPlans);
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {plans?.map((p: any) => (
        <div key={p.id} className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs uppercase text-muted-foreground">{p.code}</p>
          <h3 className="mt-1 font-display text-xl">{p.name}</h3>
          <p className="mt-2 text-2xl font-semibold">
            ${(p.price_cents / 100).toFixed(0)}
            <span className="text-sm font-normal text-muted-foreground">/mo</span>
          </p>
          <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
            <li>Bookings: {p.max_bookings_per_month ?? "Unlimited"}</li>
            <li>Staff: {p.max_staff ?? "Unlimited"}</li>
            {Object.entries(p.features ?? {}).map(([k, v]) => (
              <li key={k}>
                {k}: {v ? "✓" : "—"}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AuditPanel() {
  const auditFn = useServerFn(listAuditLog);
  const { data: log } = useQuery({ queryKey: ["audit-log"], queryFn: () => auditFn() });
  return (
    <div className="rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">When</th>
            <th className="px-4 py-3">Action</th>
            <th className="px-4 py-3">Target</th>
            <th className="px-4 py-3">Metadata</th>
          </tr>
        </thead>
        <tbody>
          {log?.map((row: any) => (
            <tr key={row.id} className="border-b border-border last:border-0">
              <td className="px-4 py-3 text-muted-foreground">
                {new Date(row.created_at).toLocaleString()}
              </td>
              <td className="px-4 py-3 font-mono text-xs">{row.action}</td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {row.target_type} {row.target_id?.slice(0, 8)}
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {JSON.stringify(row.metadata)}
              </td>
            </tr>
          ))}
          {log?.length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                No activity yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

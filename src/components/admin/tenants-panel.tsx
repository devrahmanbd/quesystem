/** Wave 3: Tenants — server-paginated directory + detail + governed actions. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listPlans } from "@/lib/admin.functions";
import {
  adminGrantEntitlementOverride,
  adminRevokeEntitlementOverride,
  adminSetTenantPlan,
  adminSetTenantSuspension,
  adminUpdateTenantInfo,
  adminUpsertTenantOnboarding,
  getTenantDetail,
  listTenantsDirectory,
} from "@/lib/control-tenants.functions";
import { TablePager } from "@/components/admin/table-pager";

const inputCls = "min-h-11 rounded-lg border border-border bg-background px-3 text-sm";
const btnCls =
  "inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";

export function TenantsPanel() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<
    "all" | "active" | "suspended" | "published" | "unpublished"
  >("all");
  const [planId, setPlanId] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listFn = useServerFn(listTenantsDirectory);
  const plansFn = useServerFn(listPlans);
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });
  const { data, isLoading, isError } = useQuery({
    queryKey: ["control-tenants", page, search, status, planId],
    queryFn: () =>
      listFn({
        data: {
          page,
          pageSize: 25,
          search: search || undefined,
          status,
          planId: planId || undefined,
        },
      }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["control-tenants"] });
    qc.invalidateQueries({ queryKey: ["control-tenant-detail"] });
    qc.invalidateQueries({ queryKey: ["control-overview"] });
  };

  return (
    <div className="space-y-4">
      {notice && (
        <p role="status" className="rounded-lg border border-border bg-card px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search tenants"
          placeholder="Search name or slug"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <select
          aria-label="Status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
          className={inputCls}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="published">Published</option>
          <option value="unpublished">Unpublished / onboarding</option>
        </select>
        <select
          aria-label="Plan filter"
          value={planId}
          onChange={(e) => {
            setPlanId(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        >
          <option value="">All plans</option>
          {plans?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Tenant</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Subscription</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading tenants…
                  </td>
                </tr>
              )}
              {isError && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-destructive">
                    Tenant directory unavailable.
                  </td>
                </tr>
              )}
              {data?.rows.map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <span className="font-medium">{t.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t.slug} · {t.isPublished ? "published" : "unpublished"}
                    </span>
                  </td>
                  <td className="px-4 py-3">{t.subscription?.planName ?? "— no plan —"}</td>
                  <td className="px-4 py-3">{t.subscription?.status ?? "none"}</td>
                  <td className="px-4 py-3">
                    {t.isSuspended ? (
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
                      type="button"
                      className={btnCls}
                      onClick={() => setSelectedId(selectedId === t.id ? null : t.id)}
                    >
                      {selectedId === t.id ? "Close" : "Open"}
                    </button>
                  </td>
                </tr>
              ))}
              {data && data.rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No tenants match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && (
          <TablePager
            page={data.page}
            pageCount={data.pageCount}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={setPage}
            label="tenants"
          />
        )}
      </div>

      {selectedId && (
        <TenantDetail
          companyId={selectedId}
          plans={plans ?? []}
          onChanged={invalidate}
          onNotice={setNotice}
        />
      )}
    </div>
  );
}

function TenantDetail({
  companyId,
  plans,
  onChanged,
  onNotice,
}: {
  companyId: string;
  plans: { id: string; name: string }[];
  onChanged: () => void;
  onNotice: (s: string) => void;
}) {
  const detailFn = useServerFn(getTenantDetail);
  const {
    data: d,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["control-tenant-detail", companyId],
    queryFn: () => detailFn({ data: { companyId } }),
  });
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [planChoice, setPlanChoice] = useState("");
  const [overrideKind, setOverrideKind] = useState<
    "trial_extension" | "quota" | "feature" | "price" | "other"
  >("trial_extension");
  const [onboardingStatus, setOnboardingStatus] = useState<
    "not_started" | "in_progress" | "blocked" | "complete"
  >("in_progress");

  const suspendFn = useServerFn(adminSetTenantSuspension);
  const planFn = useServerFn(adminSetTenantPlan);
  const infoFn = useServerFn(adminUpdateTenantInfo);
  const grantFn = useServerFn(adminGrantEntitlementOverride);
  const revokeFn = useServerFn(adminRevokeEntitlementOverride);
  const onboardingFn = useServerFn(adminUpsertTenantOnboarding);

  const done = (label: string, degraded?: boolean) => {
    onNotice(
      degraded
        ? `${label} applied via legacy audited path (Wave 2 RPC migration not applied yet).`
        : `${label} applied.`,
    );
    setConfirming(null);
    onChanged();
  };
  const fail = (e: unknown) => onNotice(e instanceof Error ? e.message : "Action failed.");
  const suspendM = useMutation({
    mutationFn: (suspended: boolean) => suspendFn({ data: { companyId, suspended, reason } }),
    onSuccess: (r) => done(r.degraded ? "Suspension change" : "Suspension change", r.degraded),
    onError: fail,
  });
  const planM = useMutation({
    mutationFn: () => planFn({ data: { companyId, planId: planChoice, reason } }),
    onSuccess: (r) => done("Plan change", r.degraded),
    onError: fail,
  });
  const publishM = useMutation({
    mutationFn: (isPublished: boolean) => infoFn({ data: { companyId, isPublished, reason } }),
    onSuccess: () => done("Business info update"),
    onError: fail,
  });
  const grantM = useMutation({
    mutationFn: () =>
      grantFn({ data: { companyId, kind: overrideKind, value: {}, justification: reason } }),
    onSuccess: () => done("Entitlement override grant"),
    onError: fail,
  });
  const revokeM = useMutation({
    mutationFn: (overrideId: string) => revokeFn({ data: { overrideId, reason } }),
    onSuccess: () => done("Entitlement override revoke"),
    onError: fail,
  });
  const onboardingM = useMutation({
    mutationFn: () =>
      onboardingFn({ data: { companyId, status: onboardingStatus, checklist: {} } }),
    onSuccess: () => done("Onboarding record"),
    onError: fail,
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading tenant detail…</p>;
  if (isError || !d) return <p className="text-sm text-destructive">Tenant detail unavailable.</p>;
  const c = d.company;
  const reasonOk = reason.trim().length >= 3;

  return (
    <section
      aria-label={`Tenant ${c.name}`}
      className="space-y-4 rounded-xl border border-border bg-card p-4"
    >
      <div>
        <h2 className="text-base font-semibold">{c.name}</h2>
        <p className="text-sm text-muted-foreground">
          {c.slug} · owner {d.ownerId} · {c.timezone} ·{" "}
          {c.is_published ? "published" : "unpublished"}
          {c.is_suspended ? ` · suspended: ${c.suspended_reason ?? "no reason recorded"}` : ""}
        </p>
        <p className="text-sm text-muted-foreground">
          {c.email ?? "no business email"} · {c.phone ?? "no phone"} · email notifications{" "}
          {c.notify_email_enabled ? "on" : "off"}
          {c.notify_from_email ? ` from ${c.notify_from_email}` : " (no sender set)"}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold">Team</h3>
          <ul className="space-y-1 text-sm">
            {d.members.map((m) => (
              <li key={String(m.id)}>
                company_members · {String(m.role)}
                {m.manager_scope ? ` (${String(m.manager_scope)} scope)` : ""} · {String(m.user_id)}
              </li>
            ))}
            {d.staffProfiles.map((s) => (
              <li key={s.id}>
                staff profile · {s.display_name}
                {s.user_id ? ` · login ${s.user_id}` : " · no login"}
                {s.is_active ? "" : " · inactive"}
              </li>
            ))}
            {d.invitations.map((i) => (
              <li key={i.id}>
                invitation · {i.email} · {String(i.role)} · {i.state}
              </li>
            ))}
            {d.members.length === 0 && d.staffProfiles.length === 0 && (
              <li className="text-muted-foreground">No team recorded.</li>
            )}
          </ul>
          <h3 className="mb-1 mt-3 text-sm font-semibold">Branches</h3>
          <ul className="text-sm">
            {d.locations.map((l) => (
              <li key={l.id}>
                {l.name} · {l.timezone}
                {l.is_active ? "" : " · inactive"}
              </li>
            ))}
            {d.locations.length === 0 && <li className="text-muted-foreground">No branches.</li>}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Readiness: service {d.readiness.hasService ? "yes" : "no"} · staff{" "}
            {d.readiness.hasStaff ? "yes" : "no"} · branch {d.readiness.hasLocation ? "yes" : "no"}{" "}
            · published {d.readiness.isPublished ? "yes" : "no"}
          </p>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold">Commercial</h3>
          <p className="text-sm">
            {d.plan ? `${d.plan.name} (${d.plan.code})` : "No plan"} · subscription{" "}
            {d.subscription?.status ?? "none"}
            {d.subscription?.trial_ends_at
              ? ` · trial ends ${new Date(d.subscription.trial_ends_at as string).toLocaleDateString()}`
              : ""}
          </p>
          <p className="text-sm text-muted-foreground">
            Agreed price snapshot:{" "}
            {d.subscription?.price_cents_snapshot != null
              ? `${d.subscription.price_cents_snapshot} ${d.subscription.currency_snapshot ?? ""}/${d.subscription.billing_interval_snapshot ?? ""}`
              : "not recorded (pre-snapshot subscription)"}
            {d.planVersion?.data ? ` · plan version ${d.planVersion.data.version}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">
            Quotas: staff {d.staffProfiles.length}/{d.plan?.max_staff ?? "∞"} · bookings{" "}
            {d.operational.bookingsTotal} total (cap {d.plan?.max_bookings_per_month ?? "∞"}/mo) ·
            customers {d.operational.customersTotal}/{d.plan?.max_customers ?? "∞"}
          </p>
          {d.overrides.data === null ? (
            <p className="text-sm text-muted-foreground">{d.overrides.detail}</p>
          ) : (
            <ul className="text-sm">
              {d.overrides.data.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-2">
                  override · {o.kind} · {o.justification}
                  {o.revoked_at ? " · revoked" : ""}
                  {!o.revoked_at && (
                    <button
                      type="button"
                      className={btnCls}
                      disabled={!reasonOk || revokeM.isPending}
                      onClick={() => setConfirming(`revoke:${o.id}`)}
                    >
                      Revoke…
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h3 className="mb-1 mt-3 text-sm font-semibold">Operational</h3>
          <p className="text-sm text-muted-foreground">
            Errors 7d {d.operational.errors7d} · support open {d.operational.supportOpen} · email
            failures 7d {d.operational.emailFailures7d}
          </p>
          <ul className="text-sm">
            {d.operational.recentBookings.map((b) => (
              <li key={b.id}>
                {b.customer_name} · {b.status} ·{" "}
                {new Date(b.scheduled_at as string).toLocaleString()}
              </li>
            ))}
          </ul>
          <h3 className="mb-1 mt-3 text-sm font-semibold">Recent audit</h3>
          <ul className="text-sm">
            {d.auditRecent.map((a) => (
              <li key={a.id}>
                {a.action} · {new Date(a.created_at as string).toLocaleString()}
              </li>
            ))}
            {d.auditRecent.length === 0 && (
              <li className="text-muted-foreground">No audit rows for this tenant.</li>
            )}
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">
            Onboarding record:{" "}
            {d.onboarding.data === null
              ? d.onboarding.detail
              : d.onboarding.data
                ? d.onboarding.data.status
                : "none created yet"}
          </p>
        </div>
      </div>

      <div className="space-y-3 border-t border-border pt-3">
        <label className="block text-sm">
          Reason / justification (required, audited)
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputCls} mt-1 w-full`}
            placeholder="Why is this change being made?"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk}
            onClick={() => setConfirming("suspend")}
          >
            {c.is_suspended ? "Unsuspend…" : "Suspend…"}
          </button>
          <select
            aria-label="New plan"
            value={planChoice}
            onChange={(e) => setPlanChoice(e.target.value)}
            className={inputCls}
          >
            <option value="">— choose plan —</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk || !planChoice}
            onClick={() => setConfirming("plan")}
          >
            Change plan…
          </button>
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk}
            onClick={() => setConfirming("publish")}
          >
            {c.is_published ? "Unpublish…" : "Publish…"}
          </button>
          <select
            aria-label="Override kind"
            value={overrideKind}
            onChange={(e) => setOverrideKind(e.target.value as typeof overrideKind)}
            className={inputCls}
          >
            <option value="trial_extension">Trial extension</option>
            <option value="quota">Quota</option>
            <option value="feature">Feature</option>
            <option value="price">Price</option>
            <option value="other">Other</option>
          </select>
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk}
            onClick={() => setConfirming("override")}
          >
            Grant override…
          </button>
          <select
            aria-label="Onboarding status"
            value={onboardingStatus}
            onChange={(e) => setOnboardingStatus(e.target.value as typeof onboardingStatus)}
            className={inputCls}
          >
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="blocked">Blocked</option>
            <option value="complete">Complete</option>
          </select>
          <button type="button" className={btnCls} onClick={() => onboardingM.mutate()}>
            Save onboarding record
          </button>
        </div>
        {confirming && (
          <div
            role="alertdialog"
            aria-label="Confirm action"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm"
          >
            <span>
              Confirm this consequential change for {c.name}? Reason: “{reason}”
            </span>
            <button
              type="button"
              className={btnCls}
              onClick={() => {
                if (confirming === "suspend") suspendM.mutate(!c.is_suspended);
                else if (confirming === "plan") planM.mutate();
                else if (confirming === "publish") publishM.mutate(!c.is_published);
                else if (confirming === "override") grantM.mutate();
                else if (confirming.startsWith("revoke:")) revokeM.mutate(confirming.slice(7));
              }}
            >
              Yes, apply
            </button>
            <button type="button" className={btnCls} onClick={() => setConfirming(null)}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

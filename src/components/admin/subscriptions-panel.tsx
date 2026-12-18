/** Wave 4: Subscriptions & Billing — directory, detail, manual beta ops. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adminSubscriptionAction,
  getSubscriptionDetailAdmin,
  listSubscriptionsAdmin,
} from "@/lib/control-subscriptions.functions";
import { listPlans } from "@/lib/admin.functions";
import { TablePager } from "@/components/admin/table-pager";
import {
  Field,
  Notice,
  SectionCard,
  btnCls,
  fmtDate,
  inputCls,
  money,
  primaryBtnCls,
} from "./admin-ui";

const STATUSES = ["all", "trialing", "active", "past_due", "paused", "cancelled"] as const;
const ACTIONS = [
  ["pause", "Pause"],
  ["cancel", "Cancel now"],
  ["cancel_at_period_end", "Cancel at period end"],
  ["reactivate", "Reactivate"],
  ["mark_past_due", "Mark past due"],
  ["mark_active", "Mark active"],
  ["grant_trial", "Grant trial"],
  ["extend_trial", "Extend trial"],
  ["complimentary", "Complimentary access"],
  ["change_expiry", "Change expiry"],
  ["plan_override", "Plan override"],
] as const;

export function SubscriptionsPanel() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listFn = useServerFn(listSubscriptionsAdmin);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["control-subscriptions", page, search, status],
    queryFn: () => listFn({ data: { page, pageSize: 25, search: search || undefined, status } }),
  });

  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <p className="text-sm text-muted-foreground">
        Manual/beta subscriptions are labelled as such — no payment provider confirms them.
        Provider-confirmed rows carry a Stripe subscription reference. Invoices are unavailable
        until a billing provider is connected.
      </p>
      {data && !data.snapshotColumnsAvailable && (
        <p className="rounded-lg border border-border bg-card px-3 py-2 text-sm">
          Price-snapshot columns are not applied to this database yet (Wave 2 migration pending);
          snapshot price/version cannot be shown.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search subscriptions by tenant"
          placeholder="Search tenant name or slug"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <select
          aria-label="Subscription status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
          className={inputCls}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All states" : s}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">Tenant</th>
                <th>Plan</th>
                <th>State</th>
                <th>Snapshot price</th>
                <th>Renewal / expiry</th>
                <th>Source</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="p-3">
                    {s.companyName ?? s.companyId.slice(0, 8)}
                    <span className="block text-xs text-muted-foreground">{s.companySlug}</span>
                  </td>
                  <td>{s.planName ?? "—"}</td>
                  <td>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs">{s.status}</span>
                    {s.cancelAtPeriodEnd && <span className="ml-1 text-xs">cancel scheduled</span>}
                  </td>
                  <td>
                    {s.priceCentsSnapshot !== null
                      ? `${money(s.priceCentsSnapshot, s.currencySnapshot ?? "usd")} / ${s.billingIntervalSnapshot ?? "?"}`
                      : "No snapshot recorded"}
                  </td>
                  <td>{fmtDate(s.currentPeriodEnd ?? s.trialEndsAt)}</td>
                  <td className="text-xs">{s.source.label}</td>
                  <td className="p-3">
                    <button className={btnCls} onClick={() => setSelectedId(s.id)}>
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
              {!isLoading && (data?.rows.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    {isError ? "Subscriptions could not be loaded." : "No subscriptions match."}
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
            label="subscriptions"
          />
        )}
      </div>

      {selectedId && (
        <SubscriptionDetail
          subscriptionId={selectedId}
          onClose={() => setSelectedId(null)}
          onNotice={(t) => {
            setNotice(t);
            qc.invalidateQueries({ queryKey: ["control-subscriptions"] });
          }}
        />
      )}
    </div>
  );
}

function SubscriptionDetail({
  subscriptionId,
  onClose,
  onNotice,
}: {
  subscriptionId: string;
  onClose: () => void;
  onNotice: (t: string) => void;
}) {
  const qc = useQueryClient();
  const detailFn = useServerFn(getSubscriptionDetailAdmin);
  const actionFn = useServerFn(adminSubscriptionAction);
  const plansFn = useServerFn(listPlans);
  const { data } = useQuery({
    queryKey: ["control-subscription-detail", subscriptionId],
    queryFn: () => detailFn({ data: { subscriptionId } }),
  });
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });
  const [action, setAction] = useState<(typeof ACTIONS)[number][0]>("pause");
  const [reason, setReason] = useState("");
  const [expiry, setExpiry] = useState("");
  const [planId, setPlanId] = useState("");

  const mutate = useMutation({
    mutationFn: () =>
      actionFn({
        data: {
          subscriptionId,
          action,
          reason,
          trialEndsAt:
            expiry && ["grant_trial", "extend_trial", "complimentary"].includes(action)
              ? new Date(expiry).toISOString()
              : undefined,
          currentPeriodEnd:
            expiry && ["complimentary", "change_expiry"].includes(action)
              ? new Date(expiry).toISOString()
              : undefined,
          planId: action === "plan_override" && planId ? planId : undefined,
        },
      }),
    onSuccess: (r) => {
      onNotice(
        r.degraded
          ? "Applied via legacy audited write (atomic RPC migration not applied yet) — degraded, not atomic."
          : "Applied atomically via RPC with subscription event + audit.",
      );
      setReason("");
      qc.invalidateQueries({ queryKey: ["control-subscription-detail", subscriptionId] });
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Action failed"),
  });

  const sub = data?.subscription;
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg">
          {sub ? `${sub.companyName ?? "Tenant"} — ${sub.planName ?? "plan"}` : "Subscription"}
        </h3>
        <button className={btnCls} onClick={onClose}>
          Close
        </button>
      </div>
      {sub && (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            State: {sub.status}
            {sub.cancelAtPeriodEnd ? " (cancel at period end)" : ""}
          </div>
          <div>
            Source: {sub.source.label}
            {sub.source.externalRef ? ` · ${sub.source.externalRef}` : ""}
          </div>
          <div>
            Snapshot:{" "}
            {sub.priceCentsSnapshot !== null
              ? `${money(sub.priceCentsSnapshot, sub.currencySnapshot ?? "usd")} / ${sub.billingIntervalSnapshot ?? "?"}`
              : "none recorded"}
          </div>
          <div>
            Plan current price:{" "}
            {sub.planCurrentPriceCents !== null
              ? money(sub.planCurrentPriceCents, sub.planCurrentCurrency ?? "usd")
              : "—"}
          </div>
          <div>
            Period: {fmtDate(sub.currentPeriodStart)} → {fmtDate(sub.currentPeriodEnd)}
          </div>
          <div>Trial ends: {fmtDate(sub.trialEndsAt)}</div>
        </dl>
      )}
      <SectionCard title="Plan version" section={data?.version}>
        {(v) =>
          v ? (
            <p className="text-sm">
              Version {v.version} · {money(v.price_cents, v.currency)} / {v.billing_interval} ·
              effective {fmtDate(v.effective_from)}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No version row.</p>
          )
        }
      </SectionCard>
      <SectionCard title="Subscription events" section={data?.events}>
        {(events) =>
          events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recorded events yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {events.map((e) => (
                <li key={e.id}>
                  {fmtDate(e.created_at)} · {e.event}
                  {e.from_status || e.to_status
                    ? ` · ${e.from_status ?? "?"} → ${e.to_status ?? "?"}`
                    : ""}
                  {e.reason ? ` · ${e.reason}` : ""}
                </li>
              ))}
            </ul>
          )
        }
      </SectionCard>
      <SectionCard title="Invoices" section={data?.invoices}>
        {() => null}
      </SectionCard>

      <form
        className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (confirm(`Apply "${action}" to this subscription? This is audited with your reason.`))
            mutate.mutate();
        }}
      >
        <Field label="Manual operation">
          <select
            className={`${inputCls} w-full`}
            value={action}
            onChange={(e) => setAction(e.target.value as typeof action)}
          >
            {ACTIONS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reason (required, audited)">
          <input
            className={`${inputCls} w-full`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
          />
        </Field>
        {["grant_trial", "extend_trial", "complimentary", "change_expiry"].includes(action) && (
          <Field label="Expiry date">
            <input
              type="date"
              className={`${inputCls} w-full`}
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              required
            />
          </Field>
        )}
        {action === "plan_override" && (
          <Field label="Target plan">
            <select
              className={`${inputCls} w-full`}
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              required
            >
              <option value="">Select plan…</option>
              {(plans ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <button className={primaryBtnCls} disabled={mutate.isPending || reason.trim().length < 3}>
            {mutate.isPending ? "Applying…" : "Apply operation"}
          </button>
          <span className="ml-2 text-xs text-muted-foreground">
            Manual beta operation — distinguished from provider-confirmed changes in audit + events.
          </span>
        </div>
      </form>
    </div>
  );
}

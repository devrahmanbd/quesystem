/** Wave 4: Finance & Reconciliation — platform ledger + tenant funds. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getFinanceSummary,
  listLedgerEntries,
  recordManualLedgerEntry,
  setLedgerReconciliation,
} from "@/lib/control-finance.functions";
import { CommissionPanel, PayoutsPanel } from "./finance-panels";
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

const ENTRY_TYPES = [
  "all",
  "subscription_charge",
  "subscription_refund",
  "promotion_discount",
  "credit_grant",
  "credit_consumption",
  "commission",
  "payout",
  "adjustment",
  "reversal",
] as const;

export function FinancePanel() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const summaryFn = useServerFn(getFinanceSummary);
  const { data } = useQuery({ queryKey: ["control-finance-summary"], queryFn: () => summaryFn() });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["control-finance-summary"] });
    qc.invalidateQueries({ queryKey: ["control-ledger"] });
  };

  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <p className="text-sm text-muted-foreground">
        Platform money and tenant money are separate. Amounts are shown per currency and never
        summed across currencies. No MRR, ARR, or cash balance is shown — there is no settlement
        source to compute one from.
      </p>

      <SectionCard title="Provider & recurring revenue" section={data?.provider}>
        {() => null}
      </SectionCard>
      <SectionCard title="Recurring revenue" section={data?.recurringRevenue}>
        {() => null}
      </SectionCard>

      <SectionCard title="Platform ledger summary (per currency)" section={data?.ledger}>
        {(ledger) => (
          <div className="space-y-4">
            {ledger.truncated && (
              <p className="text-xs text-muted-foreground">
                Summary computed over the first 10,000 entries; totals may be incomplete.
              </p>
            )}
            {ledger.currencies.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No platform ledger entries recorded yet. That is a measured empty ledger, not a zero
                balance claim.
              </p>
            )}
            {ledger.currencies.map((c) => (
              <div key={c.currency} className="rounded-lg border border-border p-3">
                <p className="font-medium">
                  {c.currency} · net {money(c.netCents, c.currency)} · {c.entryCount} entries ·
                  unreconciled difference {money(c.unreconciledNetCents, c.currency)}
                </p>
                <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  {ledger.categories
                    .filter((cat) => cat.source === "platform_ledger")
                    .map((cat) => (
                      <li key={cat.key}>
                        {cat.label}: {money(c.byCategory[cat.key] ?? 0, c.currency)}
                      </li>
                    ))}
                </ul>
              </div>
            ))}
            <ul className="space-y-1 text-xs text-muted-foreground">
              {ledger.categories
                .filter((cat) => cat.source === "unavailable")
                .map((cat) => (
                  <li key={cat.key}>
                    {cat.label}: unavailable — {cat.note}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Tenant funds (wallet & payouts — not platform cash)"
        section={data?.tenantFunds}
      >
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tenant wallet entries recorded.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {rows.map((r) => (
                <li key={r.currency} className="rounded-lg border border-border p-3">
                  {r.currency} · gross booking volume {money(r.grossBookingVolumeCents, r.currency)}{" "}
                  · platform fees {money(r.platformFeeCents, r.currency)} · net to tenants{" "}
                  {money(r.netToTenantCents, r.currency)} · owed to tenants{" "}
                  {money(r.owedToTenantsCents, r.currency)} · paid out{" "}
                  {money(r.payoutsNetCents, r.currency)}
                </li>
              ))}
            </ul>
          )
        }
      </SectionCard>

      <LedgerEntries onNotice={setNotice} onDone={invalidate} />
      <ManualEntryForm onNotice={setNotice} onDone={invalidate} />

      <div className="space-y-4">
        <h3 className="font-display text-lg">Tenant commission & payouts</h3>
        <p className="text-sm text-muted-foreground">
          Existing tenant-funds panels. Commission settings and payout records concern tenant
          booking money, not QUE platform cash.
        </p>
        <CommissionPanel />
        <PayoutsPanel />
      </div>
    </div>
  );
}

function LedgerEntries({
  onNotice,
  onDone,
}: {
  onNotice: (t: string) => void;
  onDone: () => void;
}) {
  const [page, setPage] = useState(1);
  const [entryType, setEntryType] = useState<(typeof ENTRY_TYPES)[number]>("all");
  const [recon, setRecon] = useState<
    "all" | "unreconciled" | "reconciled" | "disputed" | "written_off"
  >("all");
  const listFn = useServerFn(listLedgerEntries);
  const { data } = useQuery({
    queryKey: ["control-ledger", page, entryType, recon],
    queryFn: () => listFn({ data: { page, pageSize: 25, entryType, reconciliationState: recon } }),
  });
  const reconFn = useServerFn(setLedgerReconciliation);
  const mutate = useMutation({
    mutationFn: (v: { entryId: string; state: "reconciled" | "disputed" | "written_off" }) => {
      const reason = prompt(`Reason for marking ${v.state} (audited):`) ?? "";
      return reconFn({ data: { entryId: v.entryId, state: v.state, reason } });
    },
    onSuccess: () => {
      onNotice("Reconciliation state updated and audited.");
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Update failed"),
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Entry type filter"
          className={inputCls}
          value={entryType}
          onChange={(e) => {
            setEntryType(e.target.value as typeof entryType);
            setPage(1);
          }}
        >
          {ENTRY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === "all" ? "All entry types" : t}
            </option>
          ))}
        </select>
        <select
          aria-label="Reconciliation filter"
          className={inputCls}
          value={recon}
          onChange={(e) => {
            setRecon(e.target.value as typeof recon);
            setPage(1);
          }}
        >
          {["all", "unreconciled", "reconciled", "disputed", "written_off"].map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All reconciliation states" : s}
            </option>
          ))}
        </select>
      </div>
      <SectionCard title="Ledger entries" section={data}>
        {(pageData) => (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2">When</th>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Tenant</th>
                    <th>Reconciliation</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageData.rows.map((e) => {
                    const company = e.companies as unknown as
                      { name: string } | { name: string }[] | null;
                    const name = Array.isArray(company) ? company[0]?.name : company?.name;
                    return (
                      <tr key={e.id} className="border-b border-border last:border-0">
                        <td className="p-2">{fmtDate(e.created_at)}</td>
                        <td>{e.entry_type}</td>
                        <td>{money(Number(e.amount_cents), e.currency)}</td>
                        <td>{name ?? "—"}</td>
                        <td>{e.reconciliation_state}</td>
                        <td className="p-2">
                          {e.reconciliation_state === "unreconciled" && (
                            <span className="flex gap-1">
                              {(["reconciled", "disputed", "written_off"] as const).map((s) => (
                                <button
                                  key={s}
                                  className={btnCls}
                                  disabled={mutate.isPending}
                                  onClick={() => mutate.mutate({ entryId: e.id, state: s })}
                                >
                                  {s}
                                </button>
                              ))}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {pageData.rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-muted-foreground">
                        No entries match.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TablePager
              page={pageData.page}
              pageCount={pageData.pageCount}
              total={pageData.total}
              pageSize={pageData.pageSize}
              onPageChange={setPage}
              label="ledger entries"
            />
          </>
        )}
      </SectionCard>
    </div>
  );
}

function ManualEntryForm({
  onNotice,
  onDone,
}: {
  onNotice: (t: string) => void;
  onDone: () => void;
}) {
  const recordFn = useServerFn(recordManualLedgerEntry);
  const [form, setForm] = useState({
    entryType: "adjustment" as (typeof ENTRY_TYPES)[number],
    amount: "",
    currency: "USD",
    companyId: "",
    reason: "",
    reversesEntryId: "",
  });
  const set = (k: keyof typeof form, v: string) => setForm({ ...form, [k]: v });
  const mutate = useMutation({
    mutationFn: () =>
      recordFn({
        data: {
          entryType: form.entryType as never,
          amountCents: Math.round(Number(form.amount) * 100),
          currency: form.currency,
          companyId: form.companyId || null,
          reason: form.reason,
          reversesEntryId: form.reversesEntryId || null,
        },
      }),
    onSuccess: () => {
      onNotice(
        "Manual ledger entry recorded (immutable, audited). Corrections are reversal entries.",
      );
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Record failed"),
  });
  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm("Record this immutable ledger entry? It cannot be edited or deleted."))
          mutate.mutate();
      }}
    >
      <h3 className="font-display text-lg sm:col-span-2">Record manual entry</h3>
      <Field label="Entry type">
        <select
          className={`${inputCls} w-full`}
          value={form.entryType}
          onChange={(e) => set("entryType", e.target.value)}
        >
          {ENTRY_TYPES.filter((t) => t !== "all").map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Signed amount (major units; negative = value from QUE)">
        <input
          type="number"
          step="0.01"
          className={`${inputCls} w-full`}
          value={form.amount}
          onChange={(e) => set("amount", e.target.value)}
          required
        />
      </Field>
      <Field label="Currency">
        <input
          className={`${inputCls} w-full`}
          value={form.currency}
          onChange={(e) => set("currency", e.target.value.toUpperCase())}
          maxLength={3}
          required
        />
      </Field>
      <Field label="Tenant company ID (optional)">
        <input
          className={`${inputCls} w-full`}
          value={form.companyId}
          onChange={(e) => set("companyId", e.target.value)}
        />
      </Field>
      {form.entryType === "reversal" && (
        <Field label="Reverses entry ID">
          <input
            className={`${inputCls} w-full`}
            value={form.reversesEntryId}
            onChange={(e) => set("reversesEntryId", e.target.value)}
            required
          />
        </Field>
      )}
      <Field label="Reason (audited)">
        <input
          className={`${inputCls} w-full`}
          value={form.reason}
          onChange={(e) => set("reason", e.target.value)}
          required
          minLength={3}
        />
      </Field>
      <div className="flex items-end">
        <button className={primaryBtnCls} disabled={mutate.isPending}>
          {mutate.isPending ? "Recording…" : "Record entry"}
        </button>
      </div>
    </form>
  );
}

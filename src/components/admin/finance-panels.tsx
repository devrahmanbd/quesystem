/** Wave 2 extraction from root.tsx (behaviour preserved): commission + payouts panels. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  listCommissionSettings,
  updateCommissionSetting,
  listPayouts,
} from "@/lib/payments-accounts.functions";
import { usePagination } from "@/hooks/use-pagination";
import { TablePager } from "@/components/admin/table-pager";

export function CommissionPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listCommissionSettings);
  const update = useServerFn(updateCommissionSetting);
  const { data: rows } = useQuery({ queryKey: ["commission"], queryFn: () => list() });
  const m = useMutation({
    mutationFn: (v: NonNullable<Parameters<typeof update>[0]>["data"]) => update({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["commission"] }),
  });
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="font-display text-xl">Commission per provider</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Set your cut. Stripe & PayPal split at the gateway (application_fee). 2Checkout &
        Authorize.net settle via invoice.
      </p>
      <div className="mt-4 grid gap-3">
        {(rows ?? []).map((r) => (
          <form
            key={r.provider}
            className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-[120px_1fr_1fr_1fr_120px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              m.mutate({
                provider: r.provider,
                commission_bps: Number(f.get("bps")),
                commission_flat_cents: Number(f.get("flat")),
                min_fee_cents: Number(f.get("min")),
                enabled: f.get("enabled") === "on",
              });
            }}
          >
            <div className="font-medium capitalize">{r.provider}</div>
            <label className="text-xs">
              % (bps, 100 = 1%)
              <input
                name="bps"
                type="number"
                min={0}
                max={5000}
                defaultValue={r.commission_bps}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
            <label className="text-xs">
              Flat (cents)
              <input
                name="flat"
                type="number"
                min={0}
                defaultValue={r.commission_flat_cents}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
            <label className="text-xs">
              Min fee (cents)
              <input
                name="min"
                type="number"
                min={0}
                defaultValue={r.min_fee_cents}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input name="enabled" type="checkbox" defaultChecked={r.enabled} />
              Enabled
            </label>
            <button className="rounded bg-foreground px-3 py-1.5 text-xs text-background">
              Save
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}

export function PayoutsPanel() {
  const list = useServerFn(listPayouts);
  const { data: rows } = useQuery({ queryKey: ["payouts-all"], queryFn: () => list({ data: {} }) });
  // Per-currency totals: amounts in different currencies are never summed.
  const totalsByCurrency = new Map<string, { gross: number; fee: number; net: number }>();
  for (const r of rows ?? []) {
    const key = (r.currency ?? "usd").toUpperCase();
    const a = totalsByCurrency.get(key) ?? { gross: 0, fee: 0, net: 0 };
    a.gross += r.amount_cents;
    a.fee += r.commission_cents;
    a.net += r.net_cents;
    totalsByCurrency.set(key, a);
  }
  const money = (c: number, currency = "USD") => `${(c / 100).toFixed(2)} ${currency}`;
  const {
    page,
    setPage,
    pageCount,
    pageItems,
    total: rowsTotal,
    pageSize,
  } = usePagination(rows, 10);
  return (
    <div className="space-y-4">
      {[...totalsByCurrency.entries()].map(([currency, total]) => (
        <div key={currency} className="grid gap-3 sm:grid-cols-3">
          <Stat label={`Gross processed (${currency})`} value={money(total.gross, currency)} />
          <Stat label={`Commission earned (${currency})`} value={money(total.fee, currency)} />
          <Stat label={`Net paid out (${currency})`} value={money(total.net, currency)} />
        </div>
      ))}
      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">Date</th>
                <th>Tenant</th>
                <th>Provider</th>
                <th>Gross</th>
                <th>Fee</th>
                <th>Net</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="p-3">{new Date(p.created_at).toLocaleDateString()}</td>
                  <td className="font-mono text-xs">{p.company_id.slice(0, 8)}</td>
                  <td className="capitalize">{p.provider}</td>
                  <td>{money(p.amount_cents, p.currency?.toUpperCase())}</td>
                  <td>{money(p.commission_cents, p.currency?.toUpperCase())}</td>
                  <td>{money(p.net_cents, p.currency?.toUpperCase())}</td>
                  <td>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs capitalize">
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
              {rowsTotal === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    No payouts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager
          page={page}
          pageCount={pageCount}
          total={rowsTotal}
          pageSize={pageSize}
          onPageChange={setPage}
          label="payouts"
        />
      </div>
    </div>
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

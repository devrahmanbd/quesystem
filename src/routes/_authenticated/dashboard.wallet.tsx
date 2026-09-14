// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { getMyCompany } from "@/lib/companies.functions";
import { listWalletLedger } from "@/lib/payments.functions";

export const Route = createFileRoute("/_authenticated/dashboard/wallet")({
  component: WalletPage,
  errorComponent: ({ error }) => (
    <DashboardShell>
      <p className="text-destructive">{error.message}</p>
    </DashboardShell>
  ),
  notFoundComponent: () => (
    <DashboardShell>
      <p>Not found.</p>
    </DashboardShell>
  ),
});

function fmt(cents: number, ccy = "usd") {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: ccy.toUpperCase(),
  }).format(cents / 100);
}

function WalletPage() {
  const list = useServerFn(getMyCompany);
  const ledger = useServerFn(listWalletLedger);
  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => list() });
  const { data } = useQuery({
    queryKey: ["wallet", company?.id],
    queryFn: () => ledger({ data: { companyId: company!.id } }),
    enabled: !!company,
  });

  if (!company)
    return (
      <DashboardShell>
        <p>Create a business first.</p>
      </DashboardShell>
    );
  const totals = data?.totals ?? {};
  const rows = data?.rows ?? [];
  const balance =
    (totals.earning ?? 0) + (totals.refund ?? 0) + (totals.adjustment ?? 0) - (totals.payout ?? 0);

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header>
          <h1 className="font-display text-3xl">Wallet</h1>
        </header>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { l: "Balance", v: balance },
            { l: "Earnings", v: totals.earning ?? 0 },
            { l: "Refunds", v: totals.refund ?? 0 },
            { l: "Payouts", v: totals.payout ?? 0 },
          ].map((s) => (
            <div key={s.l} className="rounded-lg border p-4">
              <div className="text-xs text-muted-foreground">{s.l}</div>
              <div className="mt-1 font-display text-2xl">{fmt(s.v)}</div>
            </div>
          ))}
        </div>
        <div className="rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Kind</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Description</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="p-3 capitalize">{r.kind}</td>
                  <td className="p-3">{fmt(r.amount_cents, r.currency)}</td>
                  <td className="p-3">{r.description}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-muted-foreground">
                    No transactions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}

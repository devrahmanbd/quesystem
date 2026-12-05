import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getMyCompany } from "@/lib/companies.functions";
import { listCoupons, upsertCoupon, deleteCoupon } from "@/lib/payments.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/coupons")({
  component: CouponsPage,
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

function CouponsPage() {
  const list = useServerFn(getMyCompany);
  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => list() });
  if (!company)
    return (
      <DashboardShell>
        <p>Create a business first.</p>
      </DashboardShell>
    );
  return (
    <DashboardShell>
      <CouponManager companyId={company.id} />
    </DashboardShell>
  );
}

function CouponManager({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listCoupons);
  const save = useServerFn(upsertCoupon);
  const del = useServerFn(deleteCoupon);
  const { data: rows = [] } = useQuery({
    queryKey: ["coupons", companyId],
    queryFn: () => list({ data: { companyId } }),
  });
  const [form, setForm] = useState({
    code: "",
    discountType: "percent" as "percent" | "fixed",
    discountValue: 10,
    maxUses: "",
    expiresAt: "",
  });
  const saveMut = useMutation({
    mutationFn: () =>
      save({
        data: {
          companyId,
          code: form.code,
          discountType: form.discountType,
          discountValue: Number(form.discountValue),
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          expiresAt: form.expiresAt || null,
          isActive: true,
        },
      }),
    onSuccess: () => {
      toast.success("Coupon saved");
      setForm({ code: "", discountType: "percent", discountValue: 10, maxUses: "", expiresAt: "" });
      qc.invalidateQueries({ queryKey: ["coupons", companyId] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coupons", companyId] }),
  });

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl">Coupons</h1>
      </header>
      <div className="grid gap-4 md:grid-cols-5 rounded-lg border p-4">
        <div>
          <Label>Code</Label>
          <Input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            placeholder="WELCOME10"
          />
        </div>
        <div>
          <Label>Type</Label>
          <select
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={form.discountType}
            onChange={(e) =>
              setForm({ ...form, discountType: e.target.value as "percent" | "fixed" })
            }
          >
            <option value="percent">% off</option>
            <option value="fixed">Fixed (cents)</option>
          </select>
        </div>
        <div>
          <Label>Value</Label>
          <Input
            type="number"
            value={form.discountValue}
            onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
          />
        </div>
        <div>
          <Label>Max uses</Label>
          <Input
            type="number"
            value={form.maxUses}
            onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
          />
        </div>
        <div>
          <Label>Expires</Label>
          <Input
            type="datetime-local"
            value={form.expiresAt}
            onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
          />
        </div>
        <div className="md:col-span-5">
          <Button onClick={() => saveMut.mutate()} disabled={!form.code || saveMut.isPending}>
            Add coupon
          </Button>
        </div>
      </div>

      <div className="rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Code</th>
              <th className="p-3">Discount</th>
              <th className="p-3">Used</th>
              <th className="p-3">Expires</th>
              <th className="p-3">Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t">
                <td className="p-3 font-mono">{c.code}</td>
                <td className="p-3">
                  {c.discount_type === "percent"
                    ? `${c.discount_value}%`
                    : `${(c.discount_value / 100).toFixed(2)}`}
                </td>
                <td className="p-3">
                  {c.used_count}
                  {c.max_uses ? ` / ${c.max_uses}` : ""}
                </td>
                <td className="p-3">
                  {c.expires_at ? new Date(c.expires_at).toLocaleDateString() : "—"}
                </td>
                <td className="p-3">{c.is_active ? "Yes" : "No"}</td>
                <td className="p-3 text-right">
                  <Button variant="ghost" size="sm" onClick={() => delMut.mutate(c.id)}>
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  No coupons yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

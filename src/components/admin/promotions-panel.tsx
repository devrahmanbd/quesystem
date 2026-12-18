/** Wave 4: Promotions & Coupons — platform promotions vs tenant coupons. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adminTestRedeemPromotion,
  listPromotionRedemptions,
  listPromotionsAdmin,
  revokePromotionAdmin,
  upsertPromotionAdmin,
} from "@/lib/control-promotions.functions";
import { listPlans } from "@/lib/admin.functions";
import { Field, Notice, SectionCard, btnCls, fmtDate, inputCls, primaryBtnCls } from "./admin-ui";

export function PromotionsPanel() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const listFn = useServerFn(listPromotionsAdmin);
  const redemptionsFn = useServerFn(listPromotionRedemptions);
  const { data } = useQuery({ queryKey: ["control-promotions"], queryFn: () => listFn() });
  const { data: redemptions } = useQuery({
    queryKey: ["control-promotion-redemptions"],
    queryFn: () => redemptionsFn({ data: { page: 1, pageSize: 25 } }),
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["control-promotions"] });
    qc.invalidateQueries({ queryKey: ["control-promotion-redemptions"] });
  };

  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <SectionCard title="Tenant booking coupons (separate system)" section={data?.tenantCoupons}>
        {(c) => (
          <p className="text-sm text-muted-foreground">
            {c.active} active of {c.total} tenant coupons. These are booking discounts each tenant
            manages for its own customers at{" "}
            <a className="underline" href="/dashboard/coupons">
              /dashboard/coupons
            </a>{" "}
            — not QUE billing promotions, and unchanged by this module.
          </p>
        )}
      </SectionCard>

      <SectionCard title="Platform promotions" section={data?.promotions}>
        {(promos) =>
          promos.length === 0 ? (
            <p className="text-sm text-muted-foreground">No platform promotions yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2">Code</th>
                    <th>Offer</th>
                    <th>State</th>
                    <th>Window</th>
                    <th>Redemptions</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {promos.map((p) => (
                    <PromotionRow key={p.id} promo={p} onDone={invalidate} onNotice={setNotice} />
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </SectionCard>

      <PromotionForm onDone={invalidate} onNotice={setNotice} />
      <TestRedeemForm onDone={invalidate} onNotice={setNotice} />

      <SectionCard title="Redemption history" section={redemptions}>
        {(page) =>
          page.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No redemptions recorded.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {page.rows.map((r) => {
                const company = r.companies as unknown as
                  { name: string } | { name: string }[] | null;
                const promo = r.platform_promotions as unknown as
                  { code: string } | { code: string }[] | null;
                const companyName = Array.isArray(company) ? company[0]?.name : company?.name;
                const code = Array.isArray(promo) ? promo[0]?.code : promo?.code;
                return (
                  <li key={r.id}>
                    {fmtDate(r.created_at)} · {code ?? "promotion"} ·{" "}
                    {companyName ?? r.company_id.slice(0, 8)} · {r.status}
                    {r.discount_cents_applied !== null
                      ? ` · discount ${(r.discount_cents_applied / 100).toFixed(2)}`
                      : ""}
                    {r.trial_days_applied ? ` · +${r.trial_days_applied} trial days` : ""}
                  </li>
                );
              })}
            </ul>
          )
        }
      </SectionCard>
    </div>
  );
}

type Promo = {
  id: string;
  code: string;
  name: string;
  kind: string;
  discount_percent: number | null;
  discount_cents: number | null;
  trial_days: number | null;
  currency: string | null;
  state: string;
  starts_at: string | null;
  ends_at: string | null;
  redemption_count: number;
  max_redemptions: number | null;
  per_company_limit: number;
};

function PromotionRow({
  promo,
  onDone,
  onNotice,
}: {
  promo: Promo;
  onDone: () => void;
  onNotice: (t: string) => void;
}) {
  const revokeFn = useServerFn(revokePromotionAdmin);
  const revoke = useMutation({
    mutationFn: () => {
      const reason = prompt(`Reason for revoking ${promo.code} (audited):`) ?? "";
      return revokeFn({ data: { promotionId: promo.id, reason } });
    },
    onSuccess: () => {
      onNotice(`Promotion ${promo.code} revoked (deactivated; history preserved).`);
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Revoke failed"),
  });
  const offer =
    promo.kind === "percent_discount"
      ? `${promo.discount_percent}% off`
      : promo.kind === "fixed_discount"
        ? `${((promo.discount_cents ?? 0) / 100).toFixed(2)} ${promo.currency ?? ""} off`
        : `+${promo.trial_days} trial days`;
  return (
    <tr className="border-b border-border last:border-0">
      <td className="p-2 font-mono text-xs">
        {promo.code}
        <span className="block font-sans text-xs text-muted-foreground">{promo.name}</span>
      </td>
      <td>{offer}</td>
      <td>
        <span className="rounded bg-muted px-2 py-0.5 text-xs">{promo.state}</span>
      </td>
      <td className="text-xs">
        {fmtDate(promo.starts_at)} → {fmtDate(promo.ends_at)}
      </td>
      <td>
        {promo.redemption_count}
        {promo.max_redemptions !== null ? ` / ${promo.max_redemptions}` : ""} · per tenant{" "}
        {promo.per_company_limit}
      </td>
      <td className="p-2">
        {promo.state !== "inactive" && (
          <button
            className={btnCls}
            disabled={revoke.isPending}
            onClick={() => confirm(`Revoke promotion ${promo.code}?`) && revoke.mutate()}
          >
            Revoke
          </button>
        )}
      </td>
    </tr>
  );
}

function PromotionForm({
  onDone,
  onNotice,
}: {
  onDone: () => void;
  onNotice: (t: string) => void;
}) {
  const upsertFn = useServerFn(upsertPromotionAdmin);
  const plansFn = useServerFn(listPlans);
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });
  const [form, setForm] = useState({
    code: "",
    name: "",
    kind: "percent_discount" as "percent_discount" | "fixed_discount" | "trial_extension",
    value: "",
    currency: "USD",
    maxRedemptions: "",
    perCompanyLimit: "1",
    startsAt: "",
    endsAt: "",
    reason: "",
    appliesToPlanId: "",
  });
  const set = (k: keyof typeof form, v: string) => setForm({ ...form, [k]: v });
  const mutate = useMutation({
    mutationFn: () =>
      upsertFn({
        data: {
          code: form.code,
          name: form.name,
          kind: form.kind,
          discount_percent: form.kind === "percent_discount" ? Number(form.value) : null,
          discount_cents:
            form.kind === "fixed_discount" ? Math.round(Number(form.value) * 100) : null,
          trial_days: form.kind === "trial_extension" ? Number(form.value) : null,
          currency: form.kind === "fixed_discount" ? form.currency : null,
          applies_to_plan_id: form.appliesToPlanId || null,
          max_redemptions: form.maxRedemptions ? Number(form.maxRedemptions) : null,
          per_company_limit: Number(form.perCompanyLimit) || 1,
          starts_at: form.startsAt ? new Date(form.startsAt).toISOString() : null,
          ends_at: form.endsAt ? new Date(form.endsAt).toISOString() : null,
          is_active: true,
          reason: form.reason,
        },
      }),
    onSuccess: () => {
      onNotice("Promotion saved and audited.");
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Save failed"),
  });
  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        mutate.mutate();
      }}
    >
      <h3 className="font-display text-lg sm:col-span-2">Create promotion</h3>
      <Field label="Code">
        <input
          className={`${inputCls} w-full`}
          value={form.code}
          onChange={(e) => set("code", e.target.value.toUpperCase())}
          required
          minLength={3}
        />
      </Field>
      <Field label="Name">
        <input
          className={`${inputCls} w-full`}
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          required
        />
      </Field>
      <Field label="Kind">
        <select
          className={`${inputCls} w-full`}
          value={form.kind}
          onChange={(e) => set("kind", e.target.value)}
        >
          <option value="percent_discount">Percent discount</option>
          <option value="fixed_discount">Fixed discount</option>
          <option value="trial_extension">Trial extension</option>
        </select>
      </Field>
      <Field
        label={
          form.kind === "percent_discount"
            ? "Percent (0–100)"
            : form.kind === "fixed_discount"
              ? "Amount (major units)"
              : "Trial days"
        }
      >
        <input
          type="number"
          step="any"
          className={`${inputCls} w-full`}
          value={form.value}
          onChange={(e) => set("value", e.target.value)}
          required
        />
      </Field>
      <Field label="Global redemption limit (blank = unlimited)">
        <input
          type="number"
          className={`${inputCls} w-full`}
          value={form.maxRedemptions}
          onChange={(e) => set("maxRedemptions", e.target.value)}
        />
      </Field>
      <Field label="Per-tenant limit">
        <input
          type="number"
          className={`${inputCls} w-full`}
          value={form.perCompanyLimit}
          onChange={(e) => set("perCompanyLimit", e.target.value)}
          required
        />
      </Field>
      <Field label="Starts">
        <input
          type="date"
          className={`${inputCls} w-full`}
          value={form.startsAt}
          onChange={(e) => set("startsAt", e.target.value)}
        />
      </Field>
      <Field label="Ends">
        <input
          type="date"
          className={`${inputCls} w-full`}
          value={form.endsAt}
          onChange={(e) => set("endsAt", e.target.value)}
        />
      </Field>
      <Field label="Eligible plan (blank = all plans)">
        <select
          className={`${inputCls} w-full`}
          value={form.appliesToPlanId}
          onChange={(e) => set("appliesToPlanId", e.target.value)}
        >
          <option value="">All plans</option>
          {(plans ?? []).map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
            </option>
          ))}
        </select>
      </Field>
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
          {mutate.isPending ? "Saving…" : "Create promotion"}
        </button>
      </div>
    </form>
  );
}

function TestRedeemForm({
  onDone,
  onNotice,
}: {
  onDone: () => void;
  onNotice: (t: string) => void;
}) {
  const redeemFn = useServerFn(adminTestRedeemPromotion);
  const [code, setCode] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [reason, setReason] = useState("");
  const mutate = useMutation({
    mutationFn: () => redeemFn({ data: { code, companyId, reason, confirmed: true as const } }),
    onSuccess: (r) => {
      onNotice(`Redemption recorded: ${JSON.stringify(r.result)}`);
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Redemption failed"),
  });
  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          confirm(
            "Test-redeem this promotion for the tenant? This uses the atomic redemption RPC and counts against limits.",
          )
        )
          mutate.mutate();
      }}
    >
      <h3 className="font-display text-lg sm:col-span-2">Admin test-redeem for a tenant</h3>
      <Field label="Promotion code">
        <input
          className={`${inputCls} w-full`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
      </Field>
      <Field label="Tenant company ID">
        <input
          className={`${inputCls} w-full`}
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
          required
        />
      </Field>
      <Field label="Reason (audited)">
        <input
          className={`${inputCls} w-full`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={3}
        />
      </Field>
      <div className="flex items-end">
        <button className={primaryBtnCls} disabled={mutate.isPending}>
          {mutate.isPending ? "Redeeming…" : "Test-redeem"}
        </button>
      </div>
    </form>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/dashboard-shell";
import { getMySubscription, listPlans, openBillingPortal } from "@/lib/admin.functions";
import { createTenantTicket, getMyPrimaryCompany } from "@/lib/tickets.functions";
import { planFeatureLabel } from "@/lib/plan-features";

export const Route = createFileRoute("/_authenticated/dashboard/billing")({
  component: BillingPage,
});

function BillingPage() {
  const subFn = useServerFn(getMySubscription);
  const plansFn = useServerFn(listPlans);
  const portalFn = useServerFn(openBillingPortal);
  const ticketFn = useServerFn(createTenantTicket);
  const primaryCompanyFn = useServerFn(getMyPrimaryCompany);
  const { data: sub } = useQuery({ queryKey: ["my-subscription"], queryFn: () => subFn() });
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });
  const { data: primaryCompany } = useQuery({
    queryKey: ["my-primary-company"],
    queryFn: () => primaryCompanyFn(),
  });
  const [busy, setBusy] = useState(false);
  const [requesting, setRequesting] = useState<string | null>(null);
  const [requested, setRequested] = useState<ReadonlySet<string>>(new Set());

  const currentPlanCode = (sub as any)?.plans?.code ?? "free";
  const companyId =
    (sub as any)?.company_id ??
    (primaryCompany?.company as { id?: string } | null)?.id ??
    null;

  async function openPortal() {
    setBusy(true);
    try {
      const res = await portalFn({ data: { returnUrl: window.location.href } });
      if (res?.url) window.location.href = res.url;
    } catch (e: any) {
      const message = e?.message ?? "Could not open billing portal";
      if (/stripe not configured/i.test(message)) {
        toast.error(
          "The billing portal isn't available yet — plan changes are handled by our team. Use the Choose buttons below to request a change.",
        );
      } else {
        toast.error(message);
      }
    } finally {
      setBusy(false);
    }
  }

  // Phase C: a real upgrade path without Stripe (parked). Choosing a plan
  // records a tenant ticket — the team confirms the change with the owner;
  // no payment is taken by this action. Enterprise keeps "Contact sales",
  // which records an enquiry the same way instead of being a dead button.
  async function requestPlan(p: any) {
    if (!companyId) {
      toast.error("Could not determine your workspace. Please try again.");
      return;
    }
    const isEnterprise = p.code === "enterprise";
    setRequesting(p.id);
    try {
      await ticketFn({
        data: {
          company_id: companyId,
          subject: isEnterprise
            ? `Enterprise enquiry: ${p.name}`
            : `Plan upgrade request: ${p.name}`,
          body: `Owner requested ${isEnterprise ? "an Enterprise discussion" : `a change to the ${p.name} plan`} from the billing page. Current plan: ${(sub as any)?.plans?.name ?? "Free"}. No payment has been taken; confirm the change with the owner before applying it.`,
          priority: "normal",
        },
      });
      setRequested((prev) => new Set(prev).add(p.id));
      toast.success(
        isEnterprise
          ? "Enquiry recorded — our team will contact you about Enterprise."
          : `${p.name} upgrade requested — our team will confirm the change.`,
      );
    } catch (e: any) {
      toast.error(e?.message ?? "Could not record the request");
    } finally {
      setRequesting(null);
    }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
              Billing
            </p>
            <h1 className="mt-2 font-display text-3xl">Your plan</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Current plan: <strong>{(sub as any)?.plans?.name ?? "Free"}</strong>
              {sub?.status && <> · status {sub.status}</>}
            </p>
          </div>
          <button
            type="button"
            onClick={openPortal}
            disabled={busy}
            className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? "Opening…" : "Manage billing"}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          The billing portal lets you update payment methods, view invoices, and cancel or change
          your plan.
        </p>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans?.map((p: any) => {
            const active = p.code === currentPlanCode;
            const isEnterprise = p.code === "enterprise";
            const wasRequested = requested.has(p.id);
            return (
              <div
                key={p.id}
                className={`flex flex-col rounded-xl border p-5 ${active ? "border-foreground bg-card" : "border-border bg-card"}`}
              >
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
                      {planFeatureLabel(k)}: {v ? "✓" : "—"}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-4">
                  <button
                    type="button"
                    disabled={active || wasRequested || requesting === p.id}
                    onClick={active || wasRequested ? undefined : () => void requestPlan(p)}
                    className={`w-full rounded-md px-3 py-2 text-xs font-semibold ${
                      active
                        ? "bg-foreground text-background"
                        : "border border-border bg-background text-foreground hover:border-foreground"
                    } disabled:cursor-default`}
                  >
                    {active
                      ? "Current plan"
                      : wasRequested
                        ? "Requested ✓"
                        : requesting === p.id
                          ? "Requesting…"
                          : isEnterprise
                            ? "Contact sales"
                            : `Choose ${p.name}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Choosing a plan records a request with our team — no payment is taken here. Plan
          changes are confirmed with you before they apply.
        </p>
      </div>
    </DashboardShell>
  );
}

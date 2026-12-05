import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/dashboard-shell";
import { getMySubscription, listPlans, openBillingPortal } from "@/lib/admin.functions";
import { createTenantTicket, getMyPrimaryCompany } from "@/lib/tickets.functions";
import {
  planFeatureDescription,
  planFeatureLabel,
  planBookingsLine,
  planStaffLine,
  orderedPlanFeatureKeys,
} from "@/lib/plan-features";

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

  const currentPlanCode = sub?.plans?.code ?? "free";
  const companyId =
    sub?.company_id ?? (primaryCompany?.company as { id?: string } | null)?.id ?? null;

  // Every card renders the SAME feature rows in the SAME order (the union
  // of keys across all plans), so the ✓/— marks line up card to card.
  const featureKeys = orderedPlanFeatureKeys(plans ?? []);

  async function openPortal() {
    setBusy(true);
    try {
      const res = await portalFn({ data: { returnUrl: window.location.href } });
      if (res?.url) window.location.href = res.url;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not open billing portal";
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
  async function requestPlan(p: Awaited<ReturnType<typeof listPlans>>[number]) {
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
          body: `Owner requested ${isEnterprise ? "an Enterprise discussion" : `a change to the ${p.name} plan`} from the billing page. Current plan: ${sub?.plans?.name ?? "Free"}. No payment has been taken; confirm the change with the owner before applying it.`,
          priority: "normal",
        },
      });
      setRequested((prev) => new Set(prev).add(p.id));
      toast.success(
        isEnterprise
          ? "Enquiry recorded — our team will contact you about Enterprise."
          : `${p.name} upgrade requested — our team will confirm the change.`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not record the request");
    } finally {
      setRequesting(null);
    }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Billing
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold">Your plan</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Current plan: <strong>{sub?.plans?.name ?? "Free"}</strong>
              {sub?.status && <> · status {sub.status}</>}
            </p>
          </div>
          <button
            type="button"
            onClick={openPortal}
            disabled={busy}
            className="rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:border-foreground disabled:opacity-50"
          >
            {busy ? "Opening…" : "Manage billing"}
          </button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans?.map((p) => {
            const active = p.code === currentPlanCode;
            const isEnterprise = p.code === "enterprise";
            const wasRequested = requested.has(p.id);
            return (
              <div
                key={p.id}
                className={`workspace-billing-plan flex flex-col rounded-xl border p-5 ${active ? "workspace-billing-plan--active" : "border-border bg-card"}`}
              >
                <h3 className="mt-1 font-display text-xl">{p.name}</h3>
                <p className="mt-2 text-2xl font-semibold">
                  ${(p.price_cents / 100).toFixed(0)}
                  <span className="text-sm font-normal text-muted-foreground">/mo</span>
                </p>
                <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                  <li className="workspace-billing-feature is-included">
                    <span aria-hidden="true" className="workspace-billing-feature__mark">
                      ✓
                    </span>
                    <span>{planBookingsLine(p.max_bookings_per_month)}</span>
                  </li>
                  <li className="workspace-billing-feature is-included">
                    <span aria-hidden="true" className="workspace-billing-feature__mark">
                      ✓
                    </span>
                    <span>{planStaffLine(p.max_staff)}</span>
                  </li>
                  {featureKeys.map((k) => {
                    const features: Record<string, unknown> =
                      p.features && typeof p.features === "object" && !Array.isArray(p.features)
                        ? p.features
                        : {};
                    const v = Boolean(features[k]);
                    return (
                      <li
                        key={k}
                        className={`workspace-billing-feature ${v ? "is-included" : "is-excluded"}`}
                      >
                        <span aria-hidden="true" className="workspace-billing-feature__mark">
                          {v ? "✓" : "—"}
                        </span>
                        <span>
                          <strong className="font-medium text-foreground">
                            {planFeatureLabel(k)}
                          </strong>
                          {" — "}
                          {planFeatureDescription(k, v)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-auto pt-4">
                  {active ? (
                    <span className="workspace-billing-plan__current">Current plan</span>
                  ) : wasRequested ? (
                    <span className="workspace-billing-plan__requested">Requested ✓</span>
                  ) : (
                    <button
                      type="button"
                      disabled={requesting === p.id}
                      onClick={() => void requestPlan(p)}
                      className="workspace-billing-plan__action w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground hover:border-foreground disabled:cursor-default"
                    >
                      {requesting === p.id
                        ? "Requesting…"
                        : isEnterprise
                          ? "Contact sales"
                          : `Choose ${p.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </DashboardShell>
  );
}

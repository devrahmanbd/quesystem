import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { getMySubscription, listPlans } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/dashboard/billing")({ component: BillingPage });

function BillingPage() {
  const subFn = useServerFn(getMySubscription);
  const plansFn = useServerFn(listPlans);
  const { data: sub } = useQuery({ queryKey: ["my-subscription"], queryFn: () => subFn() });
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });

  const currentPlanCode = (sub as any)?.plans?.code ?? "free";

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Billing</p>
          <h1 className="mt-2 font-display text-3xl">Your plan</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Current plan: <strong>{(sub as any)?.plans?.name ?? "Free"}</strong>
            {sub?.status && <> · status {sub.status}</>}
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans?.map((p: any) => {
            const active = p.code === currentPlanCode;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-5 ${active ? "border-foreground bg-card" : "border-border bg-card"}`}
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
                      {k}: {v ? "✓" : "—"}
                    </li>
                  ))}
                </ul>
                <button
                  disabled={active}
                  className="mt-4 w-full rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50"
                >
                  {active ? "Current plan" : "Contact sales"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </DashboardShell>
  );
}

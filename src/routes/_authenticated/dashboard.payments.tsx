import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { WorkspaceModuleHeader } from "@/components/workspace-module-header";
import { getMyCompany } from "@/lib/companies.functions";
import {
  listPaymentAccounts,
  upsertPaymentAccount,
  deletePaymentAccount,
  startOnboarding,
} from "@/lib/payments-accounts.functions";

export const Route = createFileRoute("/_authenticated/dashboard/payments")({
  component: PaymentsPage,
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

type ProviderId = "stripe" | "paypal" | "twocheckout" | "authorizenet";

/**
 * Payments are PARKED by owner decision (2026-11-17: "Keep stripe out for
 * now"). Stripe keys: zero anywhere; no charge, deposit, or refund path is
 * live. The page therefore lists what is real (stored payment accounts) and
 * disables every connect/onboard action until Stripe is re-enabled — a
 * Connect button that cannot complete would imply charging works. The old
 * header copy claimed a per-transaction commission; the product definition
 * is a flat subscription with no booking take-rate and no commission on a
 * business's own customers, so that claim is removed, not softened.
 */
const PAYMENTS_PARKED = true;

const PROVIDERS: { id: ProviderId; label: string; needsOnboarding: boolean }[] = [
  { id: "stripe", label: "Stripe Connect", needsOnboarding: true },
  { id: "paypal", label: "PayPal Partner", needsOnboarding: true },
  { id: "twocheckout", label: "2Checkout (Verifone)", needsOnboarding: false },
  { id: "authorizenet", label: "Authorize.net", needsOnboarding: false },
];

function PaymentsPage() {
  const qc = useQueryClient();
  const myCo = useServerFn(getMyCompany);
  const list = useServerFn(listPaymentAccounts);
  const onboard = useServerFn(startOnboarding);
  const remove = useServerFn(deletePaymentAccount);
  const save = useServerFn(upsertPaymentAccount);

  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => myCo() });
  const { data: accounts } = useQuery({
    queryKey: ["payment-accounts", company?.id],
    queryFn: () => list({ data: { companyId: company!.id } }),
    enabled: !!company,
  });

  const onboardM = useMutation({
    mutationFn: (p: ProviderId) => onboard({ data: { companyId: company!.id, provider: p } }),
    onSuccess: ({ url }) => {
      if (url) window.location.href = url;
    },
  });

  const removeM = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-accounts"] }),
  });

  if (!company)
    return (
      <DashboardShell>
        <p>Create a business first.</p>
      </DashboardShell>
    );

  return (
    <DashboardShell>
      <div className="space-y-6">
        <WorkspaceModuleHeader
          eyebrow="Payments"
          title="Payment providers"
          description="QUE charges a flat monthly subscription. There is no per-booking fee and no commission on your own customers."
        />
        <div className="workspace-module-note" role="note">
          <p>Payments are paused — Stripe is parked by the owner&apos;s decision.</p>
          <p>
            No charges, deposits, or refunds can be collected until Stripe is configured. Provider
            connections below are disabled until then; stored payment accounts are listed as they
            are, and disconnecting one still works.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {PROVIDERS.map((p) => {
            const acc = (accounts ?? []).find((a) => a.provider === p.id);
            return (
              <div key={p.id} className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display text-lg">{p.label}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Connection disabled while payments are paused.
                    </p>
                  </div>
                  {acc?.charges_enabled && (
                    <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-xs text-green-300">
                      Active
                    </span>
                  )}
                </div>

                {acc ? (
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Mode</span>
                      <span className="capitalize">{acc.mode}</span>
                    </div>
                    {acc.account_id && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Account</span>
                        <span className="font-mono">{acc.account_id.slice(0, 18)}…</span>
                      </div>
                    )}
                    <div className="flex gap-2 pt-2">
                      {p.needsOnboarding && (
                        <button
                          onClick={() => onboardM.mutate(p.id)}
                          className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
                          disabled={PAYMENTS_PARKED}
                          title={
                            PAYMENTS_PARKED
                              ? "Payments are paused while Stripe is parked"
                              : undefined
                          }
                        >
                          {acc.charges_enabled ? "Manage" : "Continue onboarding"}
                        </button>
                      )}
                      <button
                        onClick={() => removeM.mutate(acc.id)}
                        className="rounded border px-3 py-1.5 text-xs"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {p.needsOnboarding && (
                      <button
                        onClick={() => onboardM.mutate(p.id)}
                        className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
                        disabled={PAYMENTS_PARKED || onboardM.isPending}
                        title={
                          PAYMENTS_PARKED ? "Payments are paused while Stripe is parked" : undefined
                        }
                      >
                        Connect with {p.label}
                      </button>
                    )}
                    <ByoForm
                      provider={p.id}
                      companyId={company.id}
                      onDone={() => qc.invalidateQueries({ queryKey: ["payment-accounts"] })}
                      save={save}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <KycBanner company={company} />
      </div>
    </DashboardShell>
  );
}

function ByoForm({
  provider,
  companyId,
  onDone,
  save,
}: {
  provider: ProviderId;
  companyId: string;
  onDone: () => void;
  save: ReturnType<typeof useServerFn<typeof upsertPaymentAccount>>;
}) {
  const [open, setOpen] = useState(false);
  const fields: Record<ProviderId, { name: string; placeholder: string }[]> = {
    stripe: [{ name: "secret_key", placeholder: "sk_live_…" }],
    paypal: [
      { name: "client_id", placeholder: "PayPal client ID" },
      { name: "client_secret", placeholder: "PayPal secret" },
    ],
    twocheckout: [{ name: "merchant_code", placeholder: "Merchant code" }],
    authorizenet: [
      { name: "api_login_id", placeholder: "API login ID" },
      { name: "transaction_key", placeholder: "Transaction key" },
    ],
  };
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded border px-3 py-1.5 text-xs disabled:opacity-50"
        disabled={PAYMENTS_PARKED}
        title={PAYMENTS_PARKED ? "Payments are paused while Stripe is parked" : undefined}
      >
        Use my own account
      </button>
    );
  }
  return (
    <form
      className="mt-2 w-full space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const credentials: Record<string, unknown> = {};
        fields[provider].forEach((x) => (credentials[x.name] = f.get(x.name)));
        await save({
          data: { companyId, provider, mode: "byo", credentials, is_default: true },
        });
        setOpen(false);
        onDone();
      }}
    >
      {fields[provider].map((x) => (
        <input
          key={x.name}
          name={x.name}
          placeholder={x.placeholder}
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          required
        />
      ))}
      <div className="flex gap-2">
        <button className="rounded bg-foreground px-3 py-1.5 text-xs text-background">Save</button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded border px-3 py-1.5 text-xs"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function KycBanner({
  company,
}: {
  company: NonNullable<Awaited<ReturnType<typeof getMyCompany>>>;
}) {
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
      <strong>Payments are paused.</strong> Stripe is parked, so onboarding stays disabled and no
      customer payment can be collected through the booking flow. Stored company state: KYC{" "}
      <span className="font-mono">{company.kyc_status}</span>, payments{" "}
      {company.payments_enabled ? "enabled" : "not enabled"}.
    </div>
  );
}

// @ts-nocheck
import { createFileRoute } from '@tanstack/react-router'
/**
 * Phase 7.1 canonical communications console: a compact redacted read model
 * for database-owned booking lifecycle intent facts. This page never sends,
 * retries, schedules, configures, or reveals communication content.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import { getMyCompany } from "@/lib/companies.functions";
import {
  type GovernedCommunicationIntent,
  communicationIntentLabel,
  communicationIntentStateCopy,
} from "@/lib/governed-communication-intents";
import { listGovernedCommunicationIntents } from "@/lib/governed-communication-intents.functions";
import {
  LOCAL_VISUAL_COMMUNICATION_INTENTS,
  isLocalVisualDashboardFixture,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/communications")({
  component: GovernedCommunicationsPage,
});

function formatOccurredAt(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf())
    ? "Time unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

function GoveredIntentRow({ intent }: { intent: GovernedCommunicationIntent }) {
  return (
    <li className="grid gap-3 border-t border-border py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{communicationIntentLabel(intent.lifecycle_kind)}</p>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {intent.status.replaceAll("_", " ")}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {communicationIntentStateCopy(intent.status, intent.reason_code)}
        </p>
      </div>
      <div className="text-sm text-muted-foreground sm:text-right">
        <p>{formatOccurredAt(intent.created_at)}</p>
        <p className="mt-1 text-xs">Booking revision {intent.booking_operation_version}</p>
      </div>
    </li>
  );
}

function GovernedCommunicationsPage() {
  const localVisualFixture = isLocalVisualDashboardFixture();
  return localVisualFixture ? <GovernedCommunicationsLocalVisualFixture /> : <GovernedCommunicationsDataPage />;
}

function GovernedCommunicationsDataPage() {
  const getMine = useServerFn(getMyCompany);
  const listIntents = useServerFn(listGovernedCommunicationIntents);
  const { has } = usePermissions();
  const canManage = has("communications.manage");
  const companyQuery = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getMine(),
  });
  const company = companyQuery.data;
  const intentsQuery = useQuery({
    queryKey: ["governed-communication-intents", company?.id],
    queryFn: () => listIntents({ data: { companyId: company!.id } }),
    enabled: Boolean(company?.id && canManage),
  });

  if (companyQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading workspace communication state…</p>;
  }
  if (!company) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-display text-2xl">A workspace is required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create or join a workspace before reviewing its governed booking communication state.
        </p>
      </section>
    );
  }
  if (!canManage) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Communication access
        </p>
        <h1 className="mt-2 font-display text-2xl">Communication state is restricted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An owner can grant the tenant-scoped <code>communications.manage</code> capability to an authorized
          operator. Dashboard visibility never substitutes for database enforcement.
        </p>
      </section>
    );
  }

  const intents = intentsQuery.data ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
            Booking communications
          </p>
          <h1 className="mt-1 font-display text-3xl tracking-tight">Lifecycle intent, not delivery</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            This ledger records governed booking lifecycle facts. Delivery is disabled, so no provider, customer,
            credential, template, or message content is shown or contacted here.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => void intentsQuery.refetch()} disabled={intentsQuery.isFetching}>
          {intentsQuery.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </header>

      <aside className="rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-display text-xl">Current delivery boundary</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Every displayed record is <strong className="font-semibold text-foreground">delivery disabled</strong>.
          This phase cannot send, schedule, retry, configure, or claim delivery of email, SMS, WhatsApp, calls,
          QBX, webhooks, or automated messages.
        </p>
      </aside>

      <section aria-labelledby="communication-intents-heading" className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="communication-intents-heading" className="font-display text-2xl">Recent intent state</h2>
            <p className="mt-1 text-sm text-muted-foreground">Up to 100 redacted lifecycle records for this workspace.</p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">{intents.length}</span>
        </div>

        {intentsQuery.isError ? (
          <div className="mt-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">Communication state could not be verified.</p>
            <p className="mt-1 text-muted-foreground">
              No delivery is assumed. Refresh to recover from a transient workspace or policy error.
            </p>
          </div>
        ) : intents.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-border p-7 text-center">
            <h3 className="font-display text-lg">No governed lifecycle intents yet</h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
              A new booking, cancellation, or reschedule will create a redacted internal record after the approved
              database migration. It will not contact anyone.
            </p>
          </div>
        ) : (
          <ul className="mt-5">
            {intents.map((intent) => <GoveredIntentRow key={intent.id} intent={intent} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function GovernedCommunicationsLocalVisualFixture() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10" data-testid="governed-communications-fixture">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">Booking communications</p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">Lifecycle intent, not delivery</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Local fixture only. It has no identity, no customer data, no mutable identifiers, and no delivery action.
        </p>
      </header>
      <aside className="rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-display text-xl">Delivery remains disabled</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This fixture demonstrates redacted state only. No provider, credential, message, recipient, action token,
          queue, call, webhook, or retry is present.
        </p>
      </aside>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Recent intent state</h2>
            <p className="mt-1 text-sm text-muted-foreground">Preview records are non-mutating and redacted.</p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">{LOCAL_VISUAL_COMMUNICATION_INTENTS.length}</span>
        </div>
        <ul className="mt-5">
          {LOCAL_VISUAL_COMMUNICATION_INTENTS.map((intent) => <GoveredIntentRow key={intent.id} intent={intent} />)}
        </ul>
      </section>
    </div>
  );
}

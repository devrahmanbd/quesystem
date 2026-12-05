// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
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
  type CommunicationChannelStatus,
  getCommunicationChannelStatus,
} from "@/lib/communication-channels.functions";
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
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
        parsed,
      );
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
  return localVisualFixture ? (
    <GovernedCommunicationsLocalVisualFixture />
  ) : (
    <GovernedCommunicationsDataPage />
  );
}

function GovernedCommunicationsDataPage() {
  const getMine = useServerFn(getMyCompany);
  const listIntents = useServerFn(listGovernedCommunicationIntents);
  const getChannels = useServerFn(getCommunicationChannelStatus);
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
  const channelsQuery = useQuery({
    queryKey: ["communication-channel-status", company?.id],
    queryFn: () => getChannels({ data: { companyId: company!.id } }),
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
          An owner can grant the tenant-scoped <code>communications.manage</code> capability to an
          authorized operator. Dashboard visibility never substitutes for database enforcement.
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
          <h1 className="mt-1 font-display text-3xl tracking-tight">
            Lifecycle intent, not delivery
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            This ledger records governed booking lifecycle facts. Delivery is disabled, so no
            provider, customer, credential, template, or message content is shown or contacted here.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void intentsQuery.refetch()}
          disabled={intentsQuery.isFetching}
        >
          {intentsQuery.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </header>

      <aside className="rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-display text-xl">Current delivery boundary</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Every displayed record is{" "}
          <strong className="font-semibold text-foreground">delivery disabled</strong>. This phase
          cannot send, schedule, retry, configure, or claim delivery of email, SMS, WhatsApp, calls,
          QBX, webhooks, or automated messages.
        </p>
      </aside>

      <ChannelStatusSection
        status={channelsQuery.data ?? null}
        isLoading={channelsQuery.isPending}
        isError={channelsQuery.isError}
        onRetry={() => void channelsQuery.refetch()}
      />

      <section
        aria-labelledby="communication-intents-heading"
        className="rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="communication-intents-heading" className="font-display text-2xl">
              Recent intent state
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Up to 100 redacted lifecycle records for this workspace.
            </p>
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
              A new booking, cancellation, or reschedule will create a redacted internal record
              after the approved database migration. It will not contact anyone.
            </p>
          </div>
        ) : (
          <ul className="mt-5">
            {intents.map((intent) => (
              <GoveredIntentRow key={intent.id} intent={intent} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * Channel connection state, presence-only. A channel is "Connected" only
 * when a sender credential is present for this workspace; everything else
 * is "Not connected" with what it would need. No channel is shown as live
 * on the strength of code existing — SMS has an adapter and zero configured
 * credentials, WhatsApp has only the rejected UltraMsg path, Telegram is an
 * icon, Discord and voice have no runtime at all.
 */
function ChannelStatusSection({
  status,
  isLoading,
  isError,
  onRetry,
}: {
  status: CommunicationChannelStatus | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  return (
    <section
      aria-labelledby="communication-channels-heading"
      className="rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <h2 id="communication-channels-heading" className="font-display text-2xl">
        Channels — staged, not live
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Connection state for this workspace, checked from credential presence only. Nothing here
        sends a message or places a call.
      </p>

      {isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground" role="status">
          Checking channel state…
        </p>
      ) : isError || !status ? (
        <div className="mt-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-medium">Channel state could not be verified.</p>
          <p className="mt-1 text-muted-foreground">
            No channel is assumed connected.{" "}
            <button type="button" className="underline" onClick={onRetry}>
              Retry
            </button>
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <ChannelCard
              name="SMS"
              connected={status.sms.configured}
              stateLine={
                status.sms.configured
                  ? "Connected — Twilio sender credentials are present for this workspace."
                  : "Not connected — no Twilio sender credentials for this workspace."
              }
              needs="What it needs: a Twilio account SID, auth token, and sending number, stored per workspace. The SMS adapter and reminder orchestration exist; the sender does not."
            />
            <ChannelCard
              name="WhatsApp"
              connected={false}
              stateLine="Not connected — the Meta WhatsApp Business Platform Cloud API adapter is not built."
              needs="What it needs: Meta's official WhatsApp Business Platform Cloud API, directly — not Twilio, not UltraMsg (owner decision, 2026-11-20). The existing code is the rejected UltraMsg path."
              warning={
                status.whatsapp.legacyUltraMsgPresent
                  ? "Legacy UltraMsg credentials are present for this workspace. They are not used."
                  : undefined
              }
            />
            <ChannelCard
              name="Telegram"
              connected={false}
              stateLine="Not connected — no Telegram adapter exists."
              needs="What it needs: an official Telegram Bot API integration, with its bot token stored securely at implementation time."
            />
            <ChannelCard
              name="Discord"
              connected={false}
              stateLine="Not connected — no Discord integration exists."
              needs="What it needs: an official Discord bot integration, with its bot token stored securely at implementation time."
            />
            <ChannelCard
              name="Voice / calls"
              connected={false}
              stateLine="Not connected — no telephony runtime exists in the QUE fleet today, and no code dispatches calls."
              needs="What it needs: the QBX re-wire (sequenced later by owner decision) or another telephony runtime. The voice contract names a QBX adapter slot; scheduling a call only persists a row."
            />
            <ChannelCard
              name="Email"
              connected={status.email.configured}
              stateLine={
                status.email.configured
                  ? "Configured — a Resend API key is present for this workspace."
                  : "Not connected — no email sender is configured for this workspace."
              }
              needs="What it needs: a Resend (or SMTP) sender, configured by the owner. Until then, password recovery and email reminders cannot send."
            />
          </div>

          <div className="mt-5 rounded-xl border border-border p-4">
            <h3 className="font-display text-lg">Reminder attempts on record</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Scheduler records for this workspace, by the only statuses the backend distinguishes.
              There is no delivered state anywhere in the product.
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(
                [
                  ["Pending", status.reminderAttempts.pending],
                  ["Sent", status.reminderAttempts.sent],
                  ["Failed", status.reminderAttempts.failed],
                  ["Suppressed", status.reminderAttempts.suppressed],
                  ["Cancelled", status.reminderAttempts.cancelled],
                ] as const
              ).map(([label, count]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{count}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">
              “Sent” means the scheduler recorded a handoff to the provider path — never proven
              carrier delivery. “Suppressed” means no sender was configured for that attempt. A sent
              reminder must never be read as a delivered message.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function ChannelCard({
  name,
  connected,
  stateLine,
  needs,
  warning,
}: {
  name: string;
  connected: boolean;
  stateLine: string;
  needs: string;
  warning?: string;
}) {
  return (
    <article className="rounded-xl border border-border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-lg">{name}</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
            connected
              ? "bg-green-500/15 text-green-700 dark:text-green-300"
              : "bg-muted px-2 py-0.5 text-muted-foreground"
          }`}
        >
          {connected ? "Connected" : "Not connected"}
        </span>
      </div>
      <p className="mt-2 text-sm">{stateLine}</p>
      <p className="mt-1 text-sm text-muted-foreground">{needs}</p>
      {warning ? (
        <p className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-sm">
          {warning}
        </p>
      ) : null}
    </article>
  );
}

function GovernedCommunicationsLocalVisualFixture() {
  return (
    <div
      className="mx-auto max-w-4xl space-y-6 pb-10"
      data-testid="governed-communications-fixture"
    >
      <header className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Booking communications
        </p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">
          Lifecycle intent, not delivery
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Local fixture only. It has no identity, no customer data, no mutable identifiers, and no
          delivery action.
        </p>
      </header>
      <aside className="rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-display text-xl">Delivery remains disabled</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This fixture demonstrates redacted state only. No provider, credential, message,
          recipient, action token, queue, call, webhook, or retry is present.
        </p>
      </aside>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Recent intent state</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Preview records are non-mutating and redacted.
            </p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">
            {LOCAL_VISUAL_COMMUNICATION_INTENTS.length}
          </span>
        </div>
        <ul className="mt-5">
          {LOCAL_VISUAL_COMMUNICATION_INTENTS.map((intent) => (
            <GoveredIntentRow key={intent.id} intent={intent} />
          ))}
        </ul>
      </section>
    </div>
  );
}

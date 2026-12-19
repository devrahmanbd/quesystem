/**
 * Quiet Momentum dashboard reminder: Recovery is a calm, owner-governed
 * reconciliation surface. Manual actions (task start/complete/dismiss,
 * waitlist offers for released slots) run through protected, audited
 * commands; the page shows only recorded states — an offer notification
 * is queued until the router records suppressed or sent.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Clock3, ListTodo, RefreshCw, ShieldCheck } from "@/components/icons";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import {
  getRecoveryQueue,
  type RecoveryQueueSnapshot,
  type RecoveryQueueTask,
} from "@/lib/recovery-queue.functions";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_RECOVERY_QUEUE,
} from "@/lib/local-visual-dashboard-fixture";
import { withQueryTimeout } from "@/lib/query-timeout";
import {
  getEligibleWaitlistEntries,
  getRecoveryOfferBoard,
  notificationStateLabel,
  offerReleasedSlotToWaitlist,
  transitionRecoveryTask,
  type RecoveryOfferBoard,
  type RecoveryTaskAction,
  type ReleasedSlotBoardRow,
} from "@/lib/recovery-actions.functions";

export const Route = createFileRoute("/_authenticated/dashboard/recovery")({
  component: RecoveryWorkspace,
  head: () => ({
    meta: [
      { title: "Recovery — Que workspace" },
      {
        name: "description",
        content: "Review owner-authorized booking recovery tasks and reconcile next actions.",
      },
    ],
  }),
});

const KIND_LABEL: Record<RecoveryQueueTask["kind"], string> = {
  noshow_recovery: "No-show recovery",
  rebook_declined: "Rebook declined",
  first_visit_welcome: "First visit welcome",
  confirm_pending: "Confirmation pending",
  review_request: "Review request",
  general: "General follow-up",
};

const PRIORITY_LABEL: Record<RecoveryQueueTask["priority"], string> = {
  0: "Urgent",
  1: "High",
  2: "Normal",
  3: "Low",
};

function RecoveryWorkspace() {
  const recoveryFn = useServerFn(getRecoveryQueue);
  const { has: hasPermission, loading: permissionsLoading } = usePermissions();
  const fixture = isLocalVisualDashboardFixture();
  const canRequestQueue = fixture || hasPermission("bookings.view");
  const query = useQuery({
    queryKey: ["recovery-queue"],
    enabled: !fixture && !permissionsLoading && canRequestQueue,
    queryFn: () => withQueryTimeout(recoveryFn(), "Recovery queue", 12_000),
    retry: false,
    staleTime: 30_000,
  });
  const accessDenied =
    !permissionsLoading &&
    (!canRequestQueue ||
      (query.error instanceof Error &&
        query.error.message === "Recovery queue access is not available for this role."));
  const snapshot: RecoveryQueueSnapshot | undefined = fixture
    ? (LOCAL_VISUAL_RECOVERY_QUEUE as RecoveryQueueSnapshot)
    : !accessDenied && query.isSuccess
      ? query.data
      : undefined;

  return (
    <DashboardShell>
      <main
        className="mx-auto grid w-full max-w-6xl gap-5"
        aria-labelledby="recovery-workspace-title"
      >
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h1
            id="recovery-workspace-title"
            className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl"
          >
            Recovery
          </h1>
          <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Owner-only · Actions audited
          </div>
        </header>

        {!fixture && (permissionsLoading || (canRequestQueue && query.isPending)) ? (
          <RecoveryLoading />
        ) : null}

        {accessDenied ? (
          <section className="workspace-panel grid gap-3 p-5 sm:p-7" role="status">
            <h2 className="text-lg font-semibold text-foreground">Recovery access unavailable</h2>
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              This owner-only queue is unavailable for your workspace role.
            </p>
          </section>
        ) : null}

        {canRequestQueue && !accessDenied && query.isError && !fixture ? (
          <section className="workspace-panel grid gap-4 p-5 sm:p-7" role="status">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              <div>
                <h2 className="font-semibold text-foreground">Recovery queue unavailable</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  No queue data is shown until the operational source is available.
                </p>
              </div>
            </div>
            <Button variant="outline" className="w-fit" onClick={() => void query.refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry queue
            </Button>
          </section>
        ) : null}

        {snapshot ? <RecoveryQueue snapshot={snapshot} canAct={!fixture} /> : null}
      </main>
    </DashboardShell>
  );
}

function RecoveryLoading() {
  return (
    <section className="grid gap-4" aria-label="Loading recovery queue">
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="workspace-panel h-28 animate-pulse" />
        ))}
      </div>
      <div className="workspace-panel h-80 animate-pulse" />
    </section>
  );
}

function RecoveryQueue({ snapshot, canAct }: { snapshot: RecoveryQueueSnapshot; canAct: boolean }) {
  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Recovery queue summary">
        <QueueMetric
          label="Active work"
          value={snapshot.openCount}
          description="Open or in progress"
        />
        <QueueMetric
          label="Urgent or high"
          value={snapshot.urgentCount}
          description="Needs a timely decision"
          tone="attention"
        />
        <QueueMetric
          label="Overdue"
          value={snapshot.overdueCount}
          description="Past its recorded due time"
          tone="attention"
        />
      </section>

      <section
        className="workspace-panel grid gap-5 p-5 sm:p-7"
        aria-labelledby="recovery-queue-title"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <ListTodo className="h-4 w-4" />
              Active queue
            </div>
            <h2 id="recovery-queue-title" className="sr-only">
              Active recovery tasks
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Last checked {formatUtc(snapshot.fetchedAt)}
          </p>
        </div>

        {snapshot.tasks.length === 0 ? (
          <div className="rounded-xl bg-muted/60 p-5" role="status">
            <h3 className="font-semibold text-foreground">No active tasks</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              This does not indicate delivery or recovery system health.
            </p>
          </div>
        ) : (
          <ol className="grid gap-3" aria-label="Active recovery tasks">
            {snapshot.tasks.map((task) => (
              <RecoveryTaskCard key={task.id} task={task} canAct={canAct} />
            ))}
          </ol>
        )}
      </section>

      {canAct ? <ReleasedSlotsBoard /> : null}

      <section className="workspace-panel grid gap-3 p-5 sm:grid-cols-[auto_1fr] sm:items-start sm:p-7">
        <Clock3 className="h-5 w-5 text-primary" />
        <div>
          <h2 className="font-semibold text-foreground">Manual actions, honestly recorded</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
            Task changes and waitlist offers are owner-only and written to an audit ledger. An offer
            notification is queued, not sent, until the notification router records it as suppressed
            (channel off) or sent. Booking changes, message retries, and replay remain unavailable.
          </p>
        </div>
      </section>
    </>
  );
}

function QueueMetric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  description?: string;
  tone?: "default" | "attention";
}) {
  return (
    <article className="workspace-panel grid gap-1 p-5">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p
        className={
          tone === "attention"
            ? "text-3xl font-semibold text-amber-700"
            : "text-3xl font-semibold text-foreground"
        }
      >
        {value}
      </p>
    </article>
  );
}

function RecoveryTaskCard({ task, canAct }: { task: RecoveryQueueTask; canAct: boolean }) {
  const queryClient = useQueryClient();
  const transitionFn = useServerFn(transitionRecoveryTask);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (action: RecoveryTaskAction) =>
      transitionFn({ data: { taskId: task.id, action, operationId: crypto.randomUUID() } }),
    onSuccess: async (result) => {
      if (result.ok) {
        setMessage(
          result.status === "in_progress"
            ? "Task started."
            : result.status === "closed"
              ? "Task completed."
              : "Task dismissed.",
        );
        await queryClient.invalidateQueries({ queryKey: ["recovery-queue"] });
      } else {
        setMessage(result.message);
      }
    },
    onError: () => setMessage("The task could not be updated. Refresh and try again."),
  });

  return (
    <li className="rounded-xl border border-border/70 bg-background/60 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">
              {KIND_LABEL[task.kind]}
            </span>
            <span
              className={
                task.priority <= 1
                  ? "rounded-full bg-amber-100 px-2.5 py-1 text-amber-800"
                  : "rounded-full bg-muted px-2.5 py-1 text-muted-foreground"
              }
            >
              {PRIORITY_LABEL[task.priority]}
            </span>
            <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
              {task.status === "in_progress" ? "In progress" : "Open"}
            </span>
          </div>
          <h3 className="text-base font-semibold text-foreground">{task.title}</h3>
          {task.description ? (
            <p className="max-w-3xl text-sm leading-6 text-muted-foreground">{task.description}</p>
          ) : null}
          {canAct ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {task.status === "open" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate("start")}
                >
                  Start
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate("complete")}
              >
                Complete
              </Button>
              {confirmDismiss ? (
                <>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="min-h-11"
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate("dismiss")}
                  >
                    Confirm dismiss
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    disabled={mutation.isPending}
                    onClick={() => setConfirmDismiss(false)}
                  >
                    Keep task
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-11"
                  disabled={mutation.isPending}
                  onClick={() => setConfirmDismiss(true)}
                >
                  Dismiss
                </Button>
              )}
              {mutation.isPending ? (
                <span className="text-xs text-muted-foreground" role="status">
                  Recording…
                </span>
              ) : null}
            </div>
          ) : null}
          {message ? (
            <p className="text-sm text-muted-foreground" role="status">
              {message}
            </p>
          ) : null}
        </div>
        <p className="shrink-0 text-xs text-muted-foreground">
          {task.dueAt ? `Due ${formatUtc(task.dueAt)}` : "No recorded due time"}
        </p>
      </div>
    </li>
  );
}

function ReleasedSlotsBoard() {
  const boardFn = useServerFn(getRecoveryOfferBoard);
  const query = useQuery({
    queryKey: ["recovery-offer-board"],
    queryFn: () => withQueryTimeout(boardFn(), "Released slots", 12_000),
    retry: false,
    staleTime: 30_000,
  });

  return (
    <section
      className="workspace-panel grid gap-5 p-5 sm:p-7"
      aria-labelledby="released-slots-title"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 id="released-slots-title" className="text-base font-semibold text-foreground">
            Released slots
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Offer an open slot to a waiting customer. The offer expires on the business hold setting
            and does not reserve the slot.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => void query.refetch()}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh slots
        </Button>
      </div>

      {query.isPending ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading released slots…
        </p>
      ) : query.isError ? (
        <p className="text-sm text-muted-foreground" role="alert">
          Released slots are unavailable right now. No offer can be recorded until the board loads.
        </p>
      ) : query.data.slots.length === 0 ? (
        <div className="rounded-xl bg-muted/60 p-5" role="status">
          <h3 className="font-semibold text-foreground">No released slots</h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Cancelled or released future appointments will appear here while they can still be
            offered.
          </p>
        </div>
      ) : (
        <ol className="grid gap-3" aria-label="Released slots">
          {query.data.slots.map((slot) => (
            <ReleasedSlotCard key={slot.bookingId} slot={slot} />
          ))}
        </ol>
      )}
    </section>
  );
}

function ReleasedSlotCard({ slot }: { slot: ReleasedSlotBoardRow }) {
  const queryClient = useQueryClient();
  const offerFn = useServerFn(offerReleasedSlotToWaitlist);
  const eligibleFn = useServerFn(getEligibleWaitlistEntries);
  // Eligible entries come from the per-slot RPC that mirrors the offer
  // predicate (service, staff, window, party, authoritative
  // availability) — never a client-side service-only filter, which
  // listed waiters the offer command then rejected.
  const eligibleQuery = useQuery({
    queryKey: ["recovery-eligible-entries", slot.bookingId],
    queryFn: () =>
      withQueryTimeout(
        eligibleFn({ data: { bookingId: slot.bookingId } }),
        "Eligible waiters",
        12_000,
      ),
    enabled: slot.status === "open",
    retry: false,
    staleTime: 30_000,
  });
  const candidates = eligibleQuery.data ?? [];
  const [entryId, setEntryId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () =>
      offerFn({
        data: {
          bookingId: slot.bookingId,
          waitlistEntryId: entryId,
          operationId: crypto.randomUUID(),
        },
      }),
    onSuccess: async (result) => {
      if (result.offered) {
        setMessage(
          `Offer recorded until ${formatUtc(result.offerExpiresAt)}. ${notificationStateLabel(result.notificationStatus, result.channel)}.`,
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["recovery-offer-board"] }),
          queryClient.invalidateQueries({ queryKey: ["recovery-eligible-entries"] }),
          queryClient.invalidateQueries({ queryKey: ["operator-waitlist"] }),
        ]);
      } else {
        setMessage(result.message);
      }
    },
    onError: () => setMessage("The offer could not be recorded. Refresh and try again."),
  });

  return (
    <li className="rounded-xl border border-border/70 bg-background/60 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-semibold text-foreground">
            {slot.serviceName ?? "Service unavailable"}
            {slot.staffName ? ` · ${slot.staffName}` : ""}
          </h3>
          <p className="text-sm text-muted-foreground">{formatUtc(slot.scheduledAt)}</p>
          {slot.status === "offered" ? (
            <p className="text-sm text-muted-foreground">
              Offered to {slot.offeredCustomerName ?? "a waitlist customer"}
              {slot.offerExpiresAt ? ` until ${formatUtc(slot.offerExpiresAt)}` : ""}.{" "}
              {notificationStateLabel(slot.notificationStatus, slot.notificationChannel)}.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Open · {slot.waitingCount} eligible {slot.waitingCount === 1 ? "waiter" : "waiters"}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {slot.status === "offered" ? "Offer recorded" : "Open"}
        </span>
      </div>
      {slot.status === "open" ? (
        eligibleQuery.isPending ? (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            Checking which waiters are eligible for this slot…
          </p>
        ) : eligibleQuery.isError ? (
          <p className="mt-3 text-sm text-muted-foreground" role="alert">
            Eligible waiters could not be loaded. No offer can be recorded until they load.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => void eligibleQuery.refetch()}
            >
              Try again
            </button>
          </p>
        ) : candidates.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No eligible waiter for this slot yet.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`offer-entry-${slot.bookingId}`}>
              Waitlist customer for this slot
            </label>
            <select
              id={`offer-entry-${slot.bookingId}`}
              className="min-h-11 rounded-md border border-border bg-background px-3 text-sm text-foreground"
              value={entryId}
              onChange={(event) => setEntryId(event.target.value)}
            >
              <option value="">Choose waitlist customer</option>
              {candidates.map((entry) => (
                <option key={entry.entryId} value={entry.entryId}>
                  {entry.customerName} · Party of {entry.partySize}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              className="min-h-11"
              disabled={!entryId || mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Recording offer…" : "Send waitlist offer"}
            </Button>
          </div>
        )
      ) : null}
      {message ? (
        <p className="mt-3 text-sm text-muted-foreground" role="status">
          {message}
        </p>
      ) : null}
    </li>
  );
}

function formatUtc(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unavailable";
  return `${date.toISOString().slice(0, 10)} ${date.toISOString().slice(11, 16)} UTC`;
}

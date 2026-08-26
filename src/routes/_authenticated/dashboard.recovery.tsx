/**
 * Quiet Momentum dashboard reminder: Recovery is a calm, owner-governed
 * reconciliation surface. The queue informs a verified human decision; it
 * never pretends to dispatch messages, call customers, or alter bookings.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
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
  const snapshot: RecoveryQueueSnapshot | undefined = fixture
    ? (LOCAL_VISUAL_RECOVERY_QUEUE as RecoveryQueueSnapshot)
    : query.data;

  return (
    <DashboardShell>
      <main className="mx-auto grid w-full max-w-6xl gap-7" aria-labelledby="recovery-workspace-title">
        <section className="workspace-panel grid gap-5 p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="max-w-3xl space-y-2">
              <p className="text-sm font-semibold text-primary">Owner operations</p>
              <h1 id="recovery-workspace-title" className="text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
                Keep booked time from quietly slipping away.
              </h1>
              <p className="text-base leading-7 text-muted-foreground">
                Review the authoritative follow-up queue, identify overdue booking risks, and
                reconcile the next human action. This release does not send, call, reschedule,
                replay, or close work automatically.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Owner-authorized read
            </div>
          </div>
        </section>

        {permissionsLoading && !fixture ? <RecoveryLoading /> : null}

        {!permissionsLoading && !canRequestQueue ? (
          <section className="workspace-panel grid gap-3 p-5 sm:p-7" role="status">
            <h2 className="text-lg font-semibold text-foreground">Recovery access is unavailable.</h2>
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              This queue is limited to a verified workspace owner. Booking visibility alone does
              not grant recovery task access.
            </p>
          </section>
        ) : null}

        {canRequestQueue && query.isError && !fixture ? (
          <section className="workspace-panel grid gap-4 p-5 sm:p-7" role="status">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              <div>
                <h2 className="font-semibold text-foreground">The recovery queue could not be confirmed.</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  No empty queue is shown when the operational source is unavailable. Retry when
                  the workspace data service is ready.
                </p>
              </div>
            </div>
            <Button variant="outline" className="w-fit" onClick={() => void query.refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry queue
            </Button>
          </section>
        ) : null}

        {snapshot ? <RecoveryQueue snapshot={snapshot} /> : null}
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

function RecoveryQueue({ snapshot }: { snapshot: RecoveryQueueSnapshot }) {
  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Recovery queue summary">
        <QueueMetric label="Active work" value={snapshot.openCount} description="Open or in progress" />
        <QueueMetric label="Urgent or high" value={snapshot.urgentCount} description="Needs a timely decision" tone="attention" />
        <QueueMetric label="Overdue" value={snapshot.overdueCount} description="Past its recorded due time" tone="attention" />
      </section>

      <section className="workspace-panel grid gap-5 p-5 sm:p-7" aria-labelledby="recovery-queue-title">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <ListTodo className="h-4 w-4" />
              Recovery queue
            </div>
            <h2 id="recovery-queue-title" className="text-xl font-semibold text-foreground">
              Reconcile the next accountable action.
            </h2>
            <p className="text-sm leading-6 text-muted-foreground">
              The list is ordered by recorded priority and due time. Status transitions remain
              deliberately unavailable while audit and concurrency controls are being proven.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">Last checked {formatUtc(snapshot.fetchedAt)}</p>
        </div>

        {snapshot.tasks.length === 0 ? (
          <div className="rounded-xl bg-muted/60 p-5" role="status">
            <h3 className="font-semibold text-foreground">No active recovery tasks are recorded.</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              This is a live queue result, not a claim that delivery, backup, or reconciliation
              systems are healthy.
            </p>
          </div>
        ) : (
          <ol className="grid gap-3" aria-label="Active recovery tasks">
            {snapshot.tasks.map((task) => (
              <RecoveryTaskCard key={task.id} task={task} />
            ))}
          </ol>
        )}
      </section>

      <section className="workspace-panel grid gap-3 p-5 sm:grid-cols-[auto_1fr] sm:items-start sm:p-7">
        <Clock3 className="h-5 w-5 text-primary" />
        <div>
          <h2 className="font-semibold text-foreground">What this release does not automate</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
            No customer message, phone call, booking reschedule, task closure, queue replay, or
            provider retry can be initiated here. Those side effects require durable outbox,
            lease, audit, and rehearsal evidence before they can become a product control.
          </p>
        </div>
      </section>
    </>
  );
}

function QueueMetric({
  label,
  value,
  description,
  tone = "default",
}: {
  label: string;
  value: number;
  description: string;
  tone?: "default" | "attention";
}) {
  return (
    <article className="workspace-panel grid gap-1 p-5">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className={tone === "attention" ? "text-3xl font-semibold text-amber-700" : "text-3xl font-semibold text-foreground"}>
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{description}</p>
    </article>
  );
}

function RecoveryTaskCard({ task }: { task: RecoveryQueueTask }) {
  return (
    <li className="rounded-xl border border-border/70 bg-background/60 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">{KIND_LABEL[task.kind]}</span>
            <span className={task.priority <= 1 ? "rounded-full bg-amber-100 px-2.5 py-1 text-amber-800" : "rounded-full bg-muted px-2.5 py-1 text-muted-foreground"}>
              {PRIORITY_LABEL[task.priority]}
            </span>
            <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
              {task.status === "in_progress" ? "In progress" : "Open"}
            </span>
          </div>
          <h3 className="text-base font-semibold text-foreground">{task.title}</h3>
          {task.description ? <p className="max-w-3xl text-sm leading-6 text-muted-foreground">{task.description}</p> : null}
        </div>
        <p className="shrink-0 text-xs text-muted-foreground">
          {task.dueAt ? `Due ${formatUtc(task.dueAt)}` : "No recorded due time"}
        </p>
      </div>
    </li>
  );
}

function formatUtc(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unavailable";
  return `${date.toISOString().slice(0, 10)} ${date.toISOString().slice(11, 16)} UTC`;
}

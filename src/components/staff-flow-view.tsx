/**
 * QUE Phase 5.2 — Staff home: Flow View.
 *
 * The staff member's doorway into the shift. One lead ("What do I do
 * next?"), a chronological personal queue, availability status from the
 * governed `staff_availability` table, and exactly one next action — with
 * owner financial, growth, billing, quota, and configuration residue
 * removed from the source, not merely disabled.
 *
 * Real-life surfaces, not happy-path decoration:
 *
 *   1. Unlinked staff are explained, not crashed. A session carrying the
 *      staff persona claim with no `staff_members` row renders one
 *      deliberate surface with exactly one authorized next step — the
 *      server marks the envelope `linked: false` and the component obeys.
 *
 *   2. The lead is the Workline's own palette — aqua for the day in motion,
 *      amber for a waiting queue, blue for a clear day. Coral is reserved
 *      for fault surfaces and never appears on a normal lead.
 *
 *   3. The preparation posture is the lead's subject: "ahead", "preparing"
 *      (inside the 30-minute band), "in-progress" (the appointment is
 *      happening now), "handoff-due" (it just ended — paperwork follows).
 *      All time-math; no customer content participates.
 *
 *   4. Loading, error, partial, empty, and calm are deliberate surfaces —
 *      the same discipline as the owner Decision Deck. Partial data
 *      renders a governed banner; the Workline renders as operational
 *      context above the flow, never as a fourth widget.
 *
 *   5. Owner residue is structurally absent: no imports of owner endpoints,
 *      no references to revenue/growth/billing/quota/configuration in the
 *      source — the static audit enforces it.
 *
 * @module src/components/staff-flow-view
 */

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Clock,
  ExternalLink,
  Inbox,
  ListChecks,
  User,
  UserPlus,
} from "@/components/icons";
import { LiveWorkline } from "@/components/live-workline";
import { getStaffFlowView, FLOW_VIEW_ENDPOINT } from "@/lib/flow-view.functions";
import { useWorkspaceHealth } from "@/components/workspace-health";
import {
  FLOW_LEAD_COPY,
  FLOW_QUEUE_STATUS_LABELS,
  FLOW_TONES,
  FLOW_VIEW_QUERY_KEY,
  FLOW_VIEW_REFRESH_MIN_INTERVAL_MS,
  isValidFlowViewActionPath,
  validateFlowViewRefreshConfig,
  type FlowPrepKind,
  type FlowQueueRow,
} from "@/lib/flow-view";

const PREP_LABEL: Record<FlowPrepKind, string> = {
  ahead: "Ahead of schedule",
  preparing: "Preparing now",
  "in-progress": "In progress",
  "handoff-due": "Handoff due",
} as const;

function toneClass(tone: string): string {
  return `workspace-workline__segment--${tone}`;
}

/** Guard: if the refresh policy ever drifts outside the governed band, the
 *  whole module refuses to load instead of silently thrashing the buckets. */
if (!validateFlowViewRefreshConfig({})) {
  throw new Error(
    `Flow view refresh policy violates the governed band (min ${FLOW_VIEW_REFRESH_MIN_INTERVAL_MS} ms)`,
  );
}

/**
 * The Flow View lead: one answer, one tone, one next action.
 */
function FlowLead({ lead, handoffDue }: { lead: string; handoffDue: boolean }) {
  const entry = FLOW_LEAD_COPY[lead as keyof typeof FLOW_LEAD_COPY] ?? FLOW_LEAD_COPY.calm;
  const tone = handoffDue ? "amber" : entry.tone;
  // Fault surfaces earn coral; normal leads never do.
  if (!(FLOW_TONES as readonly string[]).includes(tone)) {
    return null;
  }
  const pathValid = isValidFlowViewActionPath(entry.nextActionPath);
  return (
    <div className={`workspace-decision workspace-decision__lead ${toneClass(tone)}`} role="status">
      <div className="workspace-decision__icon" aria-hidden="true">
        {lead === "next-appointment" ? (
          <CalendarDays size={20} strokeWidth={1.8} />
        ) : lead === "queue-wait" ? (
          <Inbox size={20} strokeWidth={1.8} />
        ) : (
          <Clock size={20} strokeWidth={1.8} />
        )}
      </div>
      <div className="workspace-decision__body">
        <p className="workspace-decision__title">{entry.title}</p>
        <p className="workspace-decision__why">{entry.why}</p>
        {handoffDue && (
          <p className="workspace-decision__handoff">
            An appointment just ended — the handoff window is open.
          </p>
        )}
        {pathValid && (
          <Link
            to={entry.nextActionPath}
            className="workspace-button workspace-button--soft workspace-decision__action"
          >
            {entry.nextActionLabel}
            <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * The next appointment, with preparation posture. The subject of the lead
 * — time-math posture, identity-free detail.
 */
function NextAppointmentCard({
  nextAppointment,
}: {
  nextAppointment: {
    id: string;
    scheduledAt: string;
    statusLabel: string;
    prepKind: FlowPrepKind;
    serviceName: string | null;
    durationMinutes: number | null;
  } | null;
}) {
  if (!nextAppointment) return null;
  const { prepKind, serviceName, scheduledAt, statusLabel } = nextAppointment;
  return (
    <div
      className="workspace-decision workspace-flow-appointment"
      role="region"
      aria-label="Next appointment"
    >
      <div className={`workspace-decision__icon ${toneClass("aqua")}`} aria-hidden="true">
        <UserPlus size={20} strokeWidth={1.8} />
      </div>
      <div className="workspace-flow-appointment__body">
        <p className="workspace-flow-appointment__label">
          <span className="workspace-decision__title">{statusLabel}</span>
          <time className="workspace-flow-appointment__time" dateTime={scheduledAt}>
            {scheduledAt ? formatAppointmentTime(scheduledAt) : ""}
          </time>
        </p>
        <p className="workspace-flow-appointment__service">
          {serviceName ?? "Service booking"}
          {nextAppointment.durationMinutes ? (
            <span className="workspace-flow-appointment__duration">
              {" "}
              · {nextAppointment.durationMinutes} min
            </span>
          ) : null}
        </p>
        <p className={`workspace-flow-appointment__prep ${toneClass(prepTone(prepKind))}`}>
          {PREP_LABEL[prepKind]}
        </p>
      </div>
      <Link
        to="/dashboard/calendar"
        search={{ connected: undefined, tab: "calendar" }}
        preload="intent"
        className="workspace-flow-appointment__action"
        aria-label="Open the calendar for this appointment"
      >
        <CalendarDays size={18} strokeWidth={2} aria-hidden="true" />
        Open
      </Link>
    </div>
  );
}

function prepTone(kind: FlowPrepKind): string {
  switch (kind) {
    case "in-progress":
      return "aqua";
    case "preparing":
      return "amber";
    case "handoff-due":
      return "amber";
    case "ahead":
      return "blue";
  }
}

function formatAppointmentTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * The personal queue — chronological, bounded, identity-free.
 */
function FlowQueue({ queue, queueRowCount }: { queue: FlowQueueRow[]; queueRowCount: number }) {
  return (
    <div className="workspace-flow-queue" role="list" aria-label="Your personal queue">
      <p className="workspace-flow-queue__heading">
        <ListChecks size={16} strokeWidth={2} aria-hidden="true" />
        Your queue
        {queueRowCount > queue.length ? (
          <span className="workspace-flow-queue__cap">
            {" "}
            · showing {queue.length} of {queueRowCount}
          </span>
        ) : null}
      </p>
      {queue.length === 0 ? (
        <p className="workspace-flow-queue__empty">Nothing is waiting for you right now.</p>
      ) : (
        <ul>
          {queue.map((row) => (
            <li
              key={row.id}
              className="workspace-run-sheet-row workspace-flow-queue-row"
              role="listitem"
            >
              <time className="workspace-run-sheet-row__time" dateTime={row.scheduledAt}>
                {formatAppointmentTime(row.scheduledAt)}
              </time>
              <span className="workspace-flow-queue-row__label">
                {row.customerLabel}
                {row.serviceName ? (
                  <span className="workspace-flow-queue-row__service"> · {row.serviceName}</span>
                ) : null}
              </span>
              <span
                className={`workspace-status workspace-status--${row.status === "confirmed" ? "info" : "warning"}`}
              >
                {FLOW_QUEUE_STATUS_LABELS[row.status]}
              </span>
              <span className="workspace-run-sheet-row__action">
                {row.status === "pending" ? "Review" : "Prepare"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Availability status — strictly from governed rows. `not-scheduled` is an
 * honest kind, not a placeholder: the schedule genuinely has no coverage
 * for today, and the staff member should not pretend otherwise.
 */
function AvailabilityChip({ kind }: { kind: string }) {
  const tone = kind === "on-duty" ? "aqua" : kind === "off-duty" ? "amber" : "blue";
  const label = kind === "on-duty" ? "On duty" : kind === "off-duty" ? "Off duty" : "Not scheduled";
  return (
    <span
      className={`workspace-flow-availability workspace-workline__segment--${tone}`}
      aria-label={`Availability: ${label}`}
    >
      <Clock size={14} strokeWidth={2} aria-hidden="true" />
      {label}
    </span>
  );
}

function FlowSkeleton() {
  return (
    <section className="flow-view-root flow-view-root--loading" aria-busy="true" aria-live="polite">
      <div className="workspace-skeleton h-3 w-28" />
      <div className="workspace-skeleton h-10 w-[min(24rem,80vw)]" />
      <div className="workspace-skeleton h-4 w-[min(20rem,70vw)]" />
      <div className="flow-view-root__workline-context">
        <div className="workspace-skeleton h-8 w-full" />
      </div>
      <div className="workspace-skeleton h-16 w-full" />
      <div className="workspace-skeleton h-32 w-full" />
    </section>
  );
}

function FlowErrorSurface({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="flow-view-root flow-view-root--error" aria-live="assertive">
      <div className="workspace-deck--error">
        <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
        <div>
          <p className="workspace-decision__title">The shift overview could not load</p>
          <p className="workspace-decision__why">
            The workspace data could not be reached. This is a temporary condition — no data is
            shown rather than wrong data.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="workspace-button workspace-button--soft"
          >
            Try again
          </button>
        </div>
      </div>
    </section>
  );
}

function UnlinkedStaffSurface() {
  return (
    <section className="flow-view-root flow-view-root--unlinked" aria-live="polite">
      <div className="workspace-flow-unlinked">
        <User size={20} strokeWidth={1.8} aria-hidden="true" />
        <div>
          <p className="workspace-decision__title">Your account is not linked to a staff member</p>
          <p className="workspace-decision__why">
            This account carries a staff workspace role, but no staff member record exists for it
            yet. Until the company owner links this account to a staff member, the shift view cannot
            show your appointments or queue.
          </p>
          <Link to="/support" preload="intent" className="workspace-button workspace-button--soft">
            <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
            Ask the workspace owner to link this account
          </Link>
        </div>
      </div>
    </section>
  );
}

function PartialBanner() {
  return (
    <p className="workspace-flow-partial" role="status">
      Some of today's data is temporarily unavailable — the view below reflects what could be
      verified.
    </p>
  );
}

/**
 * Staff Flow View. Leads the staff home: next appointment with preparation
 * posture, personal queue, availability status, one next action. The
 * Workline renders as operational context — the strip above the flow, not
 * a fourth widget.
 */
export function StaffFlowView() {
  const getFlow = useServerFn(getStaffFlowView);
  const { observeFailure } = useWorkspaceHealth();

  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [FLOW_VIEW_QUERY_KEY],
    queryFn: () => getFlow(),
    staleTime: FLOW_VIEW_REFRESH_MIN_INTERVAL_MS,
    refetchInterval: FLOW_VIEW_REFRESH_MIN_INTERVAL_MS * 2,
    retry: 1,
  });

  useEffect(() => {
    if (error) observeFailure(FLOW_VIEW_ENDPOINT, error);
  }, [error, observeFailure]);

  if (isLoading) return <FlowSkeleton />;
  if (error) return <FlowErrorSurface onRetry={() => void refetch()} />;
  if (!data) return <FlowErrorSurface onRetry={() => void refetch()} />;
  if (!data.linked) return <UnlinkedStaffSurface />;

  const entry = FLOW_LEAD_COPY[data.lead as keyof typeof FLOW_LEAD_COPY] ?? FLOW_LEAD_COPY.calm;
  const pathValid = isValidFlowViewActionPath(entry.nextActionPath);

  return (
    <section className="flow-view-root" aria-busy={false}>
      <header className="workspace-deck__heading">
        <p className="workspace-eyebrow">
          {data.staffLabel ?? "Your shift"}
          {data.companyLabel ? ` · ${data.companyLabel}` : ""}
        </p>
        <h1 className="workspace-display">Today</h1>
        <div className="flow-view-root__context-chips">
          <AvailabilityChip kind={data.availabilityKind} />
          {data.handoffDue && (
            <span
              className="workspace-flow-availability workspace-workline__segment--amber"
              aria-label="Handoff window open"
            >
              Handoff due
            </span>
          )}
        </div>
      </header>

      <div className="flow-view-root__workline-context">
        <LiveWorkline />
      </div>

      {data.partial && <PartialBanner />}

      <div className="flow-view-root__lead" role="status" aria-live="polite">
        <FlowLead lead={data.lead} handoffDue={data.handoffDue} />
        <NextAppointmentCard nextAppointment={data.nextAppointment} />
      </div>

      <FlowQueue queue={data.queue} queueRowCount={data.queueRowCount} />

      {pathValid && (
        <footer className="flow-view-root__footer">
          <Link to={entry.nextActionPath} className="workspace-button workspace-button--primary">
            {entry.nextActionLabel}
            <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
          </Link>
        </footer>
      )}
    </section>
  );
}

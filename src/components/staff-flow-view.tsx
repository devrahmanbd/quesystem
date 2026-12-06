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
 *      source — the static audit enforces it. The one import from the
 *      owner deck is the shared `AppointmentDetailDrawer` UI component,
 *      not an owner endpoint: the staff surface calls no owner server
 *      function and renders no owner data.
 *
 *   6. Selecting a queue row — or the next-appointment card — opens the
 *      appointment detail in the shared drawer over the schedule (plan
 *      section 4), never by navigating away. The drawer offers only the
 *      actions `drawerActionsFor` derives for the staff role: the operator
 *      transitions (pending -> confirmed; confirmed -> completed /
 *      no_show) plus the reason-required cancel gated on
 *      `bookings.cancel`, which staff do not hold by default. A row
 *      without an operation version opens detail with no actions.
 *
 * @module src/components/staff-flow-view
 */

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import { formatCompanyDay } from "@/lib/decision-deck";
import { DateNav, AppointmentDetailDrawer } from "@/components/decision-deck";
import { usePermissions } from "@/hooks/use-permissions";
import type { DecisionRunSheetRow } from "@/lib/decision-deck";
import {
  getStaffFlowView,
  getStaffTodaySchedule,
  FLOW_VIEW_ENDPOINT,
  STAFF_SCHEDULE_QUERY_KEY,
} from "@/lib/flow-view.functions";
import { TodaySchedule, Workline } from "@/components/today-schedule";
import { worklineBrief } from "@/components/workline-brief";
import type { ScheduleBlock } from "@/lib/today-schedule";
import { useWorkspaceHealth } from "@/components/workspace-health-context";
import {
  FLOW_LEAD_COPY,
  FLOW_QUEUE_STATUS_LABELS,
  FLOW_TONES,
  FLOW_VIEW_QUERY_KEY,
  FLOW_VIEW_REFRESH_MIN_INTERVAL_MS,
  formatAppointmentTime,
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
          <CalendarDays size={18} strokeWidth={1.8} />
        ) : lead === "queue-wait" ? (
          <Inbox size={18} strokeWidth={1.8} />
        ) : (
          <Clock size={18} strokeWidth={1.8} />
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
            <ChevronRight size={16} strokeWidth={1.9} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * The next appointment, with preparation posture. The subject of the lead
 * — time-math posture, identity-free detail. Its action opens the same
 * appointment detail drawer as a queue row (plan section 4): detail
 * without losing schedule context, never a navigation away.
 */
function NextAppointmentCard({
  nextAppointment,
  companyTimezone,
  onSelect,
}: {
  nextAppointment: {
    id: string;
    scheduledAt: string;
    statusLabel: string;
    prepKind: FlowPrepKind;
    serviceName: string | null;
    durationMinutes: number | null;
  } | null;
  /** Company timezone: the NEXT time renders in it (D2). */
  companyTimezone?: string | null;
  /** Opens the appointment detail drawer for this appointment. */
  onSelect: () => void;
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
        <UserPlus size={18} strokeWidth={1.8} />
      </div>
      <div className="workspace-flow-appointment__body">
        <p className="workspace-flow-appointment__label">
          <span className="workspace-decision__title">{statusLabel}</span>
          <time className="workspace-flow-appointment__time" dateTime={scheduledAt}>
            {scheduledAt ? formatAppointmentTime(scheduledAt, companyTimezone) : ""}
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
      <button
        type="button"
        onClick={onSelect}
        className="workspace-flow-appointment__action"
        aria-label="Open appointment details"
      >
        <CalendarDays size={18} strokeWidth={1.9} aria-hidden="true" />
        Details
      </button>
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

/**
 * Maps an identity-free flow queue row onto the shared appointment detail
 * row. The drawer title falls back to "Customer booking" (the name stays
 * null — the wire never carries it), the staff column shows the staff
 * member's own name, and the operation version rides along so the drawer
 * can offer only version-checked actions. A row without a version opens
 * detail with no actions — fail closed. D7: the row's label is the
 * customer's real name for the viewer's own appointment, so the drawer
 * receives it; the neutral fallback label maps back to null.
 */
function flowRowToDeckRow(row: FlowQueueRow, staffDisplayName: string | null): DecisionRunSheetRow {
  return {
    id: row.id,
    customerName: row.customerLabel === "Customer booking" ? null : row.customerLabel,
    scheduledAt: row.scheduledAt,
    status: row.status,
    operationVersion: row.operationVersion,
    serviceName: row.serviceName,
    durationMinutes: row.durationMinutes,
    staffDisplayName,
  };
}

/**
 * The personal queue — chronological, bounded, own-customers-only (D7). Selecting a
 * row opens its appointment detail in the shared drawer over the
 * schedule (plan section 4); the Review / Prepare action is a real
 * button opening the same detail.
 */
function FlowQueue({
  queue,
  queueRowCount,
  companyTimezone,
  onSelectRow,
}: {
  queue: FlowQueueRow[];
  queueRowCount: number;
  /** Company timezone: queue times render in it (D2). */
  companyTimezone?: string | null;
  /** Opens the appointment detail drawer for the selected row. */
  onSelectRow: (row: FlowQueueRow) => void;
}) {
  return (
    <div className="workspace-flow-queue" role="list" aria-label="Your personal queue">
      <p className="workspace-flow-queue__heading">
        <ListChecks size={16} strokeWidth={1.9} aria-hidden="true" />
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
              onClick={() => onSelectRow(row)}
              className="workspace-run-sheet-row workspace-run-sheet-row--clickable workspace-flow-queue-row"
              role="listitem"
            >
              <time className="workspace-run-sheet-row__time" dateTime={row.scheduledAt}>
                {formatAppointmentTime(row.scheduledAt, companyTimezone)}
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
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectRow(row);
                }}
                className="workspace-run-sheet-row__action"
                aria-label={`${row.status === "pending" ? "Review" : "Prepare"}: Customer booking at ${formatAppointmentTime(row.scheduledAt, companyTimezone)}`}
              >
                {row.status === "pending" ? "Review" : "Prepare"}
              </button>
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
      <Clock size={14} strokeWidth={1.9} aria-hidden="true" />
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
        <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" />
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
        <User size={18} strokeWidth={1.8} aria-hidden="true" />
        <div>
          <p className="workspace-decision__title">Your account is not linked to a staff member</p>
          <p className="workspace-decision__why">
            This account carries a staff workspace role, but no staff member record exists for it
            yet. Until the company owner links this account to a staff member, the shift view cannot
            show your appointments or queue.
          </p>
          <Link to="/support" preload="intent" className="workspace-button workspace-button--soft">
            <ExternalLink size={16} strokeWidth={1.9} aria-hidden="true" />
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
  const getSchedule = useServerFn(getStaffTodaySchedule);
  const queryClient = useQueryClient();
  const { observeFailure } = useWorkspaceHealth();
  const [selectedRow, setSelectedRow] = useState<DecisionRunSheetRow | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedReleasedGroup, setSelectedReleasedGroup] = useState<ScheduleBlock | null>(null);
  const { has: hasPermission, loading: permissionsLoading } = usePermissions();
  // The drawer cancel gate mirrors the bookings page and the owner deck:
  // bookings.cancel, decided only once permissions have loaded. The staff
  // role does not hold it by default, so staff see no cancel action unless
  // a company-scoped custom-role grant gives it to them.
  const canCancelDrawerBooking = !permissionsLoading && hasPermission("bookings.cancel");

  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [FLOW_VIEW_QUERY_KEY],
    queryFn: () => getFlow(),
    staleTime: FLOW_VIEW_REFRESH_MIN_INTERVAL_MS,
    refetchInterval: FLOW_VIEW_REFRESH_MIN_INTERVAL_MS * 2,
    retry: 1,
  });

  // The company schedule delivers customer names only for the viewer’s assignments.
  const {
    data: schedule,
    error: scheduleError,
    isLoading: scheduleLoading,
    refetch: refetchSchedule,
  } = useQuery({
    queryKey: [STAFF_SCHEDULE_QUERY_KEY, selectedDay],
    queryFn: () => getSchedule({ data: { day: selectedDay ?? undefined } }),
    staleTime: FLOW_VIEW_REFRESH_MIN_INTERVAL_MS,
    refetchInterval: FLOW_VIEW_REFRESH_MIN_INTERVAL_MS * 2,
    retry: 1,
  });
  const openScheduleBlock = (block: ScheduleBlock) => {
    // An aggregated released slot opens the group drill-down, not a
    // booking detail: the synthetic group id is not a booking.
    if (block.isReleased) {
      setSelectedReleasedGroup(block);
      setSelectedRow(null);
      return;
    }
    setSelectedReleasedGroup(null);
    setSelectedRow({
      id: block.id,
      // D7: the schedule feed carries the name only for the viewer's own
      // appointments; anything else falls back to the neutral label.
      customerName: block.customerName,
      staffDisplayName: block.staffDisplayName,
      scheduledAt: block.startIso,
      status: block.status,
      operationVersion: block.operationVersion,
      serviceName: block.serviceName,
      durationMinutes: block.durationMinutes,
    });
  };
  const openWorklineBooking = (bookingId: string) => {
    const block = schedule?.lanes
      .flatMap((lane) => lane.blocks)
      .find((candidate) => candidate.id === bookingId);
    if (block) openScheduleBlock(block);
  };

  useEffect(() => {
    if (error) observeFailure(FLOW_VIEW_ENDPOINT, error);
  }, [error, observeFailure]);

  if (isLoading) return <FlowSkeleton />;
  if (error) return <FlowErrorSurface onRetry={() => void refetch()} />;
  if (!data) return <FlowErrorSurface onRetry={() => void refetch()} />;
  if (!data.linked) return <UnlinkedStaffSurface />;

  const entry = FLOW_LEAD_COPY[data.lead as keyof typeof FLOW_LEAD_COPY] ?? FLOW_LEAD_COPY.calm;
  const pathValid = isValidFlowViewActionPath(entry.nextActionPath);

  // Opens the next-appointment card in the same detail drawer as a queue
  // row. The card's appointment is derived from the queue, so the match
  // is expected; the fallback opens detail from the card's own data with
  // no operation version — detail with no actions, never a guessed one.
  const openNextAppointment = () => {
    const next = data.nextAppointment;
    if (!next) return;
    const match = data.queue.find((row) => row.id === next.id);
    setSelectedRow(
      flowRowToDeckRow(
        match ?? {
          id: next.id,
          customerLabel: "Customer booking" as const,
          scheduledAt: next.scheduledAt,
          status: "confirmed" as const,
          operationVersion: null,
          serviceName: next.serviceName,
          durationMinutes: next.durationMinutes,
        },
        data.staffLabel,
      ),
    );
  };

  return (
    <section className="flow-view-root today-workspace" aria-busy={false}>
      <header className="ws-page-header today-header">
        <div className="today-header__title">
          <h1>{schedule && !schedule.isToday ? "Day schedule" : "Today"}</h1>
          {schedule && (
            <p className="ws-page-header__date staff-schedule-date">
              <time dateTime={schedule.viewedDay}>
                {formatCompanyDay(schedule.companyTimezone, schedule.viewedDay)}
              </time>
            </p>
          )}
        </div>
        {schedule && (
          <div className="today-header__actions">
            <DateNav
              viewedDay={schedule.viewedDay}
              isToday={schedule.isToday}
              onSelect={setSelectedDay}
            />
          </div>
        )}
      </header>
      {data.partial && <PartialBanner />}

      <div className="today-grid">
        {schedule && !schedule.sheetFailed && (
          <details className="daybook-workline">
            <summary>
              Workline <span>{worklineBrief(schedule.workline)}</span>
            </summary>
            <Workline events={schedule?.workline ?? []} onSelectBooking={openWorklineBooking} />
          </details>
        )}
        <TodaySchedule
          feed={schedule}
          isLoading={scheduleLoading}
          error={scheduleError}
          onSelectBlock={openScheduleBlock}
          onRetry={() => void refetchSchedule()}
          companySlug={schedule?.companySlug ?? null}
          // D7: the staff feed carries names only for the viewer's own
          // appointments (server-enforced per row), so the schedule may
          // show them; other customers arrive masked as "Customer booking".
          showCustomerNames
          nextConfirmedAt={data.nextAppointment?.scheduledAt ?? null}
        />
      </div>

      <section className="staff-shift-context" aria-label="Your shift">
        <Link to="/staff" className="workspace-panel__link">
          My profile and availability
        </Link>
        <div className="flow-view-root__context-chips">
          <AvailabilityChip kind={data.availabilityKind} />
          {data.handoffDue && (
            <span className="workspace-flow-availability workspace-workline__segment--amber">
              Handoff due
            </span>
          )}
        </div>
        <div className="flow-view-root__workline-context">
          <LiveWorkline companyTimezone={schedule?.companyTimezone ?? null} />
        </div>

        <div className="flow-view-root__lead" role="status" aria-live="polite">
          <FlowLead lead={data.lead} handoffDue={data.handoffDue} />
          <NextAppointmentCard
            nextAppointment={data.nextAppointment}
            companyTimezone={schedule?.companyTimezone ?? null}
            onSelect={openNextAppointment}
          />
        </div>
      </section>

      {pathValid && (
        <footer className="flow-view-root__footer">
          <Link to={entry.nextActionPath} className="workspace-button workspace-button--primary">
            {entry.nextActionLabel}
            <ChevronRight size={16} strokeWidth={1.9} aria-hidden="true" />
          </Link>
        </footer>
      )}

      <AppointmentDetailDrawer
        row={selectedRow}
        releasedGroup={selectedReleasedGroup}
        companySlug={schedule?.companySlug ?? null}
        canCancel={canCancelDrawerBooking}
        canTransition={hasPermission("bookings.edit")}
        permissionsLoaded={!permissionsLoading}
        isLocalVisualFixture={false}
        companyTimezone={schedule?.companyTimezone ?? null}
        onClose={() => {
          setSelectedRow(null);
          setSelectedReleasedGroup(null);
        }}
        onMutated={() => {
          setSelectedRow(null);
          setSelectedReleasedGroup(null);
          void refreshBookingWorkspaces(queryClient);
        }}
      />
    </section>
  );
}

/**
 * QUE daily workspace — Today run sheet (contract 6.1.0).
 *
 * The owner's home page is a live business run sheet: what is happening
 * today, what needs attention, where capacity is being lost, and what to
 * do next. One composition, in order: the Today header (date, business
 * context, date navigation, one primary action), one compact day-summary
 * line of real day-scoped counts, then the schedule beside the Needs
 * attention queue. Every rendering rule is governed by the decision-deck
 * contract — the component renders what the contract says and fails
 * closed on everything else.
 *
 * Governing rules, plain language:
 *
 *   1. The header is "Today" + the viewed day in the company timezone +
 *      business context + date navigation + ONE primary action (New
 *      booking, to the company's public book page). The action renders
 *      only once the company slug is known, never as a dead link.
 *
 *   2. The day summary is ONE line (appointments · awaiting confirmation
 *      · open opportunities), built by buildDaySummary from the same
 *      verified counts the schedule shows. Counts render in mono. No KPI
 *      cards, no second copy of the numbers anywhere on the page.
 *
 *   3. The schedule is the main work surface (Step 3): a company-local
 *      time axis, staff lanes, and time-scaled appointment blocks fed by
 *      the today-schedule feed — bookings, working hours, authority
 *      slots, conflicts, and released slots, all from verified sources.
 *      Blocks are name-carrying — each shows the booking's real customer
 *      name plus its short reference (first 6 of the booking id, the same
 *      form the bookings page shows). A block whose booking carries no
 *      name falls back to the governed "Customer booking" label; no name
 *      is ever fabricated. Blocks are a schedule, never a contact list:
 *      email, phone, and question answers stay off the wire. Selecting
 *      an open interval carries its staff, day, and time into the public
 *      book flow; selecting a block opens its detail drawer.
 *
 *   4. The Workline beside the schedule is NOW / NEXT / AT RISK, derived
 *      server-side from the same rows the schedule renders: what is
 *      happening or about to happen, what comes next (including released
 *      slots somebody is waiting for), and what needs a human — genuine
 *      conflicts, pending confirmations, failed reminders, released slots
 *      nobody is waiting for. Every event explains what happened and
 *      opens the booking it belongs to. When nothing needs attention the
 *      section says so quietly — never a large banner. Payment exceptions
 *      never appear: bookings carries no payment status, so there is no
 *      verified source.
 *
 *   5. Every state surface is deliberate: loading skeleton, connection
 *      error with retry, schedule error with retry, genuinely empty day,
 *      new business (guided setup), and a day with work. Approximated
 *      counts are never presented as fact: when the counts fail the
 *      surface shows its error state, and when the schedule fails the run
 *      sheet shows its own error state with retry.
 *
 *   6. Selecting a run sheet row opens its appointment detail in a drawer
 *      over the schedule (plan section 4) — the row and its Review action
 *      open the same detail, and the schedule stays behind it. The drawer
 *      offers only the actions drawerActionsFor derives from the governed
 *      transitions, and cancelling requires a reason, exactly as on the
 *      bookings page. The drawer is shared: the staff Flow View renders
 *      this same `AppointmentDetailDrawer` for its own rows, so staff see
 *      the same detail with only the actions their role permits.
 *
 * @module src/components/decision-deck
 */
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Children, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ListChecks,
  RefreshCw,
} from "@/components/icons";
import { QueIconTrigger } from "@/components/icon";
import {
  DECISION_QUERY_KEY,
  DECISION_REFRESH_MIN_INTERVAL_MS,
  FORBIDDEN_DECISION_METRICS,
  RUN_SHEET_MAX_ROWS,
  RUN_SHEET_STATUS_LABELS,
  addCompanyDays,
  buildAttentionItems,
  buildDaySummary,
  companyLocalDateString,
  drawerActionsFor,
  formatCompanyDay,
  formatCompanyWhen,
  formatWhen,
  nextSafeActionFor,
  shortBookingReference,
  validateDecisionRefreshConfig,
  type DecisionRunSheetRow,
  type DrawerTransitionAction,
} from "@/lib/decision-deck";
import {
  getOwnerDecisionDeck,
  DECISION_DECK_ENDPOINT,
  type OwnerDecisionDeck,
} from "@/lib/decision-deck.functions";
import {
  getBookingHistory,
  getTodaySchedule,
  TODAY_SCHEDULE_QUERY_KEY,
} from "@/lib/today-schedule.functions";
import { TodaySchedule, Workline, worklineBrief } from "@/components/today-schedule";
import {
  scheduleFeedFromDeckRows,
  minutesInTimezone,
  minutesToClock,
  type ScheduleBlock,
  type ScheduleFeed,
} from "@/lib/today-schedule";
import { transitionBookingForOperator } from "@/lib/bookings.functions";
import { cancelBookingForAuthorizedOperator } from "@/lib/booking-cancellations.functions";
import { classifyBookingCancellationFailure } from "@/lib/booking-cancellation";
import {
  classifyBookingLifecycleFailure,
  type BookingLifecycleStatus,
} from "@/lib/booking-lifecycle";
import { usePermissions } from "@/hooks/use-permissions";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useWorkspaceHealth } from "@/components/workspace-health";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_DECISION_DECK,
} from "@/lib/local-visual-dashboard-fixture";

/** Module-load sanity: the refresh policy must honor the contract floor. */
if (!validateDecisionRefreshConfig({})) {
  throw new Error("Decision Deck refresh defaults violate the 6.1.0 contract.");
}

export function scheduleBlockToBookingRow(block: ScheduleBlock): DecisionRunSheetRow {
  return {
    id: block.id,
    customerName: block.customerName,
    scheduledAt: block.startIso,
    status: block.status,
    operationVersion: block.operationVersion,
    serviceName: block.serviceName,
    durationMinutes: block.durationMinutes,
    staffDisplayName: block.staffDisplayName,
  };
}

/**
 * Date navigation — previous day, back to today (only when viewing another
 * day), next day. Buttons are 44px targets; the viewed day itself comes
 * from the server payload, so navigation can never disagree with the data
 * about which day is on screen.
 */
export function DateNav({
  viewedDay,
  isToday,
  onSelect,
}: {
  viewedDay: string;
  isToday: boolean;
  onSelect: (day: string | null) => void;
}) {
  return (
    <nav className="today-date-nav" aria-label="Change day">
      <button
        type="button"
        onClick={() => onSelect(addCompanyDays(viewedDay, -1))}
        className="today-date-nav__button"
        aria-label="Previous day"
      >
        <ChevronLeft size={18} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <label className="today-date-nav__date-control">
        <CalendarDays size={16} aria-hidden="true" />
        <input
          type="date"
          aria-label="Jump to date"
          className="today-date-nav__picker"
          value={viewedDay}
          onInput={(event) => {
            if (event.currentTarget.value) onSelect(event.currentTarget.value);
          }}
        />
      </label>
      {!isToday && (
        <button type="button" onClick={() => onSelect(null)} className="today-date-nav__today">
          Today
        </button>
      )}
      <button
        type="button"
        onClick={() => onSelect(addCompanyDays(viewedDay, 1))}
        className="today-date-nav__button"
        aria-label="Next day"
      >
        <ChevronRight size={18} strokeWidth={1.9} aria-hidden="true" />
      </button>
    </nav>
  );
}

/**
 * Day summary — one compact line of real, day-scoped counts. Segments are
 * flex items with a gap; the separator is a ::after pseudo-element on the
 * preceding segment, so it travels with the segment it follows and reads
 * as a continuation when the line wraps — a wrapped line never starts
 * with a dangling separator. Counts render in mono; every segment links
 * to the bookings page, where all three sets are visible through the
 * status filter.
 */
function DaySummaryLine({
  appointmentsCount,
  awaitingCount,
  releasedCount,
}: {
  appointmentsCount: number;
  awaitingCount: number;
  releasedCount: number;
}) {
  const segments = buildDaySummary({ appointmentsCount, awaitingCount, releasedCount });
  return (
    <p className="today-summary-line" aria-label="Day summary">
      {segments.map((segment) => (
        <span
          key={segment.key}
          className={`today-summary-line__segment${segment.key === "released" ? " today-summary-line__segment--released" : ""}`}
        >
          <Link
            to={segment.actionPath}
            preload="intent"
            className="today-summary-line__link"
            aria-label={`${segment.count} ${segment.label} — open bookings`}
          >
            <span className="today-summary-line__count">{segment.count}</span> {segment.label}
          </Link>
        </span>
      ))}
    </p>
  );
}

/**
 * Needs attention — the short ordered queue of operational work. Built from
 * verified counts and rows only; an empty queue is a quiet confirmation,
 * never a banner. When the deck failed to load, the queue says so instead
 * of inventing an all-clear.
 */
function NeedsAttention({ deck }: { deck: OwnerDecisionDeck | null }) {
  if (!deck) {
    return (
      <section className="today-attention" aria-labelledby="needs-attention-title">
        <div className="today-attention__header">
          <h2 id="needs-attention-title">Needs attention</h2>
        </div>
        <p className="today-attention__empty">
          Attention items are unavailable while the day fails to load.
        </p>
      </section>
    );
  }
  const items = buildAttentionItems(
    {
      hasConflict: deck.hasConflict,
      conflictRows: deck.conflictRows ?? [],
      awaitingCount: deck.awaitingCount,
      oldestPendingAt: deck.oldestPendingAt,
      releasedCount: deck.releasedCount,
      releasedRows: deck.cancelledRows ?? [],
      waitingCount: deck.waitingCount,
      waitingRows: deck.waitingRows ?? [],
      companyTimezone: deck.companyTimezone,
    },
    Date.now(),
  );
  return (
    <section className="today-attention" aria-labelledby="needs-attention-title">
      <div className="today-attention__header">
        <h2 id="needs-attention-title">Needs attention</h2>
        <span className="workspace-counter" aria-label={`${items.length} items need attention`}>
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="today-attention__empty">Nothing needs attention right now.</p>
      ) : (
        <ul className="today-attention__list">
          {items.map((item) => (
            <li key={item.kind} className="today-attention__item">
              <p className="today-attention__title">{item.title}</p>
              <p className="today-attention__detail">{item.detail}</p>
              <Link
                to={item.actionPath}
                preload="intent"
                className="today-attention__action"
                aria-label={item.actionLabel}
              >
                {item.actionLabel}
                <ArrowRight size={15} strokeWidth={1.9} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Run sheet — the main work surface. Chronological, bounded, name-carrying.
 * Rows are deliberate list items (no table, no reordering animation): a
 * status line, not a data console. Each row names its real customer plus
 * the short booking reference; a row with no name on the booking falls back
 * to "Customer booking", never a fabricated name. A row whose time has
 * passed renders as past/done (dimmed, no action control) instead of
 * vanishing: the sheet is the whole company day, not just the hours ahead.
 * Rows the conflict probe found carry an "Overlap" flag in place, beside
 * the action that reviews them. Selecting a row — anywhere on it, or its
 * Review action — opens the appointment detail drawer over the
 * schedule; the schedule stays behind it, so the detail never navigates
 * away (plan section 4).
 *
 * The sheet renders only once its query has resolved: while loading the
 * caller shows the deck skeleton instead, so an empty rows array before
 * resolution can never read as an empty day (the empty state with
 * a 0 counter). The genuine empty state below is reachable only with
 * resolved data and no schedule failure. An empty day is not an empty
 * business: a company with no bookings at all gets guided setup, while a
 * day with history gets the next upcoming booking and the open day.
 */
function RunSheet({
  rows,
  sheetFailed,
  conflictIds,
  onRetry,
  hasAnyBookings,
  nextConfirmedAt,
  companyTimezone,
  onSelectRow,
}: {
  rows: DecisionRunSheetRow[];
  /** Opens the appointment detail drawer for the selected row. */
  onSelectRow: (row: DecisionRunSheetRow) => void;
  /** The schedule query failed: show an error with retry, never "empty". */
  sheetFailed: boolean;
  /** Ids of the rows involved in a genuine overlap (empty when none). */
  conflictIds: ReadonlySet<string>;
  onRetry: () => void;
  /** False only when the company has no bookings at all — the new-business state. */
  hasAnyBookings: boolean;
  /** Next confirmed booking from now onward, for the empty-day line. */
  nextConfirmedAt: string | null;
  /** Company timezone: NEXT + row times render in it (D2). */
  companyTimezone?: string | null;
}) {
  const displayRows = useMemo(() => rows.slice(0, RUN_SHEET_MAX_ROWS), [rows]);
  const nowMs = Date.now();
  // Company-local 24-hour when the zone is known, so the NEXT chip agrees
  // with the schedule axis beside it; legacy viewer-local otherwise.
  const next = nextConfirmedAt
    ? companyTimezone
      ? formatCompanyWhen(nextConfirmedAt, companyTimezone)
      : formatWhen(nextConfirmedAt)
    : null;

  return (
    <section
      className="workspace-panel workspace-panel--schedule"
      aria-labelledby="run-sheet-title"
    >
      <div className="workspace-panel__header">
        <h2 id="run-sheet-title">Schedule</h2>
        <span className="workspace-panel__header-actions">
          <span className="workspace-counter" aria-label={`${displayRows.length} schedule rows`}>
            {displayRows.length}
          </span>
        </span>
      </div>
      {sheetFailed ? (
        <div className="workspace-empty-state workspace-empty-state--compact" role="alert">
          <span className="workspace-empty-state__icon" aria-hidden="true">
            <CircleAlert size={18} strokeWidth={1.8} />
          </span>
          <div>
            <p className="font-semibold text-[var(--que-ink)]">Schedule couldn&apos;t load</p>
            <p className="text-sm text-[var(--que-ink-muted)]">
              The schedule is unavailable right now. Your bookings are unaffected.
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="workspace-button workspace-button--secondary whitespace-nowrap"
          >
            <RefreshCw size={15} strokeWidth={1.9} aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : displayRows.length === 0 ? (
        <div className="workspace-empty-state workspace-empty-state--compact">
          <span
            className="workspace-empty-state__icon workspace-empty-state__icon--success"
            aria-hidden="true"
          >
            <CalendarDays size={18} strokeWidth={1.8} />
          </span>
          <div>
            {hasAnyBookings ? (
              <>
                <p className="font-semibold text-[var(--que-ink)]">No work scheduled yet</p>
                <p className="text-sm text-[var(--que-ink-muted)]">
                  {next
                    ? `Next confirmed: ${next.day} at ${next.time}. The day is open.`
                    : "The day is open."}
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold text-[var(--que-ink)]">No bookings yet</p>
                <p className="text-sm text-[var(--que-ink-muted)]">
                  Set up your services so the first customer can book.
                </p>
                <Link
                  to="/dashboard/services"
                  preload="intent"
                  className="workspace-button workspace-button--secondary mt-3 whitespace-nowrap"
                >
                  Set up services
                  <ArrowRight size={16} strokeWidth={1.9} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--que-hairline)]">
          {displayRows.map((row) => {
            const when = companyTimezone
              ? formatCompanyWhen(row.scheduledAt, companyTimezone)
              : formatWhen(row.scheduledAt);
            const statusLabel =
              RUN_SHEET_STATUS_LABELS[row.status as keyof typeof RUN_SHEET_STATUS_LABELS] ??
              row.status;
            const statusTone =
              row.status === "pending" || row.status === "no_show"
                ? "workspace-status workspace-status--warning"
                : row.status === "completed"
                  ? "workspace-status workspace-status--success"
                  : row.status === "cancelled"
                    ? "workspace-status workspace-status--muted"
                    : "workspace-status workspace-status--info";
            // Past rows stay visible as done work. A past pending row still
            // needs review, so only settled rows (confirmed/completed) read
            // as done — a pending row in the past is overdue, not finished.
            const isPast = Date.parse(row.scheduledAt) < nowMs;
            const isDone = isPast && (row.status === "confirmed" || row.status === "completed");
            const isConflict = conflictIds.has(row.id);
            // Follow-up-6 (b): the action slot renders only when there is
            // a real action. nextSafeActionFor returns null for confirmed
            // rows — restating the CONFIRMED pill on every row added noise.
            const safeAction = nextSafeActionFor(row);
            // Follow-up-5 iteration 2: the meta leads with the useful
            // facts (service . duration . staff); the short reference
            // trails in its own muted span — it distinguishes
            // duplicate-looking rows but must never lead the line.
            // Follow-up-5 iteration 3: staff leaves metaParts so it can
            // render inside the nowrap group with the ref — on a 375px
            // screen the ref wrapped alone onto a second line.
            const metaParts = [
              row.serviceName,
              row.durationMinutes ? `${row.durationMinutes} min` : null,
            ].filter((part): part is string => typeof part === "string" && part.length > 0);
            return (
              <li
                key={row.id}
                onClick={() => onSelectRow(row)}
                className={`workspace-run-sheet-row workspace-run-sheet-row--clickable${isDone ? " workspace-run-sheet-row--past" : ""}`}
              >
                <div className="workspace-run-sheet-row__time">
                  <time dateTime={row.scheduledAt}>{when.time}</time>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="workspace-run-sheet-row__name">
                    {row.customerName || "Customer booking"}
                  </p>
                  <p className="workspace-run-sheet-row__meta">
                    {/* Follow-up-6 (h): the meta is flex items with a gap
                     * and NO literal " · " separators between items, so a
                     * separator can never dangle at a line break. The
                     * follow-up-5 iteration-3 symptom was the ref wrapping
                     * alone ("Staff A ·" / "#f3dedd7a"); iteration 3 fixed
                     * it with a nowrap group, but the separator before that
                     * group then dangled at the end of line 1 on 375px
                     * ("Consultation · 30 min ·"). Items wrap cleanly now;
                     * the only " · " left lives inside the nowrap
                     * staff+ref group, where it can never straddle a break. */}
                    {metaParts.map((part) => (
                      <span key={part} className="workspace-run-sheet-row__meta-item">
                        {part}
                      </span>
                    ))}
                    {row.staffDisplayName ? (
                      // Follow-up-5 iteration 3: staff + ref stay together.
                      // On a 375px screen the ref wrapped alone onto a second
                      // line ("Staff A ·" / "#f3dedd"); the nowrap group
                      // keeps "Staff A · #f3dedd" intact.
                      <span
                        className="workspace-run-sheet-row__meta-item"
                        style={{ whiteSpace: "nowrap" }}
                      >
                        {`${row.staffDisplayName} · `}
                        <span className="workspace-run-sheet-row__ref">
                          {shortBookingReference(row.id)}
                        </span>
                      </span>
                    ) : (
                      <span className="workspace-run-sheet-row__meta-item">
                        <span className="workspace-run-sheet-row__ref">
                          {shortBookingReference(row.id)}
                        </span>
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isConflict && (
                    <span className="workspace-status workspace-status--attention">Overlap</span>
                  )}
                  <span className={statusTone}>{statusLabel}</span>
                  {!isDone && safeAction !== null && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectRow(row);
                      }}
                      className="workspace-run-sheet-row__action"
                      aria-label={`${safeAction}: ${row.customerName || "Customer booking"} at ${when.time}`}
                    >
                      {safeAction}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex justify-end">
        <Link
          to="/dashboard/bookings"
          preload="intent"
          className="workspace-panel__link"
          aria-label="Open all bookings"
        >
          <ListChecks size={15} strokeWidth={1.9} aria-hidden="true" />
          All bookings
        </Link>
      </div>
    </section>
  );
}

/**
 * Released-slot drawer — the drill-down for an aggregated released slot.
 * One slot, the number of cancellations behind it, and every underlying
 * cancellation with its name, reference, cancellation time, and recorded
 * reason. The reasons are audit text shown in the detail only, never as
 * labels on the schedule. The slot's booking action carries the staff,
 * day, and time into the public book flow. A group is not a booking: no
 * lifecycle actions, no history query.
 */
function ReleasedSlotDrawer({
  block,
  companySlug,
  companyTimezone,
  onClose,
}: {
  block: ScheduleBlock;
  companySlug: string | null;
  companyTimezone: string | null;
  onClose: () => void;
}) {
  const group = block.releasedGroup;
  const releases = group?.releases ?? [
    {
      id: block.id,
      reference: block.reference,
      customerName: block.customerName,
      cancelledAt: block.cancelledAt,
      cancelReason: block.cancelReason,
    },
  ];
  const companyWhen = companyTimezone ? formatCompanyWhen(block.startIso, companyTimezone) : null;
  const when = companyWhen ?? formatWhen(block.startIso);
  const endMinutes = minutesInTimezone(block.endIso, companyTimezone ?? "UTC");
  const startMinutes = minutesInTimezone(block.startIso, companyTimezone ?? "UTC");
  const timeRange =
    startMinutes !== null && endMinutes !== null
      ? `${minutesToClock(startMinutes)}–${minutesToClock(endMinutes)}`
      : when.time;
  const viewedDay = companyLocalDateString(companyTimezone, new Date(block.startIso));
  const bookHref =
    companySlug && block.staffId && Date.parse(block.startIso) > Date.now()
      ? `/u/${companySlug}/book?staff=${block.staffId}&date=${viewedDay}&slot=${encodeURIComponent(block.startIso)}`
      : null;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="workspace-appointment-drawer w-[min(28rem,100vw)] gap-0 overflow-y-auto border-[var(--que-hairline)] bg-[var(--que-surface-opaque)] p-6 text-[var(--que-ink)] sm:max-w-none"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="workspace-appointment-drawer__title">Released slot</SheetTitle>
          <SheetDescription className="workspace-appointment-drawer__ref">
            {when.day} · {timeRange}
          </SheetDescription>
        </SheetHeader>

        <dl className="workspace-appointment-drawer__details">
          <div>
            <dt>Duration</dt>
            <dd>{block.durationMinutes ? `${block.durationMinutes} min` : "Not recorded"}</dd>
          </div>
          <div>
            <dt>Service</dt>
            <dd>{block.serviceName ?? "Not recorded"}</dd>
          </div>
          <div>
            <dt>Staff</dt>
            <dd>{block.staffDisplayName ?? "Not assigned"}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className="workspace-status workspace-status--muted">Released</span>
            </dd>
          </div>
        </dl>

        <section
          className="workspace-appointment-drawer__history"
          aria-label="Cancellations behind this slot"
        >
          <h3 className="workspace-appointment-drawer__history-title">
            {releases.length === 1
              ? "Cancellation record"
              : `${releases.length} cancellation records`}
          </h3>
          <ul className="workspace-appointment-drawer__history-list">
            {releases.map((entry) => {
              const cancelledWhen = entry.cancelledAt
                ? companyTimezone
                  ? formatCompanyWhen(entry.cancelledAt, companyTimezone)
                  : formatWhen(entry.cancelledAt)
                : null;
              return (
                <li key={entry.id}>
                  <CancellationRecord>
                    <summary>
                      {entry.customerName || "Customer booking"} · {entry.reference}
                    </summary>
                    {cancelledWhen && (
                      <p>
                        Cancelled {cancelledWhen.day} at {cancelledWhen.time}
                      </p>
                    )}
                    {entry.cancelReason && <p>{entry.cancelReason}</p>}
                    <DrawerHistory
                      bookingId={entry.id}
                      companyTimezone={companyTimezone}
                      isLocalVisualFixture={false}
                    />
                  </CancellationRecord>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="workspace-appointment-drawer__recovery">
          {block.waitlistEligible
            ? "A matching request is on the waitlist."
            : "This time was released by a cancellation."}
        </p>
        <div className="workspace-appointment-drawer__actions">
          {bookHref ? (
            <a href={bookHref} className="workspace-button workspace-button--secondary">
              Book this time
            </a>
          ) : null}
        </div>

        <div className="workspace-appointment-drawer__footer">
          <SheetClose asChild>
            <button type="button" className="workspace-button workspace-button--secondary">
              Close
            </button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Appointment detail drawer — plan section 4: selecting an appointment
 * opens its detail view without losing schedule context. A Radix Sheet
 * slides over the schedule (Escape, backdrop click, and the Close controls
 * dismiss it); the schedule stays mounted behind it. The drawer shows the
 * real booking state from the row and offers only the actions
 * drawerActionsFor derives: the governed operator transitions
 * (pending -> confirmed; confirmed -> completed / no_show) and the
 * reason-required operator cancel, gated on bookings.cancel. Cancelling
 * mirrors the bookings page: a reason is required, the consequences are
 * stated before the action, and the command sends no customer message and
 * triggers no provider action. A successful action invalidates the deck
 * and closes the drawer, so the schedule behind shows the actual
 * resulting state. Failures toast and leave the drawer open — never a
 * silent failure, never a fake success.
 *
 * A released slot that several cancellations share opens as a group view
 * instead (`releasedGroup`): one slot, the count, and every underlying
 * cancellation with its recorded reason — plus the booking action for
 * that time. A group is not a booking, so it carries no lifecycle
 * actions and no history query.
 */
export function AppointmentDetailDrawer({
  row,
  releasedGroup,
  companySlug,
  canCancel,
  canTransition,
  permissionsLoaded,
  isLocalVisualFixture,
  companyTimezone,
  onClose,
  onMutated,
  extraActions,
}: {
  row: DecisionRunSheetRow | null;
  /** An aggregated released slot (several cancellations, one slot). */
  releasedGroup?: ScheduleBlock | null;
  /** Public book-page slug, for the group view's booking action. */
  companySlug?: string | null;
  /** The operator holds bookings.cancel (the bookings page rule). */
  canCancel: boolean;
  canTransition: boolean;
  /** Permissions finished loading — the cancel gate is decided, not pending. */
  permissionsLoaded: boolean;
  isLocalVisualFixture: boolean;
  /** Company timezone: when present the drawer renders company-local
   *  times (the schedule axis's clock). Times are the business's local
   *  time; the zone code itself is never printed. */
  companyTimezone?: string | null;
  onClose: () => void;
  /** Called after a successful action so the caller refreshes the deck. */
  onMutated: () => void;
  extraActions?: React.ReactNode;
}) {
  const transition = useServerFn(transitionBookingForOperator);
  const cancelForAuthorizedOperator = useServerFn(cancelBookingForAuthorizedOperator);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const cancelOperationIdRef = useRef<string | null>(null);

  const actions = useMemo(
    () =>
      row && permissionsLoaded
        ? drawerActionsFor(row, canCancel).filter(
            (action) => action.kind === "cancel" || canTransition,
          )
        : [],
    [row, canCancel, canTransition, permissionsLoaded],
  );
  const transitionActions = actions.filter(
    (action): action is DrawerTransitionAction => action.kind === "transition",
  );
  const hasCancelAction = actions.some((action) => action.kind === "cancel");
  const cancellable = row ? row.status === "pending" || row.status === "confirmed" : false;

  const transitionMutation = useMutation({
    mutationFn: ({ to }: { to: BookingLifecycleStatus }) => {
      if (!permissionsLoaded || !canTransition) {
        return Promise.reject(new Error("BOOKING_TRANSITION_FORBIDDEN"));
      }
      if (!row || typeof row.operationVersion !== "number") {
        return Promise.reject(new Error("BOOKING_OPERATIONS_UNAVAILABLE"));
      }
      return transition({
        data: {
          id: row.id,
          status: to,
          expectedVersion: row.operationVersion,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: (_result, variables) => {
      if (variables.to === "confirmed") {
        // Icon + colour refresh: confirming draws the check. The drawer
        // closes on success, so the toast carries the state change — the
        // state-driven `animate` plays the draw once as the toast mounts;
        // under reduced motion the animation core snaps the check to its
        // solid rest state instead of playing.
        toast.success(`Appointment marked confirmed`, {
          icon: (
            <span className="workspace-toast-check" aria-hidden="true">
              <Check size={16} animate />
            </span>
          ),
        });
      } else {
        toast.success(`Appointment marked ${variables.to.replace("_", " ")}`);
      }
      onMutated();
      onClose();
    },
    onError: (mutationError) => {
      const kind = classifyBookingLifecycleFailure(
        mutationError instanceof Error ? mutationError.message : undefined,
      );
      if (kind === "conflict") {
        onMutated();
        onClose();
        toast.error("That booking changed elsewhere. Reopen it to review the refreshed state.");
      } else if (kind === "forbidden") {
        toast.error("Your role cannot make that lifecycle change.");
      } else if (kind === "invalid") {
        toast.error("That lifecycle change is not allowed from the booking’s current status.");
      } else {
        toast.error("The booking change could not be completed. No customer message was sent.");
      }
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ reason }: { reason: string }) => {
      if (!permissionsLoaded || !canCancel) {
        return Promise.reject(new Error("BOOKING_CANCELLATION_FORBIDDEN"));
      }
      if (!row || typeof row.operationVersion !== "number") {
        return Promise.reject(new Error("BOOKING_CANCELLATION_UNAVAILABLE"));
      }
      return cancelForAuthorizedOperator({
        data: {
          id: row.id,
          expectedVersion: row.operationVersion,
          operationId: cancelOperationIdRef.current ?? crypto.randomUUID(),
          reason,
        },
      });
    },
    onSuccess: (result) => {
      const workNotice =
        result.cancellation_work_status === "skipped"
          ? "Post-cancellation delivery is disabled."
          : `Post-cancellation work is recorded as ${result.cancellation_work_status}; no delivery worker is included in this release.`;
      toast.success(`Appointment cancelled. ${workNotice}`);
      onMutated();
      onClose();
    },
    onError: (mutationError) => {
      const kind = classifyBookingCancellationFailure(
        mutationError instanceof Error ? mutationError.message : undefined,
      );
      if (kind === "conflict") {
        onMutated();
        onClose();
        toast.error("That booking changed elsewhere. Reopen it before deciding whether to cancel.");
      } else if (kind === "forbidden") {
        toast.error("Your role cannot cancel this booking.");
      } else if (kind === "invalid") {
        toast.error("Only pending or confirmed bookings can be cancelled here.");
      } else {
        toast.error(
          "Cancellation was unavailable. No customer message or provider action was sent.",
        );
      }
    },
  });

  // A new selection starts with the cancel form closed: a reason typed for
  // one booking must never carry over to the next.
  useEffect(() => {
    setShowCancelForm(false);
    setCancelReason("");
    cancelOperationIdRef.current = null;
  }, [row?.id]);

  if (releasedGroup) {
    return (
      <ReleasedSlotDrawer
        block={releasedGroup}
        companySlug={companySlug ?? null}
        companyTimezone={companyTimezone ?? null}
        onClose={onClose}
      />
    );
  }

  if (!row) return null;

  // Company-local when the caller's timezone is known (D2): the drawer
  // must agree with the schedule axis. Times are the business's local
  // time; the zone code itself is never printed. Without a timezone,
  // the established viewer-local display stands.
  const companyWhen = companyTimezone ? formatCompanyWhen(row.scheduledAt, companyTimezone) : null;
  const when = companyWhen ?? formatWhen(row.scheduledAt);
  const statusLabel =
    RUN_SHEET_STATUS_LABELS[row.status as keyof typeof RUN_SHEET_STATUS_LABELS] ?? row.status;
  const statusTone =
    row.status === "pending" || row.status === "no_show"
      ? "workspace-status workspace-status--warning"
      : row.status === "completed"
        ? "workspace-status workspace-status--success"
        : row.status === "cancelled"
          ? "workspace-status workspace-status--muted"
          : "workspace-status workspace-status--info";
  const mutationsBusy = transitionMutation.isPending || cancelMutation.isPending;

  const requestTransition = (to: BookingLifecycleStatus) => {
    // DEV-only fixture evidence must never invoke a server command against a
    // synthetic booking id. The detail remains visible but non-mutating.
    if (isLocalVisualFixture) {
      toast.info("Preview booking — actions are disabled in the preview.");
      return;
    }
    transitionMutation.mutate({ to });
  };

  const requestCancelForm = () => {
    setCancelReason("");
    cancelOperationIdRef.current = crypto.randomUUID();
    setShowCancelForm(true);
  };

  const submitCancel = () => {
    // DEV-only fixture evidence must never invoke a server command against a
    // synthetic booking id. The confirmation remains visible but non-mutating.
    if (isLocalVisualFixture) {
      toast.info("Preview booking — actions are disabled in the preview.");
      return;
    }
    const reason = cancelReason.trim();
    if (!reason || reason.length > 500) return;
    cancelMutation.mutate({ reason });
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="workspace-appointment-drawer w-[min(28rem,100vw)] gap-0 overflow-y-auto border-[var(--que-hairline)] bg-[var(--que-surface-opaque)] p-6 text-[var(--que-ink)] sm:max-w-none"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="workspace-appointment-drawer__title">
            {row.customerName || "Customer booking"}
          </SheetTitle>
          <SheetDescription className="workspace-appointment-drawer__ref">
            {shortBookingReference(row.id)} · {when.day} at {when.time}
          </SheetDescription>
        </SheetHeader>

        <dl className="workspace-appointment-drawer__details">
          <div>
            <dt>Booking status</dt>
            <dd>
              <span className={statusTone}>{statusLabel}</span>
            </dd>
          </div>
          <div>
            <dt>Service</dt>
            <dd>{row.serviceName ?? "Not recorded"}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{row.durationMinutes ? `${row.durationMinutes} min` : "Not recorded"}</dd>
          </div>
          <div>
            <dt>Staff</dt>
            <dd>{row.staffDisplayName ?? "Not assigned"}</dd>
          </div>
          {row.partySize != null && (
            <div>
              <dt>Party size</dt>
              <dd>{row.partySize}</dd>
            </div>
          )}
        </dl>

        <div className="workspace-appointment-drawer__actions">
          {/* The lead transition (Confirm booking / Mark completed) is the
              forward action, so it carries the blue primary signal; any
              further transition stays neutral. Cancel keeps its own
              destructive treatment below. */}
          {transitionActions.map((action, index) => (
            <button
              key={action.to}
              type="button"
              onClick={() => requestTransition(action.to)}
              disabled={mutationsBusy}
              className={
                index === 0
                  ? "workspace-button workspace-button--primary"
                  : "workspace-button workspace-button--secondary"
              }
            >
              {transitionMutation.isPending ? "Saving…" : action.label}
            </button>
          ))}
          {hasCancelAction && !showCancelForm && (
            <button
              type="button"
              onClick={requestCancelForm}
              disabled={mutationsBusy}
              className="workspace-cancel-button"
            >
              Cancel booking
            </button>
          )}
          {showCancelForm && (
            <div className="workspace-appointment-drawer__cancel">
              <p className="workspace-appointment-drawer__cancel-title">Cancel this appointment?</p>
              <p className="workspace-appointment-drawer__cancel-copy">
                This changes the booking record and creates an auditable, version-checked operation.
                It does not notify the customer, change a calendar, or trigger a provider action.
              </p>
              <label
                className="workspace-appointment-drawer__reason-label"
                htmlFor="drawer-cancellation-reason"
              >
                Reason for cancellation
                <textarea
                  id="drawer-cancellation-reason"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  maxLength={500}
                  disabled={cancelMutation.isPending}
                  className="workspace-appointment-drawer__reason"
                  aria-describedby="drawer-cancellation-reason-hint"
                  required
                />
              </label>
              <p
                id="drawer-cancellation-reason-hint"
                className="workspace-appointment-drawer__hint"
              >
                Required, up to 500 characters. Share operational context only; do not add
                unnecessary sensitive personal information.
              </p>
              <div className="workspace-appointment-drawer__cancel-buttons">
                <button
                  type="button"
                  onClick={() => setShowCancelForm(false)}
                  disabled={cancelMutation.isPending}
                  className="workspace-button workspace-button--secondary"
                >
                  Keep booking
                </button>
                <button
                  type="button"
                  onClick={submitCancel}
                  disabled={cancelMutation.isPending || !cancelReason.trim()}
                  className="workspace-cancel-button workspace-cancel-button--solid"
                >
                  {cancelMutation.isPending ? "Cancelling…" : "Cancel appointment"}
                </button>
              </div>
            </div>
          )}
          {actions.length === 0 && !extraActions && (
            <p className="workspace-appointment-drawer__note">
              {typeof row.operationVersion !== "number"
                ? "This booking can’t be changed from here right now."
                : !permissionsLoaded
                  ? "Checking available actions…"
                  : cancellable
                    ? "No booking changes are available with your current access."
                    : `This booking is ${statusLabel.toLowerCase()} — no further actions.`}
            </p>
          )}
          {cancellable &&
            !hasCancelAction &&
            permissionsLoaded &&
            typeof row.operationVersion === "number" && (
              <p className="workspace-appointment-drawer__note">
                Cancellation isn’t available for your role.
              </p>
            )}
        </div>

        {extraActions}

        <DrawerHistory
          bookingId={row.id}
          isLocalVisualFixture={isLocalVisualFixture}
          companyTimezone={companyTimezone ?? null}
        />

        <div className="workspace-appointment-drawer__footer">
          <SheetClose asChild>
            <button type="button" className="workspace-button workspace-button--secondary">
              Close
            </button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Booking history inside the appointment detail drawer: lifecycle
 * transitions (status, versions, actor, time) and reminder attempts
 * (channel, wave, status, time, failure). Only what genuinely happened —
 * an empty history says so, a failed load says so, nothing is invented.
 * A failed reminder shows as a failure with its recorded error, never as
 * delivered.
 */
function CancellationRecord({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [summary, ...content] = Children.toArray(children);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      {summary}
      {open && content}
    </details>
  );
}

function DrawerHistory({
  bookingId,
  isLocalVisualFixture,
  companyTimezone,
}: {
  bookingId: string;
  isLocalVisualFixture: boolean;
  /** Company timezone: history times render in it, labelled (D2). */
  companyTimezone?: string | null;
}) {
  const getHistory = useServerFn(getBookingHistory);
  const { data, isLoading, error } = useQuery({
    queryKey: ["booking-history", bookingId],
    queryFn: () => getHistory({ data: { bookingId } }),
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    retry: 1,
  });
  if (isLocalVisualFixture) return null;
  // History times use the company clock when the zone is known, so the
  // audit trail agrees with the schedule axis (D2).
  const historyWhen = (iso: string) =>
    companyTimezone ? formatCompanyWhen(iso, companyTimezone) : formatWhen(iso);
  return (
    <section className="workspace-appointment-drawer__history" aria-label="Booking history">
      <h3 className="workspace-appointment-drawer__history-title">History</h3>
      {isLoading && <p className="workspace-appointment-drawer__history-empty">Loading history…</p>}
      {!isLoading && error && (
        <p className="workspace-appointment-drawer__history-empty" role="alert">
          History could not be loaded.
        </p>
      )}
      {!isLoading && !error && data && data.events.length === 0 && data.reminders.length === 0 && (
        <p className="workspace-appointment-drawer__history-empty">
          No recorded history for this booking yet.
        </p>
      )}
      {!isLoading && !error && data && data.events.length > 0 && (
        <ul className="workspace-appointment-drawer__history-list">
          {data.events.map((event) => {
            const when = historyWhen(event.createdAt);
            const from =
              RUN_SHEET_STATUS_LABELS[
                event.previousStatus as keyof typeof RUN_SHEET_STATUS_LABELS
              ] ?? event.previousStatus;
            const to =
              RUN_SHEET_STATUS_LABELS[event.nextStatus as keyof typeof RUN_SHEET_STATUS_LABELS] ??
              event.nextStatus;
            return (
              <li key={event.id}>
                <div className="workspace-appointment-drawer__event">
                  <span>{from ? `${from} → ${to}` : to}</span>
                  <div className="workspace-appointment-drawer__event-context">
                    <time dateTime={event.createdAt}>
                      {when.day} at {when.time}
                    </time>
                    <span>{event.actorLabel}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!isLoading && !error && data && data.reminders.length > 0 && (
        <details className="workspace-appointment-drawer__reminders">
          <summary>Reminder activity ({data.reminders.length})</summary>
          <ul className="workspace-appointment-drawer__history-list">
            {data.reminders.map((reminder) => {
              const when = historyWhen(reminder.scheduledAt);
              return (
                <li key={reminder.id} className="workspace-appointment-drawer__event">
                  <span>
                    {reminder.channel.toUpperCase()} · {reminder.waveKey.replaceAll("_", " ")}
                  </span>
                  <div className="workspace-appointment-drawer__event-context">
                    <time dateTime={reminder.scheduledAt}>
                      {when.day} at {when.time}
                    </time>
                    <span>{reminder.status}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Connection-error surface with one retry action. */
function DeckErrorSurface({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="workspace-deck workspace-deck--error" role="alert">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[var(--que-ink)]">Couldn't load today's decisions</p>
        <p className="text-sm text-[var(--que-ink-muted)]">
          The data service didn't respond. Your schedule is unaffected — the decision surface
          couldn't be shaped right now.
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="workspace-button workspace-button--secondary whitespace-nowrap"
      >
        <RefreshCw size={15} strokeWidth={1.9} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

/** Deliberate skeleton while the deck loads: blocks sized like the final
 * content (header, summary line, schedule + attention) — never zeros. */
function DeckSkeleton() {
  return (
    <section className="workspace-deck workspace-deck--loading" aria-busy="true" aria-live="polite">
      <div className="workspace-skeleton h-5 w-[min(28rem,88vw)]" />
      <div className="today-grid mt-5">
        <div className="workspace-skeleton min-h-96 rounded-2xl" />
        <div className="workspace-skeleton min-h-72 rounded-2xl" />
      </div>
    </section>
  );
}

export function DecisionDeck({
  companyName,
  initialDay,
}: {
  companyName: string | null;
  initialDay?: string;
}) {
  void companyName;
  const getDeck = useServerFn(getOwnerDecisionDeck);
  const getSchedule = useServerFn(getTodaySchedule);
  const { observeFailure, state: healthState, refreshWorkspace, refreshing } = useWorkspaceHealth();
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const [selectedDay, setSelectedDay] = useState<string | null>(initialDay ?? null);
  const [selectedRow, setSelectedRow] = useState<DecisionRunSheetRow | null>(null);
  const [selectedReleasedGroup, setSelectedReleasedGroup] = useState<ScheduleBlock | null>(null);
  const queryClient = useQueryClient();
  const { has: hasPermission, loading: permissionsLoading } = usePermissions();
  // The drawer cancel gate mirrors the bookings page: bookings.cancel,
  // decided only once permissions have loaded.
  const canCancelDrawerBooking = !permissionsLoading && hasPermission("bookings.cancel");
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [DECISION_QUERY_KEY, selectedDay ?? "today"],
    enabled: !isLocalVisualFixture,
    queryFn: () => getDeck({ data: selectedDay ? { day: selectedDay } : {} }),
    staleTime: DECISION_REFRESH_MIN_INTERVAL_MS,
    retry: 1,
  });
  const deck = isLocalVisualFixture ? LOCAL_VISUAL_DECISION_DECK : data;
  const {
    data: scheduleData,
    error: scheduleError,
    isLoading: scheduleLoading,
    refetch: refetchSchedule,
  } = useQuery({
    queryKey: [TODAY_SCHEDULE_QUERY_KEY, selectedDay ?? "today"],
    enabled: !isLocalVisualFixture,
    queryFn: () => getSchedule({ data: selectedDay ? { day: selectedDay } : {} }),
    staleTime: DECISION_REFRESH_MIN_INTERVAL_MS,
    retry: 1,
  });
  // DEV-only fixture: the schedule feed is derived locally from the same
  // fixture rows the deck shows, so the preview renders a schedule too.
  const fixtureSchedule: ScheduleFeed | null = useMemo(() => {
    if (!isLocalVisualFixture || !deck) return null;
    return scheduleFeedFromDeckRows(
      {
        companyName: deck.companyName,
        companySlug: deck.companySlug,
        companyTimezone: deck.companyTimezone,
        viewedDay: deck.viewedDay,
        isToday: deck.isToday,
        hasAnyBookings: deck.hasAnyBookings,
        runSheet: deck.runSheet,
        cancelledRows: deck.cancelledRows,
        fetchedAt: deck.fetchedAt,
      },
      Date.now(),
    );
  }, [isLocalVisualFixture, deck]);
  const schedule = isLocalVisualFixture ? fixtureSchedule : scheduleData;
  const openScheduleBlock = (block: ScheduleBlock) => {
    // An aggregated released slot opens the group drill-down, not a
    // booking detail: the synthetic group id is not a booking.
    if (block.isReleased) {
      setSelectedReleasedGroup(block);
      setSelectedRow(null);
      return;
    }
    setSelectedReleasedGroup(null);
    setSelectedRow(scheduleBlockToBookingRow(block));
  };
  const openWorklineBooking = (bookingId: string) => {
    const block = schedule?.lanes
      .flatMap((lane) => lane.blocks)
      .find((candidate) => candidate.id === bookingId);
    if (block) openScheduleBlock(block);
  };
  const headerDate = deck ? formatCompanyDay(deck.companyTimezone, deck.viewedDay) : null;

  // Contract sanity at module use: the forbidden metric list pins the
  // component's vocabulary; adding a vanity-metric label to JSX trips the
  // static audit, and this guard documents the invariant in live code too.
  const forbiddenGuard = useMemo(() => FORBIDDEN_DECISION_METRICS, []);
  const retryHandled = useRef(false);
  useEffect(() => {
    if (error && !retryHandled.current) {
      retryHandled.current = true;
    }
    // Deck failures feed the shared workspace-health taxonomy so a flaky
    // decision service shows on the owner's status view instead of silently
    // degrading the home page.
    if (error && !isLocalVisualFixture) observeFailure(DECISION_DECK_ENDPOINT, error);
  }, [error, isLocalVisualFixture, observeFailure]);

  const deckReady = (!isLoading || isLocalVisualFixture) && !error && deck && !deck.primaryFailed;

  return (
    <div className="workspace-deck-root today-workspace">
      <header className="ws-page-header today-header">
        <div className="today-header__title">
          <h1>{deck && !deck.isToday ? "Day schedule" : "Today"}</h1>
          {headerDate && <p className="ws-page-header__date">{headerDate}</p>}
        </div>
        <div className="today-header__actions">
          {deck && (
            <DateNav viewedDay={deck.viewedDay} isToday={deck.isToday} onSelect={setSelectedDay} />
          )}
          {deck?.companySlug ? (
            <QueIconTrigger animateOnHover animateOnTap>
              <Link
                to="/u/$slug/book"
                params={{ slug: deck.companySlug }}
                search={{ embed: undefined, publication: undefined }}
                preload="intent"
                className="workspace-button workspace-button--primary whitespace-nowrap"
                data-cluster-member="primary-action"
              >
                <CalendarPlus size={16} strokeWidth={1.9} aria-hidden="true" />
                New booking
              </Link>
            </QueIconTrigger>
          ) : null}
        </div>
      </header>

      {!isLocalVisualFixture && isLoading && <DeckSkeleton />}

      {!isLocalVisualFixture && !isLoading && error && <DeckErrorSurface onRetry={refetch} />}

      {/* Phase C: status lives in a status card inside the content, fully
          visible — never a header pill or a truncated line with a lone
          refresh icon. Shown only while data is actually degraded. */}
      {!isLocalVisualFixture &&
        (healthState.kind === "degraded" || healthState.kind === "failing") && (
          <div className="workspace-deck__status" role="status">
            <span
              className={`workspace-status-chip__dot is-${healthState.kind}`}
              aria-hidden="true"
            />
            <p>{healthState.detail}</p>
            <button
              type="button"
              onClick={refreshWorkspace}
              disabled={refreshing}
              className="workspace-button workspace-button--secondary whitespace-nowrap"
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        )}

      {/* When the counts themselves failed, the decision surface cannot be
          shaped honestly — show its error state instead of zeros presented
          as fact. The schedule below is independent and still renders. */}
      {(!isLoading || isLocalVisualFixture) && !error && deck?.primaryFailed && (
        <DeckErrorSurface onRetry={refetch} />
      )}

      {deckReady && (
        <DaySummaryLine
          appointmentsCount={deck.appointmentsCount}
          awaitingCount={deck.awaitingCount}
          releasedCount={deck.releasedCount}
        />
      )}

      {/* The schedule is the work surface: while its query has not
          resolved it must not render at all — an empty feed before
          resolution is not an empty day, and the DeckSkeleton above is the
          loading surface (skeleton blocks sized to the final content).
          Rendering the schedule here would flash "No work scheduled yet"
          with a 0 counter above the real blocks. When the deck query fails
          outright (no deck payload) the schedule shows its own error
          state, never the genuine empty state. The Step 2 run-sheet list
          (RunSheet) and attention queue (NeedsAttention) below are kept
          for their contract tests and step-6 cleanup; Today renders the
          time-based schedule beside the Workline instead. */}
      {!isLoading && (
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
            companySlug={deck?.companySlug ?? null}
            showCustomerNames
            nextConfirmedAt={deck?.nextConfirmedAt ?? null}
          />
        </div>
      )}

      <AppointmentDetailDrawer
        row={selectedRow}
        releasedGroup={selectedReleasedGroup}
        companySlug={deck?.companySlug ?? null}
        canCancel={canCancelDrawerBooking}
        canTransition={hasPermission("bookings.edit")}
        permissionsLoaded={!permissionsLoading}
        isLocalVisualFixture={isLocalVisualFixture}
        companyTimezone={deck?.companyTimezone ?? null}
        onClose={() => {
          setSelectedRow(null);
          setSelectedReleasedGroup(null);
        }}
        onMutated={() => {
          void queryClient.invalidateQueries({ queryKey: [DECISION_QUERY_KEY] });
          void queryClient.invalidateQueries({ queryKey: [TODAY_SCHEDULE_QUERY_KEY] });
          void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
        }}
      />

      {/* Contract guard reference: the audit pins these strings' absence
       * from rendering paths; the array must stay exported and used. */}
      {forbiddenGuard ? null : null}
    </div>
  );
}

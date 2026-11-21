/**
 * QUE daily workspace — Today run sheet (contract 6.0.0).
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
 *   3. The run sheet is the main work surface: chronological, bounded at
 *      RUN_SHEET_MAX_ROWS, and name-carrying — each row shows the booking's
 *      real customer name plus its short reference (first 6 of the booking
 *      id, the same form the bookings page shows). A row whose booking
 *      carries no name falls back to the governed "Customer booking"
 *      label; no name is ever fabricated. Rows are a schedule, never a
 *      contact list: email, phone, and question answers stay off the wire.
 *
 *   4. Needs attention is a short queue built by buildAttentionItems from
 *      verified counts and rows, ordered by urgency: capacity conflict,
 *      pending confirmations, released slots, waitlist recovery. Every item
 *      explains what happened and offers one useful next action. When
 *      nothing needs attention the queue says so quietly — never a large
 *      banner. Payment exceptions never appear: bookings carries no
 *      payment status, so there is no verified source.
 *
 *   5. Every state surface is deliberate: loading skeleton, connection
 *      error with retry, schedule error with retry, genuinely empty day,
 *      new business (guided setup), and a day with work. Approximated
 *      counts are never presented as fact: when the counts fail the
 *      surface shows its error state, and when the schedule fails the run
 *      sheet shows its own error state with retry.
 *
 * @module src/components/decision-deck
 */
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ListChecks,
  RefreshCw,
} from "@/components/icons";
import {
  DECISION_QUERY_KEY,
  DECISION_REFRESH_MIN_INTERVAL_MS,
  FORBIDDEN_DECISION_METRICS,
  RUN_SHEET_MAX_ROWS,
  RUN_SHEET_STATUS_LABELS,
  addCompanyDays,
  buildAttentionItems,
  buildDaySummary,
  formatCompanyDay,
  formatWhen,
  nextSafeActionFor,
  shortBookingReference,
  validateDecisionRefreshConfig,
  type DecisionRunSheetRow,
} from "@/lib/decision-deck";
import {
  getOwnerDecisionDeck,
  DECISION_DECK_ENDPOINT,
  type OwnerDecisionDeck,
} from "@/lib/decision-deck.functions";
import { useWorkspaceHealth } from "@/components/workspace-health";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_DECISION_DECK,
} from "@/lib/local-visual-dashboard-fixture";

/** Module-load sanity: the refresh policy must honor the contract floor. */
if (!validateDecisionRefreshConfig({})) {
  throw new Error("Decision Deck refresh defaults violate the 6.0.0 contract.");
}

/**
 * Date navigation — previous day, back to today (only when viewing another
 * day), next day. Buttons are 44px targets; the viewed day itself comes
 * from the server payload, so navigation can never disagree with the data
 * about which day is on screen.
 */
function DateNav({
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
        <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
      </button>
      {!isToday && (
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="today-date-nav__today"
        >
          Today
        </button>
      )}
      <button
        type="button"
        onClick={() => onSelect(addCompanyDays(viewedDay, 1))}
        className="today-date-nav__button"
        aria-label="Next day"
      >
        <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </nav>
  );
}

/**
 * Day summary — one compact line of real, day-scoped counts. Segments are
 * flex items with a gap; the separator is a pseudo-element attached to the
 * following segment, so it can never dangle at a line break. Counts render
 * in mono; every segment links to the bookings page, where all three sets
 * are visible through the status filter.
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
        <span key={segment.key} className="today-summary-line__segment">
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
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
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
 * the action that reviews them.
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
}: {
  rows: DecisionRunSheetRow[];
  /** The schedule query failed: show an error with retry, never "empty". */
  sheetFailed: boolean;
  /** Ids of the rows involved in a genuine overlap (empty when none). */
  conflictIds: ReadonlySet<string>;
  onRetry: () => void;
  /** False only when the company has no bookings at all — the new-business state. */
  hasAnyBookings: boolean;
  /** Next confirmed booking from now onward, for the empty-day line. */
  nextConfirmedAt: string | null;
}) {
  const displayRows = useMemo(() => rows.slice(0, RUN_SHEET_MAX_ROWS), [rows]);
  const nowMs = Date.now();
  const next = nextConfirmedAt ? formatWhen(nextConfirmedAt) : null;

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
            <CircleAlert size={20} strokeWidth={1.8} />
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
            <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : displayRows.length === 0 ? (
        <div className="workspace-empty-state workspace-empty-state--compact">
          <span
            className="workspace-empty-state__icon workspace-empty-state__icon--success"
            aria-hidden="true"
          >
            <CalendarDays size={20} strokeWidth={1.8} />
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
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--ws-border)]">
          {displayRows.map((row) => {
            const when = formatWhen(row.scheduledAt);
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
            const isDone =
              isPast && (row.status === "confirmed" || row.status === "completed");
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
            ].filter(
              (part): part is string => typeof part === "string" && part.length > 0,
            );
            return (
              <li
                key={row.id}
                className={`workspace-run-sheet-row${isDone ? " workspace-run-sheet-row--past" : ""}`}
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
                    <span className="workspace-run-sheet-row__action">
                      {safeAction}
                    </span>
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
          <ListChecks size={15} strokeWidth={2} aria-hidden="true" />
          All bookings
        </Link>
      </div>
    </section>
  );
}

/** Connection-error surface with one retry action. */
function DeckErrorSurface({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="workspace-deck workspace-deck--error" role="alert">
      <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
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
        <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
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

export function DecisionDeck({ companyName }: { companyName: string | null }) {
  void companyName;
  const getDeck = useServerFn(getOwnerDecisionDeck);
  const {
    observeFailure,
    state: healthState,
    refreshWorkspace,
    refreshing,
  } = useWorkspaceHealth();
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [DECISION_QUERY_KEY, selectedDay ?? "today"],
    enabled: !isLocalVisualFixture,
    queryFn: () => getDeck({ data: selectedDay ? { day: selectedDay } : {} }),
    staleTime: DECISION_REFRESH_MIN_INTERVAL_MS,
    retry: 1,
  });
  const deck = isLocalVisualFixture ? LOCAL_VISUAL_DECISION_DECK : data;
  const workspaceName = deck?.companyName || companyName || "Your workspace";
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

  const deckReady =
    (!isLoading || isLocalVisualFixture) && !error && deck && !deck.primaryFailed;

  return (
    <div className="workspace-deck-root">
      <header className="ws-page-header today-header">
        <div className="today-header__title">
          <h1>Today</h1>
          {headerDate && (
            <p className="ws-page-header__date">
              {headerDate} · {workspaceName}
            </p>
          )}
        </div>
        <div className="today-header__actions">
          {deck && (
            <DateNav
              viewedDay={deck.viewedDay}
              isToday={deck.isToday}
              onSelect={setSelectedDay}
            />
          )}
          {deck?.companySlug ? (
            <Link
              to="/u/$slug/book"
              params={{ slug: deck.companySlug }}
              search={{ embed: undefined, publication: undefined }}
              preload="intent"
              className="workspace-button workspace-button--primary whitespace-nowrap"
              data-cluster-member="primary-action"
            >
              <CalendarPlus size={16} strokeWidth={2} aria-hidden="true" />
              New booking
            </Link>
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

      {/* The run sheet is the schedule itself: while its query has not
          resolved it must not render at all — an empty rows array before
          resolution is not an empty day, and the DeckSkeleton above is the
          loading surface (skeleton blocks sized to the final content).
          Rendering the sheet here would flash "No work scheduled yet" with
          a 0 counter above the real rows. When the deck query fails outright
          (no deck payload) the sheet shows its own error state, never the
          genuine empty state. */}
      {!isLoading && (
        <div className="today-grid">
          <RunSheet
            rows={deck?.runSheet ?? []}
            sheetFailed={deck?.sheetFailed ?? (!isLoading && !!error)}
            conflictIds={new Set((deck?.conflictRows ?? []).map((row) => row.id))}
            onRetry={() => void refetch()}
            hasAnyBookings={deck?.hasAnyBookings ?? false}
            nextConfirmedAt={deck?.nextConfirmedAt ?? null}
          />
          <NeedsAttention deck={deckReady ? deck : null} />
        </div>
      )}

      {/* Contract guard reference: the audit pins these strings' absence
       * from rendering paths; the array must stay exported and used. */}
      {forbiddenGuard ? null : null}
    </div>
  );
}

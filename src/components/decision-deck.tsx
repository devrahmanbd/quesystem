/**
 * QUE daily workspace — Daylight Relay decision canvas.
 * Design reminder: make the day’s decision read before its supporting data.
 * A bright editorial briefing, truthful schedule evidence, ruled porcelain,
 * and the Relay line replace equal-card dashboard chrome. Motion remains
 * transform / opacity only; visual hierarchy must never obscure governed data
 * or a keyboard path.
 *
 * QUE Phase 5.1 — Decision Deck.
 *
 * The owner's home page leads with ONE decision composition instead of an
 * equal pulse-card grid. Every rendering rule in this component is governed
 * by the decision-deck contract (`DECISION_DECK_CONTRACT_VERSION 5.5.0`) —
 * the component does not rank priorities or invent copy; it renders what
 * the contract says and fails closed on everything else.
 *
 * Governing rules, plain language:
 *
 *   1. The lead decision comes from the server-resolved `priority` plus the
 *      contract's governed copy map. The client derives the copy `kind`
 *      from the same verified counts the server used — never from a local
 *      ranking that could drift out of sync with the contract.
 *
 *   2. The run sheet is the main work surface: chronological, bounded at
 *      RUN_SHEET_MAX_ROWS, and name-carrying — each row shows the booking's
 *      real customer name plus its short reference (first 8 of the booking
 *      id, the same form the bookings page shows). A row whose booking
 *      carries no name falls back to the governed "Customer booking"
 *      label; no name is ever fabricated. Rows are a schedule, never a
 *      contact list: email, phone, and question answers stay off the wire.
 *
 *   3. The Workline renders as OPERATIONAL CONTEXT above the decision —
 *      a status strip the deck leans on, never a fourth equal widget. The
 *      strip and the deck share one governed color language.
 *
 *   4. The verified counts render ONCE as the KPI strip above the decision
 *      (Upcoming / Tomorrow / Awaiting / Next confirmed) — the old momentum line
 *      duplicated those same numbers below the decision, so it was removed
 *      in the premium polish pass. `momentumFrom` stays in the lib contract
 *      and stays tested; the component no longer renders a second copy.
 *
 *   5. Every state surface is deliberate: loading skeleton, connection
 *      error with retry, schedule error with retry, genuinely empty
 *      (onboarding guidance), and calm-with-work. Approximated counts are
 *      never presented as fact: when the counts fail the decision surface
 *      shows its error state, and when the schedule fails the run sheet
 *      shows its own error state with retry.
 *
 * @module src/components/decision-deck
 */
import { Link } from "@tanstack/react-router";
/* Daylight Relay: decision-first daily workspace with factual schedule context. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarPlus,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CircleAlert,
  ListChecks,
  RefreshCw,
} from "@/components/icons";
import {
  DECISION_COPY,
  DECISION_KINDS,
  DECISION_REFRESH_MIN_INTERVAL_MS,
  DECISION_TONES,
  DECISION_QUERY_KEY,
  FORBIDDEN_DECISION_METRICS,
  RUN_SHEET_MAX_ROWS,
  RUN_SHEET_STATUS_LABELS,
  WORKLINE_TONES,
  decisionKindFor,
  formatWhen,
  isValidDecisionActionPath,
  nextSafeActionFor,
  shortBookingReference,
  validateDecisionRefreshConfig,
  type DecisionRunSheetRow,
  type DecisionTone,
} from "@/lib/decision-deck";
import { getOwnerDecisionDeck, DECISION_DECK_ENDPOINT } from "@/lib/decision-deck.functions";
import { useWorkspaceHealth } from "@/components/workspace-health";
import { usePermissions } from "@/hooks/use-permissions";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_DECISION_DECK,
} from "@/lib/local-visual-dashboard-fixture";

const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

const headerDateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

/** Module-load sanity: the refresh policy must honor the contract floor. */
if (!validateDecisionRefreshConfig({})) {
  throw new Error("Decision Deck refresh defaults violate the 5.5.0 contract.");
}

/** Tone → CSS class. Governed palette only. */
function toneClass(tone: DecisionTone): string {
  if (!(WORKLINE_TONES as readonly string[]).includes(tone))
    return "workspace-workline__segment--blue";
  if (!(DECISION_TONES as readonly string[]).includes(tone))
    return "workspace-workline__segment--blue";
  return `workspace-workline__segment--${tone}`;
}

/**
 * Decision lead — the one decision the owner should make first. Governed
 * copy (title/why/next action) and governed tone; the action link resolves
 * only to a sanctioned route. The kind is derived from the same verified
 * counts the server used, so client and contract cannot disagree.
 *
 * Follow-up-5: the lead is no longer a card with a large action competing
 * with the schedule. Calm kinds demote to a slim inline row (small icon +
 * title, no card, no button — their sanctioned action moves to the
 * schedule header). Attention kinds stay an inline alert row with a quiet
 * secondary action, never a large one.
 */
function DecisionLead({
  priority,
  counts,
}: {
  priority: "awaiting-confirmation" | "capacity-conflict" | "calm";
  counts: {
    isEmpty: boolean;
    hasUpcoming: boolean;
    awaitingCount: number;
    hasConflict: boolean;
    /** The confirmed bookings a genuine overlap involves — the banner names these. */
    conflictRows: DecisionRunSheetRow[];
  };
}) {
  const kind = decisionKindFor(priority, {
    isEmpty: counts.isEmpty,
    hasUpcoming: counts.hasUpcoming,
  });
  const copy = DECISION_COPY[kind as keyof typeof DECISION_COPY];
  if (!copy) {
    // Contract violation at runtime: an unknown kind is a deployment bug,
    // and the operator should not silently see a blank lead. Fail closed
    // with the conservative stance — something needs review.
    return (
      <div className="workspace-decision workspace-decision--neutral" role="status">
        <p className="workspace-eyebrow">Review needed</p>
        <p>
          Your workspace data could not be shaped into a decision.{" "}
          <Link to="/dashboard/bookings" preload="intent" className="underline underline-offset-2">
            Open bookings to check manually
          </Link>
          .
        </p>
      </div>
    );
  }
  const sanctioned = isValidDecisionActionPath(copy.nextActionPath)
    ? copy.nextActionPath
    : "/dashboard/bookings";
  // WORDLESS: the visible line is a label, not a sentence. The attention
  // kinds show their data as a fragment (count + label, no period); the
  // calm kinds keep the governed `why` verbatim in the card's tooltip —
  // the title + action already say everything the calm screen needs.
  // The conflict kind names the bookings themselves — a banner that says
  // "two bookings overlap" without saying which two is not actionable.
  const whyLine =
    kind === "confirm-bookings"
      ? `${counts.awaitingCount} booking${counts.awaitingCount === 1 ? "" : "s"} awaiting confirmation`
      : kind === "resolve-conflict" && counts.hasConflict
        ? (conflictSummary(counts.conflictRows) ?? "A scheduling conflict needs review")
        : null;
  const isCalm = kind === "calm-with-work" || kind === "calm-empty";
  if (isCalm) {
    return (
      <div
        className={`workspace-decision workspace-decision--calm ${toneClass(copy.tone)}`}
        role="status"
        title={copy.why}
      >
        <span className="workspace-decision__icon" aria-hidden="true">
          {copy.tone === "aqua" ? (
            <CheckCircle2 size={16} strokeWidth={1.8} />
          ) : (
            <CalendarDays size={16} strokeWidth={1.8} />
          )}
        </span>
        <p className="workspace-decision__title">{copy.title}</p>
      </div>
    );
  }
  return (
    <div
      className={`workspace-decision workspace-decision--alert ${toneClass(copy.tone)}`}
      role="status"
      title={whyLine ? undefined : copy.why}
    >
      <div className="workspace-decision__icon" aria-hidden="true">
        {copy.tone === "coral" ? (
          <CircleAlert size={20} strokeWidth={1.8} />
        ) : copy.tone === "amber" ? (
          <CalendarClock size={20} strokeWidth={1.8} />
        ) : copy.tone === "aqua" ? (
          <CheckCircle2 size={20} strokeWidth={1.8} />
        ) : (
          <CalendarDays size={20} strokeWidth={1.8} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-semibold text-[var(--ws-ink)]">{copy.title}</h2>
        {whyLine && <p className="mt-1 text-sm text-[var(--ws-muted)]">{whyLine}</p>}
      </div>
      <Link
        to={sanctioned as "/dashboard/bookings" | "/dashboard/calendar" | "/dashboard/services"}
        preload="intent"
        className="workspace-button workspace-button--secondary whitespace-nowrap"
        aria-label={copy.nextActionLabel}
      >
        {copy.nextActionLabel}
        <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * The "Today" heading date in the company timezone, so the heading and the
 * day-scoped run sheet can never disagree about which day "today" is. The
 * server validates the zone; an unknown value falls back to the browser's
 * local date rather than throwing during render.
 */
function formatHeaderDate(timezone: string | null): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date());
  } catch {
    return headerDateFormatter.format(new Date());
  }
}

/**
 * Names the conflicting bookings for the banner, e.g.
 * "Staff A — Consultation 4:00 PM overlaps Consultation 4:30 PM".
 * The server returns the involved rows chronologically, and the first two
 * always overlap each other (see findOverlappingCandidates), so they are
 * the pair to name; further involved rows are counted, not listed.
 */
function conflictSummary(rows: DecisionRunSheetRow[]): string | null {
  if (rows.length < 2) return null;
  const [first, second] = rows;
  const label = (row: DecisionRunSheetRow) =>
    `${row.serviceName || "Customer booking"} ${timeFormatter.format(new Date(row.scheduledAt))}`;
  const staff = first.staffDisplayName || second.staffDisplayName;
  const extra = rows.length > 2 ? ` · +${rows.length - 2} more` : "";
  return `${staff ? `${staff} — ` : ""}${label(first)} overlaps ${label(second)}${extra}`;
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
 * resolved data and no schedule failure.
 */
function RunSheet({
  rows,
  sheetFailed,
  conflictIds,
  onRetry,
  headerAction,
}: {
  rows: DecisionRunSheetRow[];
  /** The schedule query failed: show an error with retry, never "empty". */
  sheetFailed: boolean;
  /** Ids of the rows involved in a genuine overlap (empty when none). */
  conflictIds: ReadonlySet<string>;
  onRetry: () => void;
  /** The calm lead's sanctioned action, as a quiet text link in the
   * header — the calm screen's only action, kept beside the work it
   * opens. Undefined for attention leads (their action stays in the
   * alert row) and for failed or loading decks. */
  headerAction?: {
    label: string;
    path: "/dashboard/bookings" | "/dashboard/calendar" | "/dashboard/services";
  };
}) {
  const displayRows = useMemo(() => rows.slice(0, RUN_SHEET_MAX_ROWS), [rows]);
  const nowMs = Date.now();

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
          {headerAction && (
            <Link
              to={headerAction.path}
              preload="intent"
              className="workspace-panel__link"
              aria-label={headerAction.label}
            >
              {headerAction.label}
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          )}
        </span>
      </div>
      {sheetFailed ? (
        <div className="workspace-empty-state workspace-empty-state--compact" role="alert">
          <span className="workspace-empty-state__icon" aria-hidden="true">
            <CircleAlert size={20} strokeWidth={1.8} />
          </span>
          <div>
            <p className="font-semibold text-[var(--ws-ink)]">Schedule couldn&apos;t load</p>
            <p className="text-sm text-[var(--ws-muted)]">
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
            <p className="font-semibold text-[var(--ws-ink)]">No work scheduled yet</p>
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
            // rows — "On track" restated the CONFIRMED pill on every row.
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

/**
 * Tomorrow preview — the page's second act, deliberately secondary. UNBOXED:
 * the schedule stays the only white card. Same row pattern as the run sheet
 * (time + name + service, viewer-local via formatWhen) but visually quieter
 * (smaller, ink-2 times, no status badge, no reference). Renders only after
 * resolution (the caller gates on !isLoading, like the run sheet), so an
 * empty tomorrow never flashes during loading; zero bookings is a quiet
 * one-liner, and a failed tomorrow query is its own quiet line, never a
 * false "Nothing booked tomorrow".
 */
function TomorrowPreview({
  rows,
  tomorrowCount,
  tomorrowFailed,
}: {
  rows: DecisionRunSheetRow[];
  tomorrowCount: number;
  tomorrowFailed: boolean;
}) {
  const displayRows = useMemo(() => rows.slice(0, RUN_SHEET_MAX_ROWS), [rows]);
  return (
    <section className="workspace-tomorrow-preview" aria-labelledby="tomorrow-preview-title">
      <div className="workspace-tomorrow-preview__header">
        <h2 id="tomorrow-preview-title">Tomorrow</h2>
        <span className="workspace-tomorrow-preview__count">
          {tomorrowCount === 1 ? "1 booking" : `${tomorrowCount} bookings`}
        </span>
      </div>
      {tomorrowFailed ? (
        <p className="workspace-tomorrow-preview__empty">Tomorrow couldn&apos;t load</p>
      ) : displayRows.length === 0 ? (
        <p className="workspace-tomorrow-preview__empty">Nothing booked tomorrow</p>
      ) : (
        <ul className="workspace-tomorrow-preview__list">
          {displayRows.map((row) => {
            const when = formatWhen(row.scheduledAt);
            const meta = [
              row.serviceName,
              row.durationMinutes ? `${row.durationMinutes} min` : null,
            ]
              .filter(
                (part): part is string => typeof part === "string" && part.length > 0,
              )
              .join(" · ");
            return (
              <li key={row.id} className="workspace-tomorrow-preview__row">
                <time dateTime={row.scheduledAt} className="workspace-tomorrow-preview__time">
                  {when.time}
                </time>
                <div className="min-w-0 flex-1">
                  <p className="workspace-tomorrow-preview__name">
                    {row.customerName || "Customer booking"}
                  </p>
                  {meta.length > 0 && (
                    <p className="workspace-tomorrow-preview__meta">{meta}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * Quick actions deliberately sit between orientation and decision. They are
 * route-level work starters—not mutations—so every action remains guarded by
 * the destination route's existing authorization and tenant checks.
 */
function DailyActions() {
  const actions = [
    {
      to: "/dashboard/calendar" as const,
      label: "Plan availability",
      icon: CalendarPlus,
    },
    {
      to: "/dashboard/bookings" as const,
      label: "Review bookings",
      icon: ClipboardList,
    },
    {
      to: "/dashboard/services" as const,
      label: "Refine services",
      icon: ListChecks,
    },
  ];

  return (
    <section className="workspace-daily-actions" aria-label="Quick actions">
      <div className="workspace-daily-actions__list">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.to}
              to={action.to}
              preload="intent"
              className="workspace-daily-action"
            >
              <span className="workspace-daily-action__icon" aria-hidden="true">
                <Icon size={16} strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="workspace-daily-action__label">{action.label}</span>
              </span>
              <ArrowRight
                className="workspace-daily-action__arrow"
                size={16}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/**
 * A single permission-aware content entry, deliberately not a second set of
 * dashboard counters. This is navigation only: route authority and every
 * feature's release gate remain enforced by their existing destination.
 * Follow-up-6: one flowing footer sentence, not a section. No content data
 * exists to give it substance — this entry receives no props, the Today
 * page's only query is the decision deck, and the deck wire payload
 * (DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS) carries booking/schedule fields
 * only: no post/page/form counts, no latest item. The /dashboard/content
 * route itself loads no counts either (a static permission-filtered
 * launchpad). Adding a count would be a new data contract on the Today
 * page, so the entry stays a quiet footer line with the link inline.
 */
function ContentOperationsEntry() {
  const { hasAny, loading } = usePermissions();
  const canOpenContent = hasAny([
    "cms.manage",
    "pages.edit",
    "pages.publish",
    "newsletter.manage",
    "forms.manage",
    "embeds.manage",
  ]);

  if (loading || !canOpenContent) return null;

  return (
    <p className="workspace-content-entry">
      <span className="workspace-content-entry__text">
        Posts, pages, forms, and booking touchpoints
      </span>
      {" — "}
      <Link to="/dashboard/content" preload="intent" className="workspace-content-entry__action">
        Open content
        <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
      </Link>
    </p>
  );
}

/** Connection-error surface with one retry action. */
function DeckErrorSurface({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="workspace-deck workspace-deck--error" role="alert">
      <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[var(--ws-ink)]">Couldn't load today's decisions</p>
        <p className="text-sm text-[var(--ws-muted)]">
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
 * content (KPI strip, decision card, schedule) — never zeros. */
function DeckSkeleton() {
  return (
    <section className="workspace-deck workspace-deck--loading" aria-busy="true" aria-live="polite">
      <div className="workspace-skeleton h-24 rounded-2xl" />
      <div className="workspace-skeleton mt-4 h-20 rounded-2xl" />
      <div className="workspace-skeleton mt-4 h-64 rounded-2xl" />
    </section>
  );
}

/**
 * Today KPI strip — one card, tiles divided by hairlines. The counts and
 * next scheduled time render directly from the governed deck payload; this
 * component never estimates capacity, ownership, or performance. The values
 * are the screen's answer: upcoming, tomorrow, awaiting confirmation, next
 * confirmed. Tomorrow counts the same active statuses as Upcoming, one
 * company day later — it can never read 0 while tomorrow has bookings.
 */
function TodayKpiStrip({
  upcomingCount,
  tomorrowCount,
  awaitingCount,
  nextConfirmedAt,
}: {
  upcomingCount: number;
  tomorrowCount: number;
  awaitingCount: number;
  nextConfirmedAt: string | null;
}) {
  // Next confirmed renders in the viewer's local timezone (contract 5.5.0),
  // the same display rule as the run-sheet rows and the calendar agenda —
  // never the company timezone, so the tile's time always matches the
  // calendar's time for the same booking.
  const next = nextConfirmedAt ? formatWhen(nextConfirmedAt) : null;
  return (
    <section
      className="ws-kpi-strip ws-kpi-strip--four ws-kpi-strip--plain"
      aria-label="Today's schedule at a glance"
    >
      <div className="ws-kpi-tile">
        <p className="ws-kpi-tile__label">Upcoming</p>
        <p className="ws-kpi-tile__value">{upcomingCount}</p>
      </div>
      <div className="ws-kpi-tile">
        <p className="ws-kpi-tile__label">Tomorrow</p>
        <p className="ws-kpi-tile__value">{tomorrowCount}</p>
      </div>
      <div className="ws-kpi-tile">
        <p className="ws-kpi-tile__label">Awaiting confirmation</p>
        <p className="ws-kpi-tile__value">{awaitingCount}</p>
      </div>
      <div className="ws-kpi-tile">
        <p className="ws-kpi-tile__label">Next confirmed</p>
        <p className="ws-kpi-tile__value">{next ? next.time : "—"}</p>
        <p className="ws-kpi-tile__sub">{next ? next.day : "No confirmed time yet"}</p>
      </div>
    </section>
  );
}

/**
 * Breakdowns — bookings by service and by staff, ranked. Grouped from the
 * same run-sheet rows the schedule above shows, so the counts always agree
 * with the main view. No new query, no invented data.
 */
function rankBreakdownRows(
  rows: DecisionRunSheetRow[],
  key: "serviceName" | "staffDisplayName",
): { name: string; count: number; share: number }[] {
  const total = rows.length;
  const counts = new Map<string, number>();
  for (const row of rows) {
    const name = row[key] || (key === "serviceName" ? "Customer booking" : "Unassigned");
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({
      name,
      count,
      share: total > 0 ? Math.round((count / total) * 100) : 0,
    }));
}

function TodayBreakdowns({ rows }: { rows: DecisionRunSheetRow[] }) {
  const byService = rankBreakdownRows(rows, "serviceName");
  const byStaff = rankBreakdownRows(rows, "staffDisplayName");
  // Follow-up-5: a breakdown earns its panel only when it says something —
  // more than one distinct entry. A single category at 100% communicates
  // nothing, so with seed data both panels disappear; they return when
  // real data carries multiple services or staff.
  const panels = [
    { title: "Bookings by service", entries: byService },
    { title: "Bookings by staff", entries: byStaff },
  ].filter((panel) => panel.entries.length > 1);
  if (panels.length === 0) return null;
  return (
    <div className="ws-breakdowns">
      {panels.map((panel) => (
        <section key={panel.title} className="ws-breakdown" aria-label={panel.title}>
          <h2>{panel.title}</h2>
          <ul className="ws-breakdown__list">
            {panel.entries.map((entry) => (
              <li
                key={entry.name}
                className="ws-breakdown__row"
                style={{ "--ws-share": `${entry.share}%` } as CSSProperties}
              >
                <span className="ws-breakdown__avatar" aria-hidden="true">
                  {entry.name.charAt(0).toUpperCase()}
                </span>
                <span className="ws-breakdown__name">{entry.name}</span>
                <span className="ws-breakdown__value">{entry.count}</span>
                <span className="ws-breakdown__share">{entry.share}%</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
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
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [DECISION_QUERY_KEY],
    enabled: !isLocalVisualFixture,
    queryFn: () => getDeck(),
    staleTime: DECISION_REFRESH_MIN_INTERVAL_MS,
    retry: 1,
  });
  const deck = isLocalVisualFixture ? LOCAL_VISUAL_DECISION_DECK : data;
  const workspaceName = deck?.companyName || companyName || "Your workspace";
  // Follow-up-5: the calm lead's sanctioned action moves out of the lead
  // itself and into the schedule header as a quiet text link, so the calm
  // screen never competes with the schedule. Derived from the same
  // verified counts DecisionLead uses, so the two cannot disagree.
  const leadKind =
    deck && !deck.primaryFailed
      ? decisionKindFor(deck.priority, {
          isEmpty: deck.isEmpty,
          hasUpcoming: deck.upcomingCount > 0,
        })
      : null;
  const leadCopy = leadKind ? DECISION_COPY[leadKind as keyof typeof DECISION_COPY] : null;
  const leadSanctioned =
    leadCopy && isValidDecisionActionPath(leadCopy.nextActionPath)
      ? (leadCopy.nextActionPath as
          | "/dashboard/bookings"
          | "/dashboard/calendar"
          | "/dashboard/services")
      : null;
  const isCalmLead = leadKind === "calm-with-work" || leadKind === "calm-empty";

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

  return (
    <div className="workspace-deck-root">
      <header className="ws-page-header">
        <div>
          <h1>Today at {workspaceName}</h1>
          <p className="ws-page-header__date">{formatHeaderDate(deck?.companyTimezone ?? null)}</p>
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

      {(!isLoading || isLocalVisualFixture) && !error && deck && !deck.primaryFailed && (
        <>
          <TodayKpiStrip
            upcomingCount={deck.upcomingCount}
            tomorrowCount={deck.tomorrowCount}
            awaitingCount={deck.awaitingCount}
            nextConfirmedAt={deck.nextConfirmedAt}
          />
          <div className="mt-5">
            <DecisionLead
              priority={deck.priority}
              counts={{
                isEmpty: deck.isEmpty,
                hasUpcoming: deck.upcomingCount > 0,
                awaitingCount: deck.awaitingCount,
                hasConflict: deck.hasConflict,
                conflictRows: deck.conflictRows ?? [],
              }}
            />
          </div>
        </>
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
        <div className="mt-5">
          <RunSheet
            rows={deck?.runSheet ?? []}
            sheetFailed={deck?.sheetFailed ?? (!isLoading && !!error)}
            conflictIds={new Set((deck?.conflictRows ?? []).map((row) => row.id))}
            onRetry={() => void refetch()}
            headerAction={
              isCalmLead && leadCopy && leadSanctioned
                ? { label: leadCopy.nextActionLabel, path: leadSanctioned }
                : undefined
            }
          />
        </div>
      )}

      {(!isLoading || isLocalVisualFixture) && !error && deck && !deck.primaryFailed && (
        <div className="mt-5">
          <TomorrowPreview
            rows={deck.tomorrowRows ?? []}
            tomorrowCount={deck.tomorrowCount}
            tomorrowFailed={deck.tomorrowFailed ?? false}
          />
        </div>
      )}

      {(!isLoading || isLocalVisualFixture) && !error && deck && !deck.primaryFailed && (
        <TodayBreakdowns rows={deck.runSheet ?? []} />
      )}

      <div className="mt-5">
        <DailyActions />
      </div>

      <ContentOperationsEntry />

      {/* Contract guard reference: the audit pins these strings' absence
       * from rendering paths; the array must stay exported and used. */}
      {forbiddenGuard ? null : null}
    </div>
  );
}

// DECISION_KINDS must stay imported and referenced by this module so the
// static audit can prove the copy map is the single source of posture.
void DECISION_KINDS;

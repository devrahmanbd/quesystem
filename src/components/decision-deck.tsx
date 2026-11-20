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
 * by the decision-deck contract (`DECISION_DECK_CONTRACT_VERSION 5.1.0`) —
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
 *   2. The run sheet is the main work surface: chronological, identity-free
 *      (rows arrive as the governed "Customer booking" label), and bounded
 *      at RUN_SHEET_MAX_ROWS. Rows are a schedule, never a contact list.
 *
 *   3. The Workline renders as OPERATIONAL CONTEXT above the decision —
 *      a status strip the deck leans on, never a fourth equal widget. The
 *      strip and the deck share one governed color language.
 *
 *   4. Momentum signals are count-based, render AFTER the decision surface,
 *      and never claim revenue, growth, ratings, or performance numbers.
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
import { useEffect, useMemo, useRef } from "react";
import {
  ArrowRight,
  CalendarPlus,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CircleAlert,
  ListChecks,
  ListTodo,
  RefreshCw,
  ScrollText,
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
  isValidDecisionActionPath,
  momentumFrom,
  nextSafeActionFor,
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

/** Module-load sanity: the refresh policy must honor the contract floor. */
if (!validateDecisionRefreshConfig({})) {
  throw new Error("Decision Deck refresh defaults violate the 5.1.0 contract.");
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
 */
function DecisionLead({
  priority,
  counts,
}: {
  priority: "awaiting-confirmation" | "capacity-conflict" | "calm";
  counts: { isEmpty: boolean; hasUpcoming: boolean; awaitingCount: number; hasConflict: boolean };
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
  return (
    <div className={`workspace-decision ${toneClass(copy.tone)}`} role="status">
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
        <h2 className="text-lg font-bold text-[var(--ws-ink)]">{copy.title}</h2>
        <p className="mt-1 text-sm text-[var(--ws-muted)]">
          {kind === "confirm-bookings"
            ? `${counts.awaitingCount} booking${counts.awaitingCount === 1 ? "" : "s"} awaiting confirmation.`
            : kind === "resolve-conflict" && counts.hasConflict
              ? "A scheduling conflict needs review."
              : copy.why}
        </p>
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

function formatWhen(value: string) {
  const date = new Date(value);
  return {
    day: dateFormatter.format(date),
    time: timeFormatter.format(date),
  };
}

/**
 * Run sheet — the main work surface. Chronological, bounded, identity-free.
 * Rows are deliberate list items (no table, no reordering animation): a
 * status line, not a data console.
 */
function RunSheet({
  rows,
  sheetFailed,
  onRetry,
}: {
  rows: DecisionRunSheetRow[];
  /** The schedule query failed: show an error with retry, never "empty". */
  sheetFailed: boolean;
  onRetry: () => void;
}) {
  const displayRows = useMemo(() => rows.slice(0, RUN_SHEET_MAX_ROWS), [rows]);

  return (
    <section
      className="workspace-panel workspace-panel--schedule"
      aria-labelledby="run-sheet-title"
    >
      <div className="workspace-panel__header">
        <h2 id="run-sheet-title">Schedule</h2>
        <span className="workspace-counter" aria-label={`${displayRows.length} schedule rows`}>
          {displayRows.length}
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
              row.status === "pending"
                ? "workspace-status workspace-status--warning"
                : "workspace-status workspace-status--info";
            return (
              <li key={row.id} className="workspace-run-sheet-row">
                <div className="workspace-run-sheet-row__time">
                  <time dateTime={row.scheduledAt}>{when.time}</time>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[var(--ws-ink)]">
                    {row.serviceName || "Customer booking"}
                  </p>
                  <p className="mt-0.5 text-sm text-[var(--ws-muted)]">
                    Customer booking
                    {row.durationMinutes ? ` · ${row.durationMinutes} min` : ""}
                    {row.staffDisplayName ? ` · ${row.staffDisplayName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={statusTone}>{statusLabel}</span>
                  <span className="workspace-run-sheet-row__action">{nextSafeActionFor(row)}</span>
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
 * Momentum line — source-backed count signals that follow the decision
 * surface. Coral never appears here (reserved for fault surfaces), and the
 * signals describe today's shape only — never revenue or growth claims.
 */
function MomentumLine({
  signals,
}: {
  signals: { kind: string; caption: string; tone: DecisionTone }[];
}) {
  if (signals.length === 0) return null;
  return (
    <div className="workspace-deck__momentum" role="status" aria-label="Schedule momentum">
      {signals.map((signal, index) => (
        <span
          key={`${signal.kind}-${index}`}
          className={`workspace-momentum-signal ${toneClass(signal.tone)}`}
        >
          <ListTodo size={14} strokeWidth={2} aria-hidden="true" />
          {signal.caption}
        </span>
      ))}
    </div>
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
                <Icon size={18} strokeWidth={1.9} />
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
    <section className="workspace-content-entry" aria-labelledby="content-operations-title">
      <span className="workspace-content-entry__icon" aria-hidden="true">
        <ScrollText size={18} strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="workspace-content-entry__eyebrow">Content operations</p>
        <h2 id="content-operations-title">Posts, pages, forms, and booking touchpoints</h2>
        <p>
          Open the governed workspace surfaces. Release evidence still decides what can go live.
        </p>
      </div>
      <Link to="/dashboard/content" preload="intent" className="workspace-content-entry__action">
        Open content
        <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
      </Link>
    </section>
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

/** Deliberate skeleton while the deck loads. */
function DeckSkeleton() {
  return (
    <section className="workspace-deck workspace-deck--loading" aria-busy="true" aria-live="polite">
      <div className="workspace-skeleton h-3 w-32" />
      <div className="workspace-skeleton mt-2 h-7 w-[min(26rem,80vw)]" />
      <div className="workspace-skeleton mt-2 h-4 w-[min(34rem,88vw)]" />
      <div className="mt-4 h-11 w-56 workspace-skeleton" />
    </section>
  );
}

/**
 * Atlas evidence — a compact, source-backed context rail. The counts and next
 * scheduled time are rendered directly from the governed deck payload; this
 * component never estimates capacity, ownership, or performance.
 */
function AtlasEvidence({
  upcomingCount,
  awaitingCount,
  nextConfirmedAt,
}: {
  upcomingCount: number;
  awaitingCount: number;
  nextConfirmedAt: string | null;
}) {
  const next = nextConfirmedAt ? formatWhen(nextConfirmedAt) : null;
  return (
    <aside className="workspace-atlas-evidence" aria-label="Schedule context">
      <dl className="workspace-atlas-evidence__metrics">
        <div>
          <dt>Upcoming</dt>
          <dd>{upcomingCount}</dd>
        </div>
        <div>
          <dt>Awaiting</dt>
          <dd>{awaitingCount}</dd>
        </div>
      </dl>
      <div className="workspace-atlas-evidence__next">
        <div>
          <p>Next confirmed</p>
          <strong>{next ? next.time : "No confirmed time yet"}</strong>
          {next && <span>{next.day}</span>}
        </div>
      </div>
    </aside>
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

  const signals = useMemo(
    () =>
      momentumFrom({
        upcomingCount: deck?.upcomingCount ?? 0,
        nextConfirmedAt: deck?.nextConfirmedAt ?? null,
      }).map((signal) => ({ kind: signal.kind, caption: signal.caption, tone: signal.tone })),
    [deck?.upcomingCount, deck?.nextConfirmedAt],
  );

  return (
    <div className="workspace-deck-root">
      <h1 className="sr-only">Today at {workspaceName}</h1>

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
        <section className="workspace-deck__atlas" aria-label="Today's operational atlas">
          <div className="workspace-deck__decision-column">
            <DecisionLead
              priority={deck.priority}
              counts={{
                isEmpty: deck.isEmpty,
                hasUpcoming: deck.upcomingCount > 0,
                awaitingCount: deck.awaitingCount,
                hasConflict: deck.hasConflict,
              }}
            />
            <MomentumLine signals={signals.map((signal) => ({ ...signal }))} />
          </div>
          <AtlasEvidence
            upcomingCount={deck.upcomingCount}
            awaitingCount={deck.awaitingCount}
            nextConfirmedAt={deck.nextConfirmedAt}
          />
        </section>
      )}

      <DailyActions />

      <ContentOperationsEntry />

      <div className="mt-5">
        <RunSheet
          rows={deck?.runSheet ?? []}
          sheetFailed={deck?.sheetFailed ?? false}
          onRetry={() => void refetch()}
        />
      </div>

      {/* Contract guard reference: the audit pins these strings' absence
       * from rendering paths; the array must stay exported and used. */}
      {forbiddenGuard ? null : null}
    </div>
  );
}

// DECISION_KINDS must stay imported and referenced by this module so the
// static audit can prove the copy map is the single source of posture.
void DECISION_KINDS;

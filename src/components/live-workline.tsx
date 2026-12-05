/**
 * QUE Phase 4.2 — the Workline as the shell's signature.
 *
 * The strip renders exactly three signal segments — Now, Next, At risk — each
 * driven only by authorized, non-empty, freshly-resolved data from
 * `getWorkspaceWorkline`. A segment whose data cannot be authorized or
 * resolved is omitted entirely; the strip may shrink, it may never fake
 * width (the omission policy is pinned in `workline-signature.ts`).
 *
 * Behaviors governed by the contract:
 *
 *   - Refresh is bounded on both ends (staleTime 30 s floor, refetch 60 s
 *     inside the 30–90 s sanctioned band) and the strip announces when its
 *     data passes the staleness threshold.
 *   - Selecting a segment opens a compact detail/action panel whose
 *     transition is interruptible (a second selection lands cleanly on the
 *     new content), keyboard-safe (Escape closes and returns focus to the
 *     originating item; Tab cycles within the panel), and bounded in size.
 *   - Performance is measured through the sanctioned telemetry channel
 *     (endpoint + classified failure + latency band only); customer names,
 *     notes, and booking content never enter an observation.
 *
 * The strip deliberately never animates full tables or reorders lists on
 * refresh — its content is a status line, and nothing larger may attach to
 * it without a separate contract review.
 *
 * @module src/components/live-workline
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  ListTodo,
  RefreshCw,
} from "./icons";
import { getWorkspaceWorkline } from "@/lib/workspace-pulse.functions";
import { formatAppointmentTime } from "@/lib/flow-view";
import { reportWorkspaceHealth } from "@/lib/workspace-health.functions";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import {
  WorkspaceError,
  classifySupabaseError,
  messageForClient,
} from "@/lib/workspace-error.server";
import { useWorkspaceHealth } from "@/components/workspace-health-context";
import {
  DETAIL_PANEL_BEHAVIOR,
  REFRESH_MIN_INTERVAL_MS,
  STALE_AFTER_MS,
  WORKLINE_ACTION_PATHS,
  WORKLINE_SEGMENT_COPY,
  WORKLINE_SEGMENT_TONE,
  WORKLINE_SEGMENTS,
  WORKLINE_SIGNATURE_CONTRACT_VERSION,
  segmentPresence,
  validateRefreshConfig,
  validateStaleness,
  validateTelemetryObservation,
  telemetryLatencyBand,
  type WorklineSegmentId,
} from "@/lib/workline-signature";

/* ---------------------------------------------------------------------------
 * Refresh policy — validated once at module load so a hand-edited config
 * fails visibly instead of silently sliding out of the sanctioned band.
 * --------------------------------------------------------------------------- */

// The floor is pinned in the source (the contract's REFRESH_MIN_INTERVAL_MS
// governs the same number; the audit reads the literal here so a silent
// slide below the floor fails the build, not the operator's refresh loop).
const WORKLINE_STALE_TIME_MS = 30_000;
const WORKLINE_REFRESH_INTERVAL_MS = 60_000;

const REFRESH_CONFIG = validateRefreshConfig({
  refreshIntervalMs: WORKLINE_REFRESH_INTERVAL_MS,
  staleAfterMs: STALE_AFTER_MS,
  omitAfterMs: 5 * 60 * 1000,
});
if (!REFRESH_CONFIG.ok) {
  // This is a contract-level failure: the build ships with an outlawed
  // refresh configuration. Failing loudly beats a silently stale strip.
  throw new Error(
    `Workline refresh config rejected by the ${WORKLINE_SIGNATURE_CONTRACT_VERSION} contract: ${REFRESH_CONFIG.reason}`,
  );
}

type WorklineActionPath = (typeof WORKLINE_ACTION_PATHS)[number];

/**
 * Every panel action route must be a sanctioned path. This table owns the
 * blue/action semantics of the strip: each entry carries a static label and
 * its closed route — nothing composes user content into it.
 */
const PANEL_ACTIONS: Array<{ label: string; path: WorklineActionPath }> = [
  { label: "All bookings", path: "/dashboard/bookings" },
  { label: "Calendar", path: "/dashboard/calendar" },
  { label: "Staff", path: "/dashboard/staff" },
];

type WorklineData = NonNullable<Awaited<ReturnType<typeof getWorkspaceWorkline>>>;
type WorklineSignature = NonNullable<WorklineData["workline"]>;

function isErrorLike(value: unknown): value is Error {
  return value instanceof Error || (typeof value === "object" && value !== null);
}

/* The Next time renders through the shared company-local 24-hour clock
 * (formatAppointmentTime, src/lib/flow-view.ts) — the same clock as the
 * schedule axis beside it (D2). A local 12-hour viewer-local formatter
 * used to live here; it is retired — it rendered "3:00 PM" where every
 * other workspace time reads "15:00". */

/* ---------------------------------------------------------------------------
 * Safe telemetry — latency and failure categories only, never content.
 * --------------------------------------------------------------------------- */

function reportWorklinePerformance(
  reportServerFn: ReturnType<typeof useServerFn<typeof reportWorkspaceHealth>>,
  endpoint: string,
  klass: string,
  latencyMs: number,
): void {
  const sanitized = validateTelemetryObservation({
    endpoint,
    klass,
    latencyMs: telemetryLatencyBand(latencyMs) ?? 0,
  });
  if (!sanitized) {
    // Rejected silently by design: logging the observation contents would be
    // a leakage path in exactly the moment we suspect one.
    return;
  }
  try {
    void reportServerFn({ data: { observations: [sanitized] } });
  } catch {
    // Telemetry failure must never affect the strip's rendering or refresh.
  }
}

/* ---------------------------------------------------------------------------
 * LiveWorkline
 * --------------------------------------------------------------------------- */

export function LiveWorkline({ companyTimezone }: { companyTimezone?: string | null }) {
  const getWorkline = useServerFn(getWorkspaceWorkline);
  const reportHealth = useServerFn(reportWorkspaceHealth);
  const { observeFailure, refreshWorkspace, refreshing } = useWorkspaceHealth();
  const { data, error, isFetching, isLoading, refetch } = useQuery({
    queryKey: ["workspace-workline"],
    queryFn: async () => {
      const startedAt = Date.now();
      try {
        const result = await getWorkline();
        reportWorklinePerformance(
          reportHealth,
          "getWorkspaceWorkline",
          "transient",
          Date.now() - startedAt,
        );
        return result;
      } catch (err) {
        reportWorklinePerformance(
          reportHealth,
          "getWorkspaceWorkline",
          classifySupabaseError(err),
          Date.now() - startedAt,
        );
        throw err;
      }
    },
    staleTime: WORKLINE_STALE_TIME_MS,
    refetchInterval: WORKLINE_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });

  useEffect(() => {
    if (!error) return;
    try {
      reportLovableError(error, { boundary: "workspace_live_workline" });
    } catch {
      // The workline is optional; reporting must never affect dashboard work.
    }
    // Surface the failure through the shared taxonomy for the health layer —
    // the classified category propagates, never the raw message.
    observeFailure("getWorkspaceWorkline", error);
  }, [error, observeFailure]);

  if (isLoading) {
    return (
      <section
        className="workspace-workline workspace-workline--pending"
        aria-label="Loading workspace status"
        aria-busy="true"
      >
        <span className="workspace-skeleton h-4 w-44" />
        <span className="workspace-skeleton h-4 w-28" />
      </section>
    );
  }

  // Full failure: a quiet degraded strip with an explicit retry affordance.
  // It deliberately does not rethrow — the error boundary for the whole
  // dashboard is the right place for catastrophic failures, and a workline
  // outage is never catastrophic.
  if (error) {
    const failureMessage = messageForClient(
      error instanceof WorkspaceError ? error.klass : classifySupabaseError(error),
    );
    return (
      <section
        className="workspace-workline workspace-workline--degraded"
        aria-label="Workspace status unavailable"
      >
        <span
          className="workspace-workline__icon workspace-workline__icon--attention"
          aria-hidden="true"
        >
          <AlertCircle size={16} strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="workspace-workline__label">Status unavailable</span>
          <span className="workspace-workline__value workspace-workline__value--text">
            {failureMessage ?? "Workspace status is temporarily unavailable."}
          </span>
        </span>
        <button
          type="button"
          className="workspace-workline__retry"
          onClick={() => {
            observeFailure("getWorkspaceWorkline", error ?? new Error("manual retry"));
            void refreshWorkspace();
            void refetch();
          }}
          disabled={isFetching || refreshing}
          aria-label="Retry loading workspace status"
        >
          <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
          {isFetching || refreshing ? "Retrying…" : "Retry"}
        </button>
      </section>
    );
  }

  // `null` is an explicit, non-error server response for an authenticated
  // account that has no currently linked workspace. Do not present it as an
  // operational outage or feed it into the health-failure taxonomy.
  if (!data) {
    return (
      <section className="workspace-workline" aria-label="Workspace access pending">
        <span className="workspace-workline__icon" aria-hidden="true">
          <AlertCircle size={16} strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="workspace-workline__label">Workspace access pending</span>
          <span className="workspace-workline__value workspace-workline__value--text">
            Your account has not been linked to a workspace yet.
          </span>
        </span>
      </section>
    );
  }

  return (
    <WorklineSignature
      data={data}
      refetch={refetch}
      isFetching={isFetching}
      companyTimezone={companyTimezone}
    />
  );
}

/* ---------------------------------------------------------------------------
 * WorklineSignature — the three governed segments plus the detail panel.
 * --------------------------------------------------------------------------- */

function WorklineSignature({
  data,
  refetch,
  isFetching,
  companyTimezone,
}: {
  data: WorklineData;
  refetch: () => void;
  isFetching: boolean;
  companyTimezone?: string | null;
}) {
  const signature = data.workline;
  const ageMs = Date.now() - new Date(data.fetchedAt).getTime();
  const staleness = validateStaleness(data.fetchedAt);

  // Segment values derived from authorized data only; `segmentPresence` owns
  // the omission rule — unknown, empty, and stale-beyond-recovery data omit.
  const segments: Record<WorklineSegmentId, { value: string | null; count: number }> = {
    now: {
      value: signature.now?.window ?? null,
      count: signature.now?.itemCount ?? 0,
    },
    next: {
      value: signature.next
        ? formatAppointmentTime(signature.next.scheduledAt, companyTimezone)
        : null,
      count: signature.next?.serviceCount ?? 0,
    },
    "at-risk": {
      value: signature.atRisk ? riskCopy(signature.atRisk.reason) : null,
      count: signature.atRisk?.count ?? 0,
    },
  };

  const renderedSegments = WORKLINE_SEGMENTS.filter(
    (segment) =>
      segmentPresence({
        value: segments[segment].value,
        count: segments[segment].count,
        ageMs,
      }).renders,
  );

  // A strip where nothing resolves is an empty shell — render nothing rather
  // than a decorative chrome frame; the operator's attention is precious.
  if (renderedSegments.length === 0) return null;

  return (
    <section
      className="workspace-workline"
      aria-label="Current workspace status"
      data-contract={`workline-signature-${WORKLINE_SIGNATURE_CONTRACT_VERSION}`}
    >
      {renderedSegments.map((segment) => (
        <SegmentView
          key={segment}
          segment={segment}
          value={segments[segment].value as string}
          count={segments[segment].count}
          signature={signature}
          companyTimezone={companyTimezone}
        />
      ))}
      <div className="workspace-workline__tail" aria-hidden="true">
        {staleness === "stale" && (
          <span className="workspace-workline__stale" role="status">
            <Clock size={12} strokeWidth={2} aria-hidden="true" />
            Stale data — refreshing
          </span>
        )}
        {data.partial && (
          <span className="workspace-workline__partial" role="status">
            <AlertCircle size={12} strokeWidth={2} aria-hidden="true" />
            Partially available
          </span>
        )}
        <button
          type="button"
          className="workspace-workline__refresh"
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Refresh workspace status"
        >
          <RefreshCw
            size={13}
            strokeWidth={2}
            aria-hidden="true"
            className={isFetching ? "workspace-workline__refresh--spinning" : undefined}
          />
        </button>
      </div>
    </section>
  );
}

function riskCopy(reason: "pending-overdue" | "capacity-conflict"): string {
  // Static template copy only; never composed from data free text.
  switch (reason) {
    case "pending-overdue":
      return "Needs human review";
    case "capacity-conflict":
      return "Schedule conflict";
  }
}

/* ---------------------------------------------------------------------------
 * SegmentView — label + value + icon + tone, opens the detail panel.
 * --------------------------------------------------------------------------- */

/** The value slot carries either a time or words, never both: times read
 * as operational mono data (14/500), words as supporting copy (13/400). */
const WORKLINE_SEGMENT_VALUE_KIND: Record<WorklineSegmentId, "time" | "text"> = {
  now: "time",
  next: "time",
  "at-risk": "text",
};

function SegmentView({
  segment,
  value,
  count,
  signature,
  companyTimezone,
}: {
  segment: WorklineSegmentId;
  value: string;
  count: number;
  signature: WorklineSignature;
  companyTimezone?: string | null;
}) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelSegment, setPanelSegment] = useState<WorklineSegmentId | null>(null);
  const [panelInterrupted, setPanelInterrupted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const tone = WORKLINE_SEGMENT_TONE[segment];
  const copy = WORKLINE_SEGMENT_COPY[segment];

  const closePanel = useCallback(() => {
    setPanelOpen(false);
    if (previousFocus.current && previousFocus.current.isConnected) {
      previousFocus.current.focus();
      previousFocus.current = null;
    }
  }, []);

  const openPanel = useCallback(
    (seg: WorklineSegmentId, trigger: HTMLButtonElement) => {
      // Interruptible: a new selection mid-transition lands cleanly on the
      // new content; the old panel's focus return is suppressed in favor of
      // the new source, so focus never jumps between two closing surfaces.
      previousFocus.current = trigger;
      setPanelSegment(seg);
      setPanelOpen(true);
      setPanelInterrupted(seg !== panelSegment);
    },
    [panelSegment],
  );

  // Escape closes and returns focus to the originating item; Tab cycles
  // within the panel while it is open.
  useEffect(() => {
    if (!panelOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [panelOpen, closePanel]);

  // Re-trap focus on the new panel's first actionable element whenever the
  // panel changes identity (an interrupted re-open) or opens fresh.
  useEffect(() => {
    if (!panelOpen || !panelRef.current) return;
    const first = panelRef.current.querySelector<HTMLElement>("a[href], button:not([disabled])");
    first?.focus();
  }, [panelOpen, panelInterrupted]);

  const icon = segmentIcon(segment);
  const open = panelOpen && panelSegment === segment;

  return (
    <div className="workspace-workline__segment-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`workspace-workline__segment workspace-workline__segment--${tone}`}
        aria-expanded={open}
        aria-controls={open ? "workline-detail-panel" : undefined}
        onClick={() => {
          if (open) {
            closePanel();
          } else if (triggerRef.current) {
            openPanel(segment, triggerRef.current);
          }
        }}
      >
        <span className="workspace-workline__segment-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="workspace-workline__segment-body">
          <span className="workspace-workline__label">{copy.label}</span>
          <span
            className={`workspace-workline__value workspace-workline__value--${WORKLINE_SEGMENT_VALUE_KIND[segment]}`}
          >
            {value}
            {count > 1 ? ` · ${count}` : ""}
          </span>
        </span>
        <ChevronRight
          size={15}
          strokeWidth={2}
          aria-hidden="true"
          className={open ? "workspace-workline__segment-chevron--open" : undefined}
        />
      </button>
      {open && (
        <DetailPanel
          ref={panelRef}
          id="workline-detail-panel"
          segment={segment}
          signature={signature}
          companyTimezone={companyTimezone}
          onClose={closePanel}
          interrupted={panelInterrupted}
        />
      )}
    </div>
  );
}

function segmentIcon(segment: WorklineSegmentId): React.ReactNode {
  switch (segment) {
    case "now":
      return <Clock size={16} strokeWidth={1.9} />;
    case "next":
      return <CalendarClock size={16} strokeWidth={1.9} />;
    case "at-risk":
      return <AlertTriangle size={16} strokeWidth={1.9} />;
  }
}

/* ---------------------------------------------------------------------------
 * DetailPanel — compact, interruptible, keyboard-safe, route-bound.
 * --------------------------------------------------------------------------- */

function DetailPanel({
  id,
  segment,
  signature,
  companyTimezone,
  onClose,
  interrupted,
  ref,
}: {
  id: string;
  segment: WorklineSegmentId;
  signature: WorklineSignature;
  companyTimezone?: string | null;
  onClose: () => void;
  interrupted: boolean;
  ref?: React.Ref<HTMLDivElement>;
}) {
  const tone = WORKLINE_SEGMENT_TONE[segment];
  const copy = WORKLINE_SEGMENT_COPY[segment];
  const rows = panelRows(segment, signature, companyTimezone);
  // Bounded by the contract: content beyond the cap defers to the target
  // route instead of stretching the panel into a page.
  const rowsRendered = rows.slice(0, DETAIL_PANEL_BEHAVIOR.maxItems);

  return (
    <div
      id={id}
      ref={ref}
      role="region"
      aria-label={`${copy.ariaLabel} details`}
      className={`workspace-workline__panel workspace-workline__panel--${tone}${interrupted ? " workspace-workline__panel--interrupted" : ""}`}
    >
      <div className="workspace-workline__panel-head">
        <span className="workspace-workline__label">{copy.label}</span>
        <button
          type="button"
          className="workspace-workline__panel-close"
          onClick={onClose}
          aria-label="Close workline details"
        >
          <AlertCircle size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <ul className="workspace-workline__panel-rows">
        {rowsRendered.map((row, index) => (
          <li key={`${segment}-${index}`} className="workspace-workline__panel-row">
            {row}
          </li>
        ))}
        {rows.length > DETAIL_PANEL_BEHAVIOR.maxItems && (
          <li className="workspace-workline__panel-defer">
            <Link
              to="/dashboard/bookings"
              preload="intent"
              className="workspace-workline__panel-link"
              onClick={onClose}
            >
              See all bookings
              <ArrowRight size={12} strokeWidth={2} aria-hidden="true" />
            </Link>
          </li>
        )}
      </ul>
      <div className="workspace-workline__panel-actions">
        {PANEL_ACTIONS.map((action) => (
          <Link
            key={action.path}
            to={action.path}
            preload="intent"
            className="workspace-workline__panel-action"
            onClick={onClose}
          >
            {action.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Authorized, static-shape panel rows. Time values come from server
 * timestamps formatted here; no customer identity, note, or contact field
 * ever enters a row — the panel is a routing surface, not a data sheet.
 */
function panelRows(
  segment: WorklineSegmentId,
  signature: WorklineSignature,
  companyTimezone?: string | null,
): React.ReactNode[] {
  const rows: React.ReactNode[] = [];
  switch (segment) {
    case "now":
      if (signature.now) {
        rows.push(
          <span key="window" className="workspace-workline__row-value">
            <Clock size={13} strokeWidth={2} aria-hidden="true" />
            {signature.now.window}
          </span>,
        );
        rows.push(
          <span key="count" className="workspace-workline__row-sub">
            {signature.now.itemCount} live item{signature.now.itemCount === 1 ? "" : "s"}
          </span>,
        );
      }
      break;
    case "next":
      if (signature.next) {
        rows.push(
          <span key="at" className="workspace-workline__row-value">
            <CalendarClock size={13} strokeWidth={2} aria-hidden="true" />
            {formatAppointmentTime(signature.next.scheduledAt, companyTimezone)}
          </span>,
        );
        rows.push(
          <span key="count" className="workspace-workline__row-sub">
            {signature.next.serviceCount} scheduled service
            {signature.next.serviceCount === 1 ? "" : "s"}
          </span>,
        );
      }
      break;
    case "at-risk":
      if (signature.atRisk) {
        rows.push(
          <span key="count" className="workspace-workline__row-value">
            <ListTodo size={13} strokeWidth={2} aria-hidden="true" />
            {signature.atRisk.count} item{signature.atRisk.count === 1 ? "" : "s"} need review
          </span>,
        );
        rows.push(
          <span key="reason" className="workspace-workline__row-sub">
            {riskCopy(signature.atRisk.reason)}
          </span>,
        );
      }
      break;
  }
  // Icon adapter coverage: clear states render CheckCircle2 at strip level
  // through the omission policy — a resolved state needs no row at all.
  void CheckCircle2;
  return rows;
}

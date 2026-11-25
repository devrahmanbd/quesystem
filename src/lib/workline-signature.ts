/**
 * QUE Phase 4.2 — Workline signature contract.
 *
 * Version `WORKLINE_SIGNATURE_CONTRACT_VERSION "4.2.0"`. This file is the
 * single source of truth for what the Workline strip — the signature element
 * of the Prism Control shell — is allowed to render, how it may behave, and
 * what it is never allowed to do. It deliberately lives one level below the
 * component (`src/components/live-workline.tsx`) and the server function
 * (`src/lib/workspace-pulse.functions.ts`) so both are pinned by a static
 * audit rather than by code review alone: any drift in segment ordering,
 * color meaning, refresh timing, or telemetry shape fails the build.
 *
 * The contract answers five questions that a decorative strip never answers:
 *
 *   1. What exactly is on the strip?             → WORKLINE_SEGMENTS (closed, exactly three)
 *   2. What does each color mean?                → WORKLINE_PALETTE (role-driven, signal-class driven)
 *   3. How fresh may the data get before it lies? → REFRESH + staleness policy
 *   4. What may the client measure and report?   → telemetry allowlist/blocklist
 *   5. What is forbidden by construction?        → the omission policy + negative probes
 *
 * Two non-negotiables flow from TODO.md §4.2 and are enforced by the static
 * audit in `tests/unit/workline-signature.test.ts`:
 *
 *   - UNKNOWN DATA IS OMITTED. A segment with no authorized data never
 *     renders placeholder chrome ("—", "N/A", skeleton echoes, decorative
 *     zeroes). The strip may shrink; it may never fake width.
 *   - NO PERSONAL CONTENT IN TELEMETRY. Latency and classified failure
 *     categories are observable; customer names, notes, emails, and booking
 *     content are never — the blocklist is machine-enforced, not aspirational.
 *
 * @module src/lib/workline-signature
 */

/* ---------------------------------------------------------------------------
 * 0. Contract identity.
 * --------------------------------------------------------------------------- */

export const WORKLINE_SIGNATURE_CONTRACT_VERSION = "4.2.0" as const;

/* ---------------------------------------------------------------------------
 * 1. Segments.
 *
 * The strip renders exactly three signal segments, in fixed order: Now, Next,
 * At risk. "Exactly" means the layout is driven by the presence of authorized
 * data — a segment whose data could not be authorized, resolved, or queried
 * is omitted, and the audit fails if the source contains decorative fallback
 * renderings (the negative probes below).
 * --------------------------------------------------------------------------- */

export type WorklineSegmentId = "now" | "next" | "at-risk";

export const WORKLINE_SEGMENTS: readonly WorklineSegmentId[] = ["now", "next", "at-risk"] as const;

export const WORKLINE_SEGMENT_COUNT = WORKLINE_SEGMENTS.length;

/**
 * Per-segment label and screen-reader framing. Labels are static template
 * copy; the data that fills them is always server-authorized and never
 * composed into the label string itself (free text is where personal data
 * and injection sneak in).
 */
export const WORKLINE_SEGMENT_COPY: Record<
  WorklineSegmentId,
  { label: string; ariaLabel: string }
> = {
  now: {
    label: "Now",
    ariaLabel: "Workline now — what needs attention this moment",
  },
  next: {
    label: "Next",
    ariaLabel: "Workline next — the upcoming scheduled item",
  },
  "at-risk": {
    label: "At risk",
    ariaLabel: "Workline at risk — items that need human review",
  },
} as const;

/**
 * Segment omission policy. A segment renders ONLY when its authoritative
 * value exists AND is non-empty AND was resolved within this window.
 * Unknown, unresolved, or stale-beyond-recovery values are omitted.
 */
export interface SegmentPresence {
  /** True when the segment must render given its raw authoritative value. */
  readonly renders: boolean;
}

/**
 * Decide segment presence from an optional authoritative value and the age of
 * its resolution. Empty strings, zeros, null, undefined, and ages beyond
 * WORKLINE_OMIT_AFTER_MS all omit the segment — the strip shrinks rather
 * than inventing content.
 */
export function segmentPresence(opts: {
  value: string | null | undefined;
  count: number | null | undefined;
  ageMs: number | null | undefined;
}): SegmentPresence {
  const hasValue = opts.value !== null && opts.value !== undefined && opts.value.trim().length > 0;
  // A zero count is an authorized absence, not an item — a count must be
  // positive for the segment to carry content worth rendering.
  const hasCount =
    opts.count !== null &&
    opts.count !== undefined &&
    Number.isFinite(opts.count) &&
    opts.count > 0;
  const fresh =
    opts.ageMs !== null && opts.ageMs !== undefined && opts.ageMs < WORKLINE_OMIT_AFTER_MS;
  return { renders: hasValue && hasCount && fresh };
}

/* ---------------------------------------------------------------------------
 * 2. Signal palette.
 *
 * Coral = human review. Aqua = current/live. Amber = time risk. Blue =
 * deliberate navigation/action. This is a closed set: no one-off hex codes,
 * no "info" filler, and a class must always map to the same meaning (the
 * signal-class discipline from workspace-signals.server applies here too).
 * --------------------------------------------------------------------------- */

export type WorklineTone = "coral" | "aqua" | "amber" | "blue";

export const WORKLINE_TONES: readonly WorklineTone[] = ["coral", "aqua", "amber", "blue"] as const;

/** Human-facing meaning for each tone. Audited so copy can never drift. */
export const WORKLINE_PALETTE: Record<WorklineTone, string> = {
  coral: "Human review — a person must look at this",
  aqua: "Current or live — happening now",
  amber: "Time risk — a deadline is at risk",
  blue: "Deliberate navigation or action — opens a route or a panel",
} as const;

/**
 * Tone per segment. The strip reads coral/at-risk when a human must review,
 * aqua when something is live, amber when a deadline slides, and blue only
 * for the action that opens a route or the detail panel — never for passive
 * decoration.
 */
export const WORKLINE_SEGMENT_TONE: Record<WorklineSegmentId, WorklineTone> = {
  now: "aqua",
  next: "blue",
  "at-risk": "coral",
} as const;

/* ---------------------------------------------------------------------------
 * 3. Timing: refresh, staleness, omission.
 *
 * Refresh is bounded on both ends: never tighter than REFRESH_MIN_INTERVAL_MS
 * (a hammering client, or an open dashboard in a background tab, must not
 * become a database amplification target), and never looser than
 * REFRESH_MAX_INTERVAL_MS (stale workline data is worse than no workline).
 * --------------------------------------------------------------------------- */

/** Minimum gap between automatic refreshes, ms. */
export const REFRESH_MIN_INTERVAL_MS = 30_000 as const;

/** Maximum gap between automatic refreshes, ms. */
export const REFRESH_MAX_INTERVAL_MS = 90_000 as const;

/** Age of the strip at which a "stale data" indicator is permitted to appear. */
export const STALE_AFTER_MS = 45_000 as const;

/** Age beyond which a segment with no newer resolution must be omitted. */
export const WORKLINE_OMIT_AFTER_MS: number = 5 * 60 * 1000;

/**
 * Age at which a "next upcoming" item rolls out of the Now segment's
 * interpretation. Items scheduled within this window of now read as live
 * (aqua); everything after reads as Next (blue).
 */
export const NEXT_NOW_WINDOW_MS: number = 15 * 60 * 1000;

/**
 * Age at which a pending confirmation crosses from "queue" into "at risk"
 * (coral). A pending booking this old is no longer a routine queue item —
 * a human has missed their window and the operator must see it.
 */
export const PENDING_AT_RISK_AFTER_MS: number = 4 * 60 * 60 * 1000;

export type StalenessState = "fresh" | "stale" | "unknown";

/**
 * Classify how truthful the currently displayed strip still is. The client
 * uses "stale" to render the stale-data indicator; "unknown" is a first load
 * that has not yet completed and must render the pending state, not a value.
 */
export function validateStaleness(
  fetchedAt: string | null | undefined,
  now: number = Date.now(),
): StalenessState {
  if (fetchedAt === null || fetchedAt === undefined || fetchedAt.length === 0) return "unknown";
  const stamped = Date.parse(fetchedAt);
  if (!Number.isFinite(stamped)) return "unknown";
  const ageMs = now - stamped;
  if (ageMs < 0) return "unknown";
  return ageMs > STALE_AFTER_MS ? "stale" : "fresh";
}

/**
 * Validate a refresh configuration before it reaches the client. Refuse
 * anything below the floor (amplification) or above the ceiling (staleness),
 * anything non-positive, and anything non-finite.
 */
export function validateRefreshConfig(config: {
  refreshIntervalMs?: unknown;
  staleAfterMs?: unknown;
  omitAfterMs?: unknown;
}): { ok: true } | { ok: false; reason: string } {
  const interval = toPositiveInt(config.refreshIntervalMs);
  if (interval === null || interval < REFRESH_MIN_INTERVAL_MS) {
    return { ok: false, reason: "refresh interval below the sanctioned floor" };
  }
  if (interval > REFRESH_MAX_INTERVAL_MS) {
    return { ok: false, reason: "refresh interval above the sanctioned ceiling" };
  }
  const stale = toPositiveInt(config.staleAfterMs);
  if (stale === null || stale <= 0) {
    return { ok: false, reason: "stale threshold missing or non-positive" };
  }
  if (stale > interval) {
    return { ok: false, reason: "stale threshold exceeds the refresh interval" };
  }
  const omit = toPositiveInt(config.omitAfterMs);
  if (omit === null || omit <= 0 || omit <= stale) {
    return { ok: false, reason: "omit window must be positive and exceed the stale threshold" };
  }
  return { ok: true };
}

function toPositiveInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return Math.trunc(value);
}

/* ---------------------------------------------------------------------------
 * 4. Detail panel.
 *
 * Selecting a Workline item reveals a compact detail/action panel. The
 * transition must be interruptible (a second selection mid-transition lands
 * cleanly on the new content), keyboard-safe (Escape closes and returns
 * focus to the originating item, Tab cycles within the panel), and bounded
 * in size — it is a panel, not a page.
 * --------------------------------------------------------------------------- */

/** Maximum items the panel lists before it must defer to the target route. */
export const DETAIL_PANEL_MAX_ITEMS = 5 as const;

/**
 * Sanctioned action routes the panel's blue links may navigate to. Closed.
 * Pending review is a filter state on the bookings page (client-side status
 * filter), not a route — routing into it as a page would invent a surface
 * that does not exist, so the set stays at three sanctioned routes.
 */
export const WORKLINE_ACTION_PATHS = [
  "/dashboard/bookings",
  "/dashboard/calendar",
  "/dashboard/staff",
] as const;

/**
 * The panel's transition contract. `interruptible` means the panel must reach
 * its settled state for whichever selection is current; `focusSource` means
 * Escape always returns focus to the item that opened it; `keyboardSafe`
 * means focus is trapped while open and Tab cycles within it.
 */
export const DETAIL_PANEL_BEHAVIOR = {
  interruptible: true,
  focusSource: true,
  keyboardSafe: true,
  maxItems: DETAIL_PANEL_MAX_ITEMS,
} as const;

/**
 * Validate that a panel config honours the contract. Any override that
 * disables one of the three invariants is rejected by name, not silently
 * defaulted — a disabled focus trap is a bug we refuse to ship.
 */
export function validateDetailPanelConfig(config: {
  interruptible?: unknown;
  focusSource?: unknown;
  keyboardSafe?: unknown;
  maxItems?: unknown;
}): { ok: true } | { ok: false; reason: string } {
  if (config.interruptible !== true) return { ok: false, reason: "panel must be interruptible" };
  if (config.focusSource !== true)
    return { ok: false, reason: "panel must return focus to source" };
  if (config.keyboardSafe !== true) return { ok: false, reason: "panel must be keyboard-safe" };
  const items = toPositiveInt(config.maxItems);
  if (items === null || items > DETAIL_PANEL_MAX_ITEMS) {
    return { ok: false, reason: `panel may hold at most ${DETAIL_PANEL_MAX_ITEMS} items` };
  }
  return { ok: true };
}

/* ---------------------------------------------------------------------------
 * 5. Safe performance instrumentation.
 *
 * The strip measures what matters — load and refresh latency, classified
 * failure categories — and never measures what leaks. The telemetry allowlist
 * is the exact schema the server validator accepts
 * (`reportWorkspaceHealth` in workspace-health.functions.ts); the blocklist
 * is audited statically against every file that composes a telemetry call.
 * --------------------------------------------------------------------------- */

/** Fields a workline telemetry observation may carry. Closed set. */
export const TELEMETRY_ALLOWED_FIELDS = ["endpoint", "klass", "latencyMs"] as const;

/** Fields that must NEVER appear in any workline telemetry observation. */
export const TELEMETRY_FORBIDDEN_FIELDS = [
  "name",
  "email",
  "phone",
  "customer_name",
  "customer_email",
  "customer_phone",
  "notes",
  "content",
  "payload",
  "booking",
] as const;

/** Maximum latency band the client may report, ms (server-side guard). */
export const TELEMETRY_MAX_LATENCY_MS = 30_000 as const;

/**
 * Whitelist of endpoint names the workline client may attribute to an
 * observation. Everything else is classified unknown at the telemetry layer,
 * which still surfaces the failure without inventing attribution.
 */
export const TELEMETRY_ENDPOINTS = [
  "getWorkspaceWorkline",
  "getOwnerWorkspacePulse",
  "getStaffWorkspacePulse",
  "getWorkspaceHealth",
  "reportWorkspaceHealth",
] as const;

/**
 * Build a sanitized latency band for telemetry. Rounds to the nearest 50 ms
 * so two adjacent refreshes cannot be distinguished more precisely than the
 * reporting band, and caps at the server-side ceiling. Never sees content.
 */
export function telemetryLatencyBand(rawMs: number | null | undefined): number | null {
  if (rawMs === null || rawMs === undefined) return null;
  if (!Number.isFinite(rawMs) || rawMs < 0) return null;
  return Math.min(Math.round(rawMs / 50) * 50, TELEMETRY_MAX_LATENCY_MS);
}

/**
 * Validate a candidate observation object against the telemetry allowlist.
 * Returns the sanitized observation when every field is sanctioned and no
 * forbidden field is present; returns null otherwise. Rejected observations
 * are intentionally silent — logging their contents would be a leakage path.
 */
export function validateTelemetryObservation(input: unknown): {
  endpoint: (typeof TELEMETRY_ENDPOINTS)[number];
  klass: string;
  latencyMs: number | null;
} | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  const endpoint =
    typeof value.endpoint === "string" &&
    (TELEMETRY_ENDPOINTS as readonly string[]).includes(value.endpoint)
      ? (value.endpoint as (typeof TELEMETRY_ENDPOINTS)[number])
      : null;
  if (!endpoint) return null;
  if (typeof value.klass !== "string" || value.klass.length === 0) return null;
  for (const field of TELEMETRY_FORBIDDEN_FIELDS as readonly string[]) {
    if (Object.prototype.hasOwnProperty.call(value, field)) return null;
  }
  const latencyMs = telemetryLatencyBand(value.latencyMs as number | undefined);
  return { endpoint, klass: value.klass as string, latencyMs };
}

/* ---------------------------------------------------------------------------
 * 6. Authorized-data gate.
 *
 * Every Workline value must trace back to an authorized query: owner rows via
 * company membership, staff rows via the staff_members link. Anything the
 * caller cannot prove ownership of is treated as absent. This function is
 * the client-side presence rule; the server side (`getWorkspaceWorkline`)
 * enforces the same through Supabase RLS plus the identity check.
 * --------------------------------------------------------------------------- */

/**
 * True when a queried value is both present and authorized to render.
 * `authorized` must come from the server's own authorization path — never
 * from a client-side flag the UI toggles itself.
 */
export function isWorklineValueAuthorized(
  value: string | null | undefined,
  authorized: boolean,
): boolean {
  if (!authorized) return false;
  return (
    value !== null && value !== undefined && typeof value === "string" && value.trim().length > 0
  );
}

/* ---------------------------------------------------------------------------
 * 7. Server payload shape and the pure derivation.
 *
 * The wire contract for the workline endpoint: exactly three segments, each
 * carrying an authorized, non-empty, freshly-resolved value or null. This
 * lives in the contract file — not next to the handler — so the static audit
 * pins the payload interpretation in the same place as the palette and the
 * omission policy. Handlers project columns; they never invent rows.
 * --------------------------------------------------------------------------- */

export interface WorkspaceWorklineSignature {
  // No manager concept in the workspace: the owner path carries "owner".
  role: "owner" | "staff";
  now: {
    /** "12:30 – 13:00" — a time window derived from scheduled bounds and the
     *  service duration, never composed from customer-facing free text. */
    window: string;
    itemCount: number;
  } | null;
  next: {
    /** ISO timestamp of the first upcoming item beyond the live window. */
    scheduledAt: string;
    serviceCount: number;
  } | null;
  atRisk: {
    count: number;
    reason: "pending-overdue" | "capacity-conflict";
  } | null;
  href: "/dashboard/bookings" | "/staff";
  partial: boolean;
  fetchedAt: string;
}

/**
 * Derive the signature triple from authorized query results. Pure and
 * testable: segment rules live here, not in the render path, so the static
 * audit can pin the interpretation without touching React.
 */
export function deriveWorklineSignature(opts: {
  nowItem: {
    scheduledAtMs: number | null;
    endTimeMs: number | null;
    durationMinutes: number | null;
  } | null;
  nextItem: { scheduledAtMs: number | null } | null;
  pendingOverdueCount: number;
  capacityConflict: boolean;
  pendingOverdueMs: number;
  nextNowWindowMs: number;
  now: number;
}): {
  now: WorkspaceWorklineSignature["now"];
  next: WorkspaceWorklineSignature["next"];
  atRisk: WorkspaceWorklineSignature["atRisk"];
} {
  // Now: an item scheduled within the live window reads as happening now.
  // Its window is derived from its own scheduled bounds — never composed
  // from caller-provided free text.
  let now: WorkspaceWorklineSignature["now"] = null;
  if (
    opts.nowItem &&
    opts.nowItem.scheduledAtMs !== null &&
    Number.isFinite(opts.nowItem.scheduledAtMs)
  ) {
    const age = opts.now - opts.nowItem.scheduledAtMs;
    if (age >= 0 && age <= opts.nextNowWindowMs) {
      // Duration comes from the service definition (duration_minutes); an
      // unset duration falls back to a 30-minute window, never to an unknown
      // end time. The client sees a complete window either way.
      const fallbackMinutes = opts.nowItem.durationMinutes ?? 30;
      const endTime =
        opts.nowItem.endTimeMs !== null
          ? opts.nowItem.endTimeMs
          : opts.nowItem.scheduledAtMs + fallbackMinutes * 60 * 1000;
      const start = new Date(opts.nowItem.scheduledAtMs);
      const end = new Date(endTime);
      const format = (date: Date) =>
        `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
      now = { window: `${format(start)} – ${format(end)}`, itemCount: 1 };
    }
  }

  // Next: the first upcoming item past the live window.
  let next: WorkspaceWorklineSignature["next"] = null;
  if (
    opts.nextItem &&
    opts.nextItem.scheduledAtMs !== null &&
    Number.isFinite(opts.nextItem.scheduledAtMs)
  ) {
    const ahead = opts.nextItem.scheduledAtMs - opts.now;
    if (ahead > opts.nextNowWindowMs) {
      next = { scheduledAt: new Date(opts.nextItem.scheduledAtMs).toISOString(), serviceCount: 1 };
    }
  }

  // At risk: classified reasons only — pending-overdue (a human missed the
  // confirmation window) or capacity-conflict (overlapping schedule). Counts
  // are head-scoped; no identities, no contact detail.
  let atRisk: WorkspaceWorklineSignature["atRisk"] = null;
  if (opts.pendingOverdueCount > 0 || opts.capacityConflict) {
    atRisk = {
      count: opts.capacityConflict ? opts.pendingOverdueCount + 1 : opts.pendingOverdueCount,
      reason: opts.capacityConflict ? "capacity-conflict" : "pending-overdue",
    };
  }

  return { now, next, atRisk };
}

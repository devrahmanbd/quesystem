/**
 * QUE Phase 8 — Accessibility and trust quality gates: the versioned contract.
 *
 * Section 8 of the TODO ("Accessibility and Trust Quality Gates") is a
 * verification table, and this module turns every row of that table into a
 * closed, machine-checkable contract. The same rule that governs every other
 * section release applies here: if the token is not in the allowlist, the
 * build fails — and if the build fails, the audit says so in one place, not
 * scattered across six reviewers' opinions.
 *
 * This module pins:
 *   1. KEYBOARD_SURFACES               — the closed eight-surface keyboard
 *                                          checklist from TODO §8 (rail, mobile
 *                                          sheet, menu, context switcher,
 *                                          filters, date controls, inbox
 *                                          actions, deletion confirmation,
 *                                          route recovery), as typed tokens.
 *   2. FOCUS_GUARD_POLICY              — what a focus guard must do after a
 *                                          dismiss (return to the trigger,
 *                                          announced once), and the tokens the
 *                                          live-announcer region carries.
 *   3. REDUCED_MOTION_POLICY           — the closed motion token set the
 *                                          reduced-motion CSS block must
 *                                          nullify, plus the workspace
 *                                          data-motion values.
 *   4. FORM_INTEGRITY_POLICY           — visible labels, inline validation,
 *                                          input help, destructive
 *                                          confirmation, busy states, and
 *                                          safe recovery tokens.
 *   5. STATE_REDUNDANCY_POLICY         — every semantic state carries at
 *                                          least two of {text, icon, shape}
 *                                          so color is never the only signal.
 *   6. CONTRAST_POLICY                 — AA floors for normal and large text
 *                                          in light and dark contexts, with a
 *                                          computed-contrast validator over
 *                                          the token color table.
 *   7. DATA_SAFETY_CONTRACT            — what may never reach public
 *                                          screenshots, telemetry, query
 *                                          keys, error messages, analytics,
 *                                          or visual fixtures, and the
 *                                          non-production markers that make
 *                                          synthetic data explicitly
 *                                          distinguishable from live data.
 *
 * @module src/lib/accessibility-trust
 */

// ---------------------------------------------------------------------------
// 0. Contract identity
// ---------------------------------------------------------------------------
export const ACCESSIBILITY_TRUST_CONTRACT_VERSION = "8.0.0";

// ---------------------------------------------------------------------------
// 1. Closed keyboard surface registry (TODO §8 "Keyboard" row, verbatim)
// ---------------------------------------------------------------------------
export type KeyboardSurface =
  | "rail"
  | "mobileSheet"
  | "menu"
  | "contextSwitcher"
  | "filters"
  | "dateControls"
  | "inboxActions"
  | "deletionConfirmation"
  | "routeRecovery";

export const KEYBOARD_SURFACES: ReadonlyArray<KeyboardSurface> = [
  "rail",
  "mobileSheet",
  "menu",
  "contextSwitcher",
  "filters",
  "dateControls",
  "inboxActions",
  "deletionConfirmation",
  "routeRecovery",
] as const;

export const KEYBOARD_SURFACE_LABELS: Record<KeyboardSurface, string> = {
  rail: "Workspace rail navigation",
  mobileSheet: "Mobile sheet dialog",
  menu: "Workspace menu",
  contextSwitcher: "Persona/context switcher",
  filters: "List filters",
  dateControls: "Date and time controls",
  inboxActions: "Inbox message actions",
  deletionConfirmation: "Destructive delete confirmation",
  routeRecovery: "Route-level error recovery",
};

export function isKeyboardSurface(token: string): token is KeyboardSurface {
  return KEYBOARD_SURFACES.includes(token as KeyboardSurface);
}

// ---------------------------------------------------------------------------
// 2. Focus guard and live announcement policy
// ---------------------------------------------------------------------------
export interface FocusGuardPolicy {
  /** A guard must always name the trigger it returns focus to. */
  returnsFocusToTrigger: true;
  /** The return happens after the panel is removed from the DOM. */
  returnsAfterDismiss: true;
  /** Focus must never be stolen while the user is actively typing. */
  respectsActiveElement: true;
}
export const FOCUS_GUARD_POLICY: FocusGuardPolicy = {
  returnsFocusToTrigger: true,
  returnsAfterDismiss: true,
  respectsActiveElement: true,
};

/** The single live region that carries non-repetitive status updates. */
export const WORKSPACE_LIVE_REGION_SELECTOR = '[data-live-region="workspace-status"]';

/**
 * Coalesce windows in milliseconds. Announcements issued within this window
 * of the previous announcement with the same payload are dropped so screen
 * readers never repeat the same line back-to-back (TODO §8 "Screen readers"
 * row: meaningful and not repetitive).
 */
export const LIVE_ANNOUNCER_COALESCE_MS = 400;

export type LiveRegionRole = "status" | "alert";
export const LIVE_REGION_ROLES: ReadonlyArray<LiveRegionRole> = ["status", "alert"] as const;
export function isLiveRegionRole(token: string): token is LiveRegionRole {
  return LIVE_REGION_ROLES.includes(token as LiveRegionRole);
}

// ---------------------------------------------------------------------------
// 3. Reduced-motion policy (TODO §8 "Motion" row)
// ---------------------------------------------------------------------------
/**
 * The motion tokens the reduced-motion block must nullify. `workspace-spin`
 * and `workspace-workline-spin` are functional (a live condition indicator
 * and a busy indicator respectively) and are intentionally NOT nullified:
 * removing them would remove meaning, which violates the same row of §8.
 * Everything decorative is closed here.
 */
export type ReducedMotionToken =
  | "workspace-route-enter"
  | "workspace-aurora-drift"
  | "workspace-panel-enter"
  | "workspace-context-enter"
  | "workspace-orient-in"
  | "workspace-settle-fade"
  | "ws-exception-entrance"
  | "ws-status-pulse"
  | "workspace-shimmer"
  | "workspace-stale-pulse";

export const REDUCED_MOTION_TOKENS: ReadonlyArray<ReducedMotionToken> = [
  "workspace-route-enter",
  "workspace-aurora-drift",
  "workspace-panel-enter",
  "workspace-context-enter",
  "workspace-orient-in",
  "workspace-settle-fade",
  "ws-exception-entrance",
  "ws-status-pulse",
  "workspace-shimmer",
  "workspace-stale-pulse",
] as const;

/**
 * The motion tokens that remain LEGITIMATE under reduced motion because they
 * carry information, not decoration. The reduced-motion audit asserts these
 * survive; everything in REDUCED_MOTION_TOKENS must be nullified.
 */
export const KEPT_UNDER_REDUCED_MOTION: ReadonlyArray<string> = [
  "workspace-spin",
  "workspace-workline-spin",
] as const;

export type MotionMode = "reduced" | "standard";
export const MOTION_MODES: ReadonlyArray<MotionMode> = ["reduced", "standard"] as const;

/** The workspace data attribute values that expose motion preference. */
export const WORKSPACE_MOTION_ATTR = "data-motion";
export const WORKSPACE_MOTION_REduced_VALUE = "reduced" as const;

export function isReducedMotionToken(token: string): token is ReducedMotionToken {
  return REDUCED_MOTION_TOKENS.includes(token as ReducedMotionToken);
}

// ---------------------------------------------------------------------------
// 4. Form integrity policy (TODO §8 "Forms" row)
// ---------------------------------------------------------------------------
export type FormIntegrityToken =
  | "visibleLabel"
  | "inlineValidation"
  | "inputHelp"
  | "destructiveConfirmation"
  | "busyState"
  | "safeRecovery";

export const FORM_INTEGRITY_TOKENS: ReadonlyArray<FormIntegrityToken> = [
  "visibleLabel",
  "inlineValidation",
  "inputHelp",
  "destructiveConfirmation",
  "busyState",
  "safeRecovery",
] as const;

export function isFormIntegrityToken(token: string): token is FormIntegrityToken {
  return FORM_INTEGRITY_TOKENS.includes(token as FormIntegrityToken);
}

/**
 * The ARIA tokens a busy (pending-mutation) surface must carry. aria-busy
 * marks the whole region; the aria-live region inside it carries the
 * result line, never both at once on the same element.
 */
export interface BusyStateContract {
  /** The pending region must mark itself busy. */
  regionDeclaresBusy: true;
  /** The success/failure line lands in a live region, once. */
  resultInLiveRegion: true;
  /** A pending destructive action can still be cancelled. */
  cancellableWhileBusy: true;
}
export const BUSY_STATE_CONTRACT: BusyStateContract = {
  regionDeclaresBusy: true,
  resultInLiveRegion: true,
  cancellableWhileBusy: true,
};

// ---------------------------------------------------------------------------
// 5. State redundancy policy (TODO §8 "Color" row)
// ---------------------------------------------------------------------------
export type RedundancyChannel = "text" | "icon" | "shape";
export const REDUNDANCY_CHANNELS: ReadonlyArray<RedundancyChannel> = [
  "text",
  "icon",
  "shape",
] as const;

/**
 * Every semantic state in the workspace must render through at least
 * MIN_REDUNDANCY_CHANNELS channels, so a user who cannot distinguish the
 * color still reads the state. Color alone is never a signal.
 */
export const MIN_REDUNDANCY_CHANNELS = 2;

export interface SemanticStateRedundancy {
  state: string;
  channels: ReadonlyArray<RedundancyChannel>;
}

export function validateRedundancy(states: ReadonlyArray<SemanticStateRedundancy>): void {
  for (const entry of states) {
    const channelCount = entry.channels.filter((ch) => REDUNDANCY_CHANNELS.includes(ch)).length;
    if (channelCount < MIN_REDUNDANCY_CHANNELS) {
      throw new Error(
        `Redundancy violation: state "${entry.state}" declares ${channelCount} channel(s) — at least ${MIN_REDUNDANCY_CHANNELS} of {${REDUNDANCY_CHANNELS.join(", ")}} are required so semantic states are never color-only.`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Contrast policy (TODO §8 "Color" row — AA floors)
// ---------------------------------------------------------------------------
export interface ContrastFloor {
  /** AA for normal text (<18px or <14px bold). */
  normalText: number;
  /** AA for large text. */
  largeText: number;
}
export const CONTRAST_FLOOR_AA: ContrastFloor = { normalText: 4.5, largeText: 3 };
export const CONTRAST_FLOOR_AAA: ContrastFloor = { normalText: 7, largeText: 4.5 };

export type ContrastContext = "light" | "dark" | "selected" | "disabled" | "highContrast";
export const CONTRAST_CONTEXTS: ReadonlyArray<ContrastContext> = [
  "light",
  "dark",
  "selected",
  "disabled",
  "highContrast",
] as const;

/** A foreground/background pairing for one semantic role in one context. */
export interface ContrastPairing {
  role: string;
  context: ContrastContext;
  /** Hex string, with or without a leading #. */
  foregroundHex: string;
  backgroundHex: string;
  /** "normal" for body text sizes, "large" for headings/labels ≥18px or 14px bold. */
  size: "normal" | "large";
}

/**
 * Relative luminance per WCAG 2.1 §1.4.3 — the sRGB coefficients the
 * specification actually defines.
 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * WCAG 2.1 contrast ratio between two sRGB hex colors.
 */
export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  if (!/^([0-9a-fA-F]{6})$/.test(full)) {
    throw new Error(`Invalid hex color: "${hex}" — contract pairs must be 3 or 6 digit hex.`);
  }
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

/**
 * True when `foregroundHex` on `backgroundHex` clears the AA floor for the
 * pairing's text size. One number, one rule — the audit is the floor, not a
 * mood.
 */
export function passesContrastFloor(pairing: ContrastPairing, floor: ContrastFloor): boolean {
  const required = pairing.size === "large" ? floor.largeText : floor.normalText;
  return contrastRatio(pairing.foregroundHex, pairing.backgroundHex) >= required;
}

export function validateContrastTable(
  table: ReadonlyArray<ContrastPairing>,
  floor: ContrastFloor = CONTRAST_FLOOR_AA,
): ReadonlyArray<string> {
  const failures: string[] = [];
  for (const pairing of table) {
    if (!CONTRAST_CONTEXTS.includes(pairing.context)) {
      failures.push(
        `Contrast table contains an unapproved context "${pairing.context}" for role "${pairing.role}" — CONTRAST_CONTEXTS is a closed set.`,
      );
      continue;
    }
    if (!passesContrastFloor(pairing, floor)) {
      const ratio = contrastRatio(pairing.foregroundHex, pairing.backgroundHex).toFixed(2);
      const required = pairing.size === "large" ? floor.largeText : floor.normalText;
      failures.push(
        `Contrast failure: role "${pairing.role}" (${pairing.context}, ${pairing.size}) measures ${ratio}:1 against the ${required}:1 AA floor.`,
      );
    }
  }
  return failures;
}

// ---------------------------------------------------------------------------
// 7. Data safety contract (TODO §8 "Data safety" row)
// ---------------------------------------------------------------------------
/**
 * Keys and patterns that must never appear in public screenshots, telemetry,
 * query keys, error messages, analytics payloads, or visual fixtures. The
 * audit fails the build when any report or fixture carries a forbidden key.
 */
export type ForbiddenDataKey =
  | "email"
  | "name"
  | "phone"
  | "address"
  | "bookingCustomerIdentity"
  | "authToken"
  | "supabaseKey"
  | "serviceRoleKey";

export const FORBIDDEN_DATA_KEYS: ReadonlyArray<ForbiddenDataKey> = [
  "email",
  "name",
  "phone",
  "address",
  "bookingCustomerIdentity",
  "authToken",
  "supabaseKey",
  "serviceRoleKey",
] as const;

/**
 * The only markers that may label persisted synthetic data. Anything outside
 * this allowlist is treated as live data — and live data has no place in a
 * screenshot manifest, a test fixture, or a demo recording.
 */
export type NonProductionMarker =
  | "nonProduction"
  | "synthetic"
  | "seedFixture"
  | "visualTestEnvironment";

export const NON_PRODUCTION_MARKERS: ReadonlyArray<NonProductionMarker> = [
  "nonProduction",
  "synthetic",
  "seedFixture",
  "visualTestEnvironment",
] as const;

export function isNonProductionMarker(token: string): token is NonProductionMarker {
  return NON_PRODUCTION_MARKERS.includes(token as NonProductionMarker);
}

/**
 * Redact a free-text value that may carry customer data before it reaches a
 * screenshot caption, an analytics event, a query key suffix, or a log line.
 * Returns a stable, obviously-fake placeholder — never the input.
 */
export function redactCustomerValue(
  value: string | null | undefined,
  label = "customer-data",
): string {
  if (value === null || value === undefined || value === "") return "";
  return `[${label}-redacted]`;
}

export interface DataSafetyPolicy {
  /** Public screenshot surfaces must never reference live records. */
  screenshotsNeverLiveData: true;
  /** Telemetry/query-key/error-message payloads run through redactCustomerValue. */
  payloadsRedacted: true;
  /** Synthetic fixtures must carry a NON_PRODUCTION_MARKERS token. */
  fixturesRequireMarker: true;
}
export const DATA_SAFETY_POLICY: DataSafetyPolicy = {
  screenshotsNeverLiveData: true,
  payloadsRedacted: true,
  fixturesRequireMarker: true,
};

export const DATA_SAFETY_CONTRACT = {
  version: "8.0.0",
  forbiddenKeys: FORBIDDEN_DATA_KEYS,
  allowedMarkers: NON_PRODUCTION_MARKERS,
  policy: DATA_SAFETY_POLICY,
};

/**
 * QUE Phase 5.3 — Interaction contract.
 *
 * This contract governs every timed and animated interaction in the
 * workspace. It is intentionally a client-side contract: nothing here
 * reaches the network, so there is no server function, no rate bucket,
 * and no wire. The TODO.md §5.3 items are about how the interface feels
 * and whether motion ever lies — those truths are checked statically, in
 * the same way Phase 5.1 and 5.2 checked their contracts. The maturity
 * this phase contributes is a validated, versioned, and centrally owned
 * timing system that the rest of the codebase must use instead of
 * scattering ad-hoc durations, plus a static audit that fails the build
 * when motion is used to conceal anything.
 *
 * Rules, in the order the TODO.md §5.3 items state them:
 *
 * 1. All timing and easing values flow through this module and the
 *    `--que-*` stylesheet tokens. Continuous `top`, `left`, `width`,
 *    `height`, `margin`, `padding`, `blur`, `filter`, and `letter-spacing`
 *    animation is forbidden except inside the one audited exception list
 *    (`INTERACTION_ALLOWED_LAYOUT_EXCEPTIONS`), which is the only honest
 *    way to record the rail-expansion resize the shell must perform.
 *
 * 2. Motion must never conceal authorization, data refresh, destructive
 *    actions, or error state changes. The enum and predicate below make
 *    the four forbidden semantics checkable, and the audit scans the
 *    stylesheet so that error and fault classes never declare their own
 *    entrance animation.
 *
 * 3. `prefers-reduced-motion`, contrast preferences, and touch
 *    environments are respected, and no hover effect may be the only cue
 *    for any state change. The stylesheet audit enforces hover/focus
 *    parity and reduced-motion presence for every entry animation.
 *
 * Versioned: `INTERACTION_CONTRACT_VERSION 5.3.0`.
 */

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */

/** Pinned so the audit and the delivery table can verify the version. */
export const INTERACTION_CONTRACT_VERSION = "5.3.0";

/* ---------------------------------------------------------------------------
 * 2. Timing presets — closed set, bounded bands.
 * --------------------------------------------------------------------------- */

/** The five governed interaction classes and their sanctioned bands (ms). */
export const INTERACTION_PRESETS = [
  "press",
  "control",
  "route",
  "settlement",
  "orientation",
] as const;
export type InteractionPreset = (typeof INTERACTION_PRESETS)[number];

/**
 * Bands from the TODO.md §5.3 timing table. The preset name maps one-to-one
 * to the table row: press/tap acknowledgement, button-filter-chip
 * selection, route/panel transition, queue/status settlement, and the
 * first Workline orientation.
 */
export const INTERACTION_BAND_MS: Record<InteractionPreset, [number, number]> = {
  press: [80, 100],
  control: [140, 160],
  route: [180, 220],
  settlement: [240, 320],
  orientation: [300, 420],
};

/** The default (midpoint) value used when a surface asks for a preset. */
export const INTERACTION_DEFAULT_MS: Record<InteractionPreset, number> = {
  press: 90,
  control: 150,
  route: 200,
  settlement: 280,
  orientation: 360,
};

/** The stylesheet token each preset reads from. The tokens live in CSS. */
export const INTERACTION_CSS_TOKENS: Record<InteractionPreset, string> = {
  press: "--que-duration-press",
  control: "--que-duration-control",
  route: "--que-duration-route",
  settlement: "--que-duration-settlement",
  orientation: "--que-duration-orientation",
};

/**
 * Resolve a duration. A preset returns its default; a raw number must sit
 * inside a declared band or be rejected. This is the single entry point
 * every surface should use — never a hand-rolled `150ms` literal.
 */
export function resolveInteractionDuration(value: InteractionPreset | number): number {
  if (typeof value === "string") {
    if (!INTERACTION_PRESETS.includes(value as InteractionPreset)) {
      throw new Error(`resolveInteractionDuration: unknown preset "${value}"`);
    }
    return INTERACTION_DEFAULT_MS[value as InteractionPreset];
  }
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("resolveInteractionDuration: duration must be a positive finite number");
  }
  const ms = Math.round(value);
  const insideSomeBand = INTERACTION_PRESETS.some((preset) => {
    const [lo, hi] = INTERACTION_BAND_MS[preset];
    return ms >= lo && ms <= hi;
  });
  if (!insideSomeBand) {
    throw new Error(`resolveInteractionDuration: ${ms}ms falls outside every sanctioned band`);
  }
  return ms;
}

/** Validate a duration sits inside a named band (unit-testable boundary). */
export function validateInteractionDuration(preset: InteractionPreset, ms: number): boolean {
  if (!Number.isFinite(ms)) return false;
  const [lo, hi] = INTERACTION_BAND_MS[preset];
  return ms >= lo && ms <= hi;
}

/* ---------------------------------------------------------------------------
 * 3. Easings — closed set.
 * --------------------------------------------------------------------------- */

export const INTERACTION_EASINGS = ["out", "in-out"] as const;
export type InteractionEasing = (typeof INTERACTION_EASINGS)[number];

/** The two sanctioned beziers. Every animation in the workspace uses one. */
export const INTERACTION_EASING_CSS: Record<InteractionEasing, string> = {
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
  "in-out": "cubic-bezier(0.65, 0, 0.35, 1)",
};

export function resolveInteractionEasing(value: InteractionEasing): string {
  if (!INTERACTION_EASINGS.includes(value)) {
    throw new Error(`resolveInteractionEasing: unknown easing "${String(value)}"`);
  }
  return INTERACTION_EASING_CSS[value];
}

/* ---------------------------------------------------------------------------
 * 4. Property allowlist — transform and opacity only, with one audited
 *    exception list for the shell's rail expansion.
 * --------------------------------------------------------------------------- */

/**
 * CSS properties that may be animated/transitioned in the workspace.
 * Anything on this list renders with composite-friendly transforms and
 * opacity only — never continuous geometry or blur.
 */
export const ALLOWED_ANIMATED_PROPERTIES = [
  "transform",
  "opacity",
  "color",
  "background-color",
  "border-color",
  "box-shadow",
  "fill",
  "stroke",
] as const;

/**
 * Geometry, paint, and text properties whose continuous animation is
 * forbidden. The audit scans `transition` and `animation` declarations in
 * the stylesheet for these tokens.
 */
export const FORBIDDEN_ANIMATED_PROPERTIES = [
  "top",
  "left",
  "bottom",
  "right",
  "width",
  "height",
  "inline-size",
  "block-size",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "blur",
  "filter",
  "letter-spacing",
  "font-size",
] as const;

/**
 * The one honest exception: the Prism Control rail expansion resizes the
 * rail container, which is a genuine layout change, not a motion effect.
 * The static audit verifies these selectors by name and that no new
 * selector slips in — adding to this list requires updating the audit.
 */
export const INTERACTION_ALLOWED_LAYOUT_EXCEPTIONS = [
  ".workspace-shell-offset",
  ".workspace-rail",
] as const;

export function isAnimatedPropertyForbidden(property: string): boolean {
  const needle = String(property ?? "")
    .toLowerCase()
    .trim();
  return (FORBIDDEN_ANIMATED_PROPERTIES as readonly string[]).includes(
    needle as (typeof FORBIDDEN_ANIMATED_PROPERTIES)[number],
  );
}

/* ---------------------------------------------------------------------------
 * 5. Concealment ban — motion must never hide state changes.
 * --------------------------------------------------------------------------- */

/**
 * The four state-change kinds that must NEVER be conveyed, softened, or
 * delayed by animation. Settlement of a destructive action or an error
 * appears at once, through the settled-state surfaces, never through a
 * transition.
 */
export const CONCEALMENT_FORBIDDEN_KINDS = [
  "authorization",
  "refresh",
  "destructive",
  "error",
] as const;
export type ConcealmentForbiddenKind = (typeof CONCEALMENT_FORBIDDEN_KINDS)[number];

export function isConcealmentForbidden(kind: string): boolean {
  return (CONCEALMENT_FORBIDDEN_KINDS as readonly string[]).includes(kind as never);
}

/* ---------------------------------------------------------------------------
 * 6. Settlement window — state only settles after proven success.
 * --------------------------------------------------------------------------- */

/** Settlement band in ms: a mutation's visible state change waits for the
 * server's proven success before painting the settled state. */
export const SETTLEMENT_MIN_MS = 240;
export const SETTLEMENT_MAX_MS = 320;

/**
 * True when `now` is at least `SETTLEMENT_MIN_MS` after the mutation was
 * confirmed — i.e. the surface may paint the settled state. Surfaces must
 * never paint settlement before the mutation promise resolves, regardless
 * of this window.
 */
export function isInsideSettlementWindow(nowMs: number, mutatedAtMs: number): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(mutatedAtMs)) return false;
  if (mutatedAtMs > nowMs) return false;
  const since = nowMs - mutatedAtMs;
  return since >= SETTLEMENT_MIN_MS && since <= SETTLEMENT_MAX_MS;
}

/* ---------------------------------------------------------------------------
 * 7. Reduced-motion modes.
 * --------------------------------------------------------------------------- */

export const REDUCED_MOTION_MODES = ["standard", "reduced"] as const;
export type ReducedMotionMode = (typeof REDUCED_MOTION_MODES)[number];

export function validateMotionMode(mode: string): boolean {
  return (REDUCED_MOTION_MODES as readonly string[]).includes(mode as never);
}

/* ---------------------------------------------------------------------------
 * 8. Reduced-motion class inventory — the audit needs the authoritative
 *    set of entry-keyframe classes that must each have a reduced-motion
 *    override.
 * --------------------------------------------------------------------------- */

/**
 * Every entry/keyframe animation class declared in the workspace scope.
 * The static audit verifies that each one has a
 * `@media (prefers-reduced-motion: reduce)` rule in the stylesheet.
 *
 * The static audit also enforces hover parity in the stylesheet: every
 * workspace-scoped `:hover` rule must have a matching `:focus-visible`
 * sibling. Hover must never be the only state cue — keyboard and
 * assistive-technology users see the same acknowledgement through focus.
 */
export const INTERACTION_ANIMATED_CLASSES = [
  "workspace-route-enter",
  "workspace-context-enter",
  "workspace-panel-enter",
  "ws-exception-entrance",
  "ws-status-pulse",
  "workspace-stale-pulse",
  "workspace-spin",
  "workspace-workline-spin",
  "workspace-shimmer",
  "workspace-aurora-drift",
] as const;

/* ---------------------------------------------------------------------------
 * 9. Route announcement text.
 * --------------------------------------------------------------------------- */

export const ROUTE_ANNOUNCE_MIN_CHARS = 4;
export const ROUTE_ANNOUNCE_MAX_CHARS = 120;

/**
 * Validate text suitable for the live-region route announcer. Too short
 * text announces nothing useful; too long text buries the assistive
 * technology user in prose.
 */
export function validateRouteAnnounceText(text: string): boolean {
  const len = String(text ?? "").trim().length;
  return len >= ROUTE_ANNOUNCE_MIN_CHARS && len <= ROUTE_ANNOUNCE_MAX_CHARS;
}

/* ---------------------------------------------------------------------------
 * 10. Style token plumbing — connect presets to the stylesheet.
 * --------------------------------------------------------------------------- */

/** The stylesheet tokens this contract depends on existing in CSS. */
export const INTERACTION_REQUIRED_CSS_TOKENS = [
  "--que-duration-press",
  "--que-duration-control",
  "--que-duration-route",
  "--que-duration-settlement",
  "--que-duration-orientation",
  "--que-ease-out",
  "--que-ease-in-out",
] as const;

/**
 * Assert that every required timing/easing token string exists in the
 * provided stylesheet source. Called by the static audit; at runtime the
 * tokens are consumed directly as CSS custom properties.
 */
export function validateInteractionTokensInStylesheet(stylesheetSource: string): boolean {
  const missing = (INTERACTION_REQUIRED_CSS_TOKENS as readonly string[]).find(
    (token) => !stylesheetSource.includes(token),
  );
  return missing === undefined;
}

/** Get the duration string for a preset, in the form `90ms`. */
export function getInteractionDurationString(preset: InteractionPreset): string {
  return `${resolveInteractionDuration(preset)}ms`;
}

/**
 * Motion policy contract — R16 §4 (MOTION_POLICY_CONTRACT_VERSION 1.0.0).
 *
 * The Framer/Webflow lesson: **motion reads expensive because it is rare.**
 * QUE's production motion budget per page view is bounded, and every
 * animation must be one of three kinds — (a) information (the reader
 * learned something), (b) a single hero moment (one per page), or
 * (c) response feedback (the interface acknowledged the reader). Anything
 * outside these three classes is decoration, and decoration is drift.
 *
 * Budgets (mechanically enforced by the audit):
 *   * max one Lottie per page (icon-policy.v2 LOTTIE_REGISTRY)
 *   * entrance animations fire once and never replay on scroll-back
 *   * total animated element count ≤ 12 on the home page
 *   * zero animation inside tables/forms/pricing cards except hover
 *   * page transitions are suppressed on marketing — instant feels faster
 *
 * @module src/lib/motion-policy
 */

export const MOTION_POLICY_CONTRACT_VERSION = "1.0.0";

/* =========================================================================
 * 1. Closed motion vocabulary — every sanctioned motion class.
 * ========================================================================= */

export type MotionClass =
  | "entrance"
  | "hero-moment"
  | "hover"
  | "scroll-scrub"
  | "count-up"
  | "chart-draw"
  | "magnetic-cta"
  | "page-transition";

export interface MotionSpec {
  /** What the motion does, in one clause. */
  purpose: "information" | "hero-moment" | "response-feedback" | "suppressed";
  /** Duration in ms (0 = suppressed). */
  durationMs: number;
  /** Easing; only the closed table below is sanctioned. */
  easing: string;
  /** Fires how many times per element lifetime. */
  times: number;
  /** Stagger in ms between sibling elements (0 = none). */
  staggerMs: number;
  /** Where this class may appear. */
  locations: string;
}

/**
 * The CLOSED motion vocabulary. Every sanctioned animation on marketing
 * surfaces must be instantiable from this table; inventing an easing or
 * duration outside it is drift.
 */
export const MOTION_VOCABULARY: Readonly<Record<MotionClass, MotionSpec>> = {
  entrance: {
    purpose: "information",
    durationMs: 500,
    easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    times: 1,
    staggerMs: 80,
    locations: "section reveals (IntersectionObserver, one-shot)",
  },
  "hero-moment": {
    purpose: "hero-moment",
    durationMs: 6000,
    easing: "linear",
    times: 1,
    staggerMs: 0,
    locations: "hero only — single aurora drift + one word gradient sweep",
  },
  hover: {
    purpose: "response-feedback",
    durationMs: 180,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    times: -1, // response feedback repeats with the reader
    staggerMs: 0,
    locations: "buttons, bento tiles, nav",
  },
  "scroll-scrub": {
    purpose: "information",
    durationMs: 0, // scrubbed, not timed
    easing: "linear",
    times: -1, // linked to scroll position
    staggerMs: 0,
    locations: "home + platform pages — hero product panel scale/blur scrub",
  },
  "count-up": {
    purpose: "information",
    durationMs: 900,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    times: 1,
    staggerMs: 0,
    locations: "stats sections — first viewport entry only",
  },
  "chart-draw": {
    purpose: "information",
    durationMs: 600,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    times: 1,
    staggerMs: 0,
    locations: "analytics page — stroke-dashoffset",
  },
  "magnetic-cta": {
    purpose: "response-feedback",
    durationMs: 150,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    times: -1,
    staggerMs: 0,
    locations: "primary CTA only — pointer-follow translate ≤ 6px",
  },
  "page-transition": {
    purpose: "suppressed",
    durationMs: 0,
    easing: "linear",
    times: 0,
    staggerMs: 0,
    locations: "all marketing routes — instant feels faster than animated",
  },
} as const;

/** The closed easing table — no easing outside it may appear on marketing. */
export const SANCTIONED_EASINGS = Object.freeze([
  "cubic-bezier(0.16, 1, 0.3, 1)",
  "cubic-bezier(0.22, 1, 0.36, 1)",
  "linear",
  "ease-out",
] as const);

export function isEasingSanctioned(easing: string): boolean {
  return SANCTIONED_EASINGS.includes(easing as (typeof SANCTIONED_EASINGS)[number]);
}

/* =========================================================================
 * 2. Motion budgets — the mechanical bounds the audit pins.
 * ========================================================================= */

export const MOTION_BUDGETS = {
  /** Max animated elements on the home page. */
  homeMaxAnimatedElements: 12,
  /** Max Lottie per page (mirrors icon-policy.v2). */
  maxLottiePerSite: 1,
  /** Max magnetic displacement in px (primary CTA only). */
  magneticMaxTranslatePx: 6,
  /** Hero scrub: scroll range in px where the hero panel scrubs. */
  scrubRangePx: [100, 400] as [number, number],
  /** Hero panel scale band during the scrub. */
  scrubScale: [0.98, 1] as [number, number],
  /** Hero panel blur band during the scrub (px). */
  scrubBlurPx: [0, 8] as [number, number],
  /** Entrance rise distance in px. */
  entranceRisePx: 16,
  /** Hover lift in px. */
  hoverLiftPx: -2,
  /** Chart draw distance: full stroke. */
  chartDrawFraction: 1,
} as const;

/** Count-up defaults — the number motion every stats band uses. */
export const COUNT_UP: {
  durationMs: number;
  /** Ease-out via the closed table: 1 − (1−t)³. */
  easing: "cubic-bezier(0.22, 1, 0.36, 1)";
  decimals: number;
} = {
  durationMs: 900,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  decimals: 0,
} as const;

/* =========================================================================
 * 3. Reduced motion — the reader's preference is law.
 * ========================================================================= */

/**
 * Resolve the effective motion posture for the current environment.
 * When reduced motion is preferred (or the server cannot know), every
 * timed motion class collapses to its end state: entrances are visible
 * immediately, counts render their final value, scrubs render scale 1.
 */
export interface ReducedMotionContext {
  prefersReducedMotion: boolean;
}

export function effectiveMotionSpec(
  cls: MotionClass,
  ctx: ReducedMotionContext,
): { durationMs: number; times: number; enabled: boolean } {
  const spec = MOTION_VOCABULARY[cls];
  if (ctx.prefersReducedMotion) {
    if (spec.purpose === "response-feedback") {
      // Hover and magnetic feedback stay — they are interface acknowled-
      // gement, and their CSS falls back to the reduced-motion gate.
      return { durationMs: 0, times: spec.times, enabled: true };
    }
    return { durationMs: 0, times: 0, enabled: false };
  }
  return { durationMs: spec.durationMs, times: spec.times, enabled: spec.times !== 0 };
}

export function prefersReducedMotionServerSafe(): boolean {
  // Server has no media query; the safe posture is reduced. Components
  // re-evaluate client-side via matchMedia on mount.
  return true;
}

/* =========================================================================
 * 4. Choreography contract — the home page entrance order.
 * ========================================================================= */

/**
 * Home page entrance choreography. Sections reveal top→bottom with the
 * sanctioned stagger; the hero is immediate (zero entrance cost — the
 * reader must be inside the product within one viewport).
 */
export const HOME_CHOREOGRAPHY: {
  heroDelayMs: number;
  sectionStaggerMs: number;
  maxAnimatedElements: number;
  /** Blocks that may NOT animate (tables/forms/pricing cards except hover). */
  neverAnimate: readonly string[];
} = {
  heroDelayMs: 0,
  sectionStaggerMs: 80,
  maxAnimatedElements: 12,
  neverAnimate: ["table", "form", "pricing-card"],
} as const;

/**
 * Validate a choreography plan against the home budget. Returns the
 * animated-element count plus any violations.
 */
export function validateChoreography(animatedElementCount: number): {
  ok: boolean;
  violations: readonly string[];
} {
  const violations: string[] = [];
  if (animatedElementCount > HOME_CHOREOGRAPHY.maxAnimatedElements) {
    violations.push(
      `home page declares ${animatedElementCount} animated elements; budget is ${HOME_CHOREOGRAPHY.maxAnimatedElements}`,
    );
  }
  return { ok: violations.length === 0, violations };
}

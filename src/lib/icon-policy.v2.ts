/**
 * Icon policy contract — R16 §3 marketing tier (ICON_POLICY_CONTRACT_VERSION 2.0.0).
 *
 * This module EXTENDS (never replaces) the Phase 2.4 operational policy
 * (`src/lib/icon-policy.ts`, ICON_ADAPTER_VERSION 2.4.0). The operational
 * workspace keeps HugeIcons 2.0 line icons at 1.5–2.0 stroke; R16 adds the
 * marketing tier on top, governed by the same closed-set discipline:
 *
 *   1. Marketing icon tier — HugeIcons line icons at 1.5–2.0 stroke remain
 *      the single sanctioned family on marketing surfaces. Consistency
 *      beats novelty; a second icon family on the public site is drift.
 *   2. Bento illustration tier — for 96px+ feature tiles the illustration
 *      is a composition of 2–3 layered icons inside a glass tile with a
 *      gradient backlight. A single flat icon at that size is banned.
 *   3. Animated icon moments — exactly three sanctioned locations: hero
 *      (one Lottie), sticky-nav logo (micro-spin on scroll), pricing-plan
 *      hover (icon lift + glow). The Lottie registry is CLOSED and audit-
 *      listed; no Lottie may load unless it is named here.
 *   4. Motion icon library — lordicons line packs only if the license
 *      permits self-hosting; the default fallback is HugeIcons + CSS
 *      micro-animation (scale 1.05, translateY −2px, 200ms).
 *
 * Rules enforced by `tests/unit/icon-policy-v2.test.ts`:
 *   a. Every Lottie reference on marketing surfaces must be in the closed
 *      registry (`sanctionLottieName` rejects unknowns).
 *   b. A bento composition must carry 2–3 layers; 1 or 4+ layers are drift.
 *   c. The fallback micro-animation constants are closed and pinned.
 *   d. Marketing surfaces reference no third-party icon CDN.
 *
 * @module src/lib/icon-policy.v2
 */

export const ICON_POLICY_CONTRACT_VERSION = "2.0.0";

/** The Phase 2.4 operational policy this tier extends. */
export const EXTENDED_OPERATIONAL_VERSION = "2.4.0";

/* =========================================================================
 * 1. Marketing icon tier — one family, one stroke band.
 * ========================================================================= */

/**
 * The ONLY sanctioned icon family for marketing surfaces. The operational
 * workspace (2.4.0) shares this family; a second family on marketing is a
 * documented product decision that must land here first.
 */
export const MARKETING_ICON_FAMILY = "hugeicons-stroke-rounded" as const;

/** Marketing stroke band: 1.5–2.0 (sub-band of the operational 1.8–2.0
 *  when size-derived; flat decorative marketing icons may run 1.5). */
export const MARKETING_STROKE_MIN = 1.5 as const;
export const MARKETING_STROKE_MAX = 2.0 as const;

export function isMarketingStrokeValid(px: number): boolean {
  return px >= MARKETING_STROKE_MIN && px <= MARKETING_STROKE_MAX;
}

/* =========================================================================
 * 2. Bento illustration tier — layered composition, never a flat icon.
 * ========================================================================= */

/**
 * Bento composition geometry. A 96px+ feature tile renders 2–3 layered
 * icons; the base layer is largest, each upper layer scales down by the
 * layer scale factor, and a gradient backlight lives behind them all.
 */
export const BENTO_COMPOSITION: {
  /** Layer count bounds: a single flat icon at 96px+ is banned; 4+ is clutter. */
  layerCount: [number, number];
  /** Base layer occupies this fraction of the tile icon slot (96–160px). */
  baseLayerFraction: number;
  /** Each upper layer scales down by this factor relative to the layer below. */
  layerScaleFactor: number;
  /** Vertical overlap between layers (px) to read as depth, not adjacency. */
  layerOverlapPx: number;
  /** Backlight gradient is the sanctioned energy → action ramp (motion palette). */
  backlightGradient: string;
} = {
  layerCount: [2, 3],
  baseLayerFraction: 0.72,
  layerScaleFactor: 0.78,
  layerOverlapPx: 14,
  backlightGradient:
    "radial-gradient(circle at 50% 58%, rgba(124, 77, 255, 0.34) 0%, rgba(47, 107, 255, 0.14) 55%, transparent 78%)",
} as const;

/**
 * Validate a bento composition. Layer count outside [2, 3] is drift even
 * when every other prop is sane — that is the core ban of this tier.
 */
export function isBentoCompositionValid(layers: number): boolean {
  const [min, max] = BENTO_COMPOSITION.layerCount;
  return Number.isInteger(layers) && layers >= min && layers <= max;
}

/* =========================================================================
 * 3. Animated icon moments — closed registry of sanctioned Lottie assets.
 * ========================================================================= */

export type LottieSlot = "hero" | "sticky-nav-logo" | "pricing-hover";

/**
 * The CLOSED Lottie audit list. No Lottie file may exist on marketing
 * surfaces unless it is named here; the audit tests pin both the names
 * and the slot→file mapping so an unregistered Lottie cannot slip in.
 *
 * Governance: adding an entry requires (a) a self-hosted JSON asset in
 * `public/icons/`, (b) a license that permits self-hosting, and (c) the
 * corresponding test expectation update in `tests/unit/icon-policy-v2.test.ts`.
 */
export const LOTTIE_REGISTRY: ReadonlyArray<{
  slot: LottieSlot;
  /** One Lottie per slot; the hero slot is the ONLY slot that may hold one at a time. */
  file: string;
  /** Width in px at the slot's canonical size. */
  widthPx: number;
  /** Height in px at the slot's canonical size. */
  heightPx: number;
  /** Whether the slot honors prefers-reduced-motion with a static fallback. */
  reducedMotionFallback: boolean;
}> = [
  {
    slot: "hero",
    file: "/icons/que-hero-lottie.json",
    widthPx: 320,
    heightPx: 320,
    reducedMotionFallback: true,
  },
  {
    slot: "sticky-nav-logo",
    file: "/icons/que-logo-spin-lottie.json",
    widthPx: 28,
    heightPx: 28,
    reducedMotionFallback: true,
  },
  {
    slot: "pricing-hover",
    file: "/icons/que-pricing-lift-lottie.json",
    widthPx: 44,
    heightPx: 44,
    reducedMotionFallback: true,
  },
] as const;

/** Page-level Lottie budget: max one Lottie per page view (R16 §4 budget). */
export const MAX_LOTTIE_PER_PAGE = 1;

export function sanctionLottieName(
  slot: LottieSlot,
  file: string,
): { ok: boolean; violation: string | null } {
  const entry = LOTTIE_REGISTRY.find((e) => e.slot === slot);
  if (!entry)
    return { ok: false, violation: `slot "${slot}" is not a sanctioned animated-icon moment` };
  if (entry.file !== file) {
    return {
      ok: false,
      violation: `slot "${slot}" requires file "${entry.file}", received "${file}"`,
    };
  }
  return { ok: true, violation: null };
}

/** Slot budget: hero may carry at most one Lottie per page; nav + pricing
 *  slots are allowed together with the hero but never duplicate. */
export function areLottieSlotsUnique(slots: readonly LottieSlot[]): boolean {
  return new Set(slots).size === slots.length;
}

/* =========================================================================
 * 4. Motion icon library — the sanctioned fallback micro-animation.
 * ========================================================================= */

/**
 * The default fallback micro-animation when no licensed motion library
 * (lordicons line packs, self-hosted) is available. Closed constants: a
 * marketing surface must never invent its own scale/translate pair.
 */
export const ICON_MICRO_ANIMATION: {
  scale: number;
  translateYPx: number;
  durationMs: number;
  easing: string;
} = {
  scale: 1.05,
  translateYPx: -2,
  durationMs: 200,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

/**
 * Self-hosted motion-icon library rules. Lordicons line packs are the only
 * third-party source considered, and ONLY under a license that permits
 * self-hosting; the list of approved pack names is closed here.
 */
export const APPROVED_MOTION_ICON_SOURCES: readonly string[] = [
  "lordicons-line-selfhosted",
] as const;

/* =========================================================================
 * 5. Asset governance — ban third-party icon CDNs.
 * ========================================================================= */

export const FORBIDDEN_ICON_CDN_PATTERNS: readonly string[] = [
  "lordicons.com/cdn",
  "lottiefiles.com",
  "useanimation.com",
  "cdn.lordicon",
  "fonts.gstatic.com/icons",
] as const;

export function scanForbiddenIconAssets(source: string): string | null {
  const lower = source.toLowerCase();
  for (const pattern of FORBIDDEN_ICON_CDN_PATTERNS) {
    if (lower.includes(pattern.toLowerCase())) return pattern;
  }
  return null;
}

/**
 * Marketing surfaces may load icons only from the sanctioned self-hosted
 * prefixes: HugeIcons local font, local SVGs, and the audit-listed Lottie
 * JSON files. Anything remote fails the gate.
 */
export function sanitizeIconReference(ref: string): { ok: boolean; origin: string | null } {
  if (/^https?:\/\//i.test(ref)) {
    // Lottie registry entries are local paths; remote JSON is never sanctioned.
    return { ok: false, origin: null };
  }
  if (ref.startsWith("/")) {
    if (ref.startsWith("/icons/")) return { ok: true, origin: "/icons/" };
    if (ref.startsWith("/fonts/") && ref.toLowerCase().includes("hugeicons")) {
      return { ok: true, origin: "/fonts/" };
    }
    return { ok: false, origin: null };
  }
  return { ok: false, origin: null };
}

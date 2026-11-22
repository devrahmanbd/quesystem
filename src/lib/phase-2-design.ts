import { BRAND_CONTRACT_VERSION, BRAND_STATE_SCOPES, SEMANTIC_AXES } from "./brand";
import { FONT_ROLES, TYPOGRAPHY_CONTRACT_VERSION } from "./typography";

export const PHASE_2_DESIGN_CONTRACT_VERSION = "2.1.0";

/**
 * Palette progression for the 2026-08-17 redesign.
 * The brief: warm/light working canvas for product communication; deep mineral navy
 * reserved for major vision moments (hero, future); one electric signal accent
 * (lime); restrained support colors; flat layered surfaces instead of glass everywhere.
 */
export const QUE_PALETTE_PROGRESS = {
  canvas: {
    warmLight: "#f8f7f4",
    warmPaper: "#ffffff",
    warmPaperSoft: "#fcfbf9",
    lineSoft: "#eceae4",
    lineMid: "#dddbd4",
    inkOnLight: "#0f1a30",
    inkOnLightMuted: "#4b5263",
    inkOnLightSecondary: "#6b7180",
  },
  vision: {
    mineralNight: "#070c17",
    mineralDeep: "#0f1a30",
    mineralField: "#16223a",
    mineralSurface: "#1e2b45",
    inkOnDark: "#eef1f6",
    inkOnDarkMuted: "#9aa5bd",
  },
  signal: {
    electricLime: "#c8f92e",
    electricLimeSoft: "#eefba3",
    limeOnDark: "#c8f92e",
    limeOnLight: "#87b911",
  },
  support: {
    aqua: "#7fd8d6",
    coral: "#f29b8c",
    violet: "#b9a8f2",
    amber: "#f2c14e",
  },
} as const;

/** CSS custom properties that must exist for the palette progression. */
// v3.0: the canvas-warm/paper and ink-deep markers are DELETED with the
// warm-paper token family (skin-system.md §4.7); the vision/signal/support
// markers are the surviving 2026-08-17 marketing palette and stay.
export const PALETTE_PROGRESS_MARKERS = [
  "--que-vision-night",
  "--que-vision-deep",
  "--que-signal",
  "--que-support-aqua",
] as const;

/**
 * GSAP choreography contract for the redesign.
 * Motion communicates operations, not decoration: signal paths draw, product
 * states crossfade, before/after wipes. Reduced motion collapses everything.
 */
export const QUE_MOTION_CHOREOGRAPHY = {
  hero: { staggerMs: 90, revealDurationMs: 700, easing: "power3.out" as const },
  evidence: { tabSwitchDurationMs: 320, crossfade: true },
  transformation: { wipeDurationMs: 900, scrub: false },
  operationalFlow: { stepDurationMs: 450, pathDrawDurationMs: 800 },
  global: {
    honorReducedMotion: true,
    allowScrollScrib: true,
    maxAmbientDurationsMs: 1600,
  },
} as const;

export type DesignSurface = "public" | "workspace" | "customer" | "auth";
export type MotionTier = "instant" | "micro" | "transition" | "ambient";
export type ResponsiveBreakpoint = "mobile" | "tablet" | "desktop" | "wide";

export type DesignComponent = {
  id: string;
  surface: DesignSurface;
  purpose: string;
  requiredStates: readonly string[];
  reducedMotionFallback: string;
};

export const DESIGN_COMPONENTS: readonly DesignComponent[] = [
  {
    id: "navigation-shell",
    surface: "public",
    purpose: "Provide orientation, route hierarchy, and an obvious next action.",
    requiredStates: ["default", "scrolled", "mobile-open", "keyboard-focus"],
    reducedMotionFallback: "Render the open state without animated height or transform.",
  },
  {
    id: "workline",
    surface: "workspace",
    purpose: "Show Now, Next, and At risk as an operational thread.",
    requiredStates: ["healthy", "attention", "risk", "degraded", "empty", "loading"],
    reducedMotionFallback: "Render a static status sequence with no pulse or stagger.",
  },
  {
    id: "action-stack",
    surface: "workspace",
    purpose: "Make the highest-value next actions visible and recoverable.",
    requiredStates: ["ready", "pending", "success", "failure", "disabled"],
    reducedMotionFallback: "Use opacity and state text only; never rely on movement.",
  },
  {
    id: "object-header",
    surface: "workspace",
    purpose: "Anchor a record with identity, status, ownership, and actions.",
    requiredStates: ["default", "editing", "saving", "saved", "error", "unauthorized"],
    reducedMotionFallback: "Keep status changes visible through text and icon changes.",
  },
  {
    id: "evidence-panel",
    surface: "public",
    purpose: "Explain a product mechanism with inspectable proof rather than decoration.",
    requiredStates: ["default", "expanded", "loading", "not-available"],
    reducedMotionFallback: "Show the complete evidence narrative in normal document flow.",
  },
  {
    id: "responsive-form",
    surface: "public",
    purpose: "Collect a qualified lead with clear validation, consent, and recovery.",
    requiredStates: [
      "idle",
      "focused",
      "invalid",
      "submitting",
      "success",
      "failure",
      "rate-limited",
    ],
    reducedMotionFallback: "Do not animate validation layout; preserve focus and reading order.",
  },
  {
    id: "surface-state",
    surface: "customer",
    purpose: "Make loading, empty, unavailable, error, and success states explicit.",
    requiredStates: ["loading", "empty", "unavailable", "error", "success"],
    reducedMotionFallback: "Use static status text, icon, and recovery action.",
  },
] as const;

export const RESPONSIVE_BREAKPOINTS: Readonly<
  Record<ResponsiveBreakpoint, { minWidth: number; maxWidth?: number; composition: string }>
> = {
  mobile: {
    minWidth: 0,
    maxWidth: 639,
    composition: "single-column, reachable primary action, no horizontal overflow",
  },
  tablet: {
    minWidth: 640,
    maxWidth: 1023,
    composition: "stacked editorial flow with selective two-column evidence",
  },
  desktop: {
    minWidth: 1024,
    maxWidth: 1439,
    composition: "rail or asymmetric split with stable content measure",
  },
  wide: {
    minWidth: 1440,
    composition: "expanded canvas with bounded reading measure and deliberate negative space",
  },
} as const;

export const MOTION_RULES: readonly {
  tier: MotionTier;
  durationMs: number;
  rule: string;
  fallback: string;
}[] = [
  {
    tier: "instant",
    durationMs: 0,
    rule: "Keyboard commands and focus changes must not wait for animation.",
    fallback: "No motion.",
  },
  {
    tier: "micro",
    durationMs: 160,
    rule: "Button press, hover, and compact feedback use transform/opacity only.",
    fallback: "Immediate state change.",
  },
  {
    tier: "transition",
    durationMs: 280,
    rule: "Drawers, panels, and route-level reveal use interruptible ease-out motion.",
    fallback: "Render open state directly.",
  },
  {
    tier: "ambient",
    durationMs: 1200,
    rule: "Aurora and signal motion are low-frequency and never carry meaning alone.",
    fallback: "Static gradient or still illustration.",
  },
] as const;

export const ACCESSIBILITY_REQUIREMENTS = [
  "keyboard-focus-visible",
  "reduced-motion",
  "reduced-transparency",
  "high-contrast",
  "forced-colors",
  "semantic-landmarks",
  "error-associated-with-field",
  "no-color-only-meaning",
  "touch-targets",
  "bounded-reading-measure",
] as const;

export type Phase2AuditFinding = { category: string; detail: string };

const REQUIRED_CSS_MARKERS = [
  ...PALETTE_PROGRESS_MARKERS,
  "--que-action",
  "--que-attention",
  "--que-live",
  "--que-risk",
  "--que-completion",
  "--que-failure",
  "--que-font-display",
  "--que-font-body",
  "--que-font-mono",
  "prefers-reduced-motion",
  "prefers-reduced-transparency",
  "forced-colors",
  '[data-contrast="more"]',
  '[data-transparency="reduced"]',
] as const;

export function auditPhase2Styles(css: string): Phase2AuditFinding[] {
  const findings: Phase2AuditFinding[] = [];
  for (const marker of REQUIRED_CSS_MARKERS) {
    if (!css.includes(marker))
      findings.push({ category: "css-marker", detail: `Missing required marker ${marker}.` });
  }
  for (const axis of SEMANTIC_AXES) {
    for (const tier of ["", "-hover", "-pressed", "-disabled", "-soft"]) {
      const marker = `--que-${axis}${tier}`;
      if (!css.includes(marker))
        findings.push({ category: "semantic-axis", detail: `Missing semantic token ${marker}.` });
    }
  }
  for (const scope of BRAND_STATE_SCOPES) {
    if (!css.includes(scope.selector))
      findings.push({
        category: "brand-state",
        detail: `Missing state selector ${scope.selector}.`,
      });
  }
  return findings;
}

export function isPhase2StylesValid(css: string): boolean {
  return auditPhase2Styles(css).length === 0;
}

export const PHASE_2_DESIGN_CONTRACT = {
  version: PHASE_2_DESIGN_CONTRACT_VERSION,
  brandVersion: BRAND_CONTRACT_VERSION,
  typographyVersion: TYPOGRAPHY_CONTRACT_VERSION,
  surfaces: ["public", "workspace", "customer", "auth"] as const,
  semanticAxes: SEMANTIC_AXES,
  typographyRoles: Object.keys(FONT_ROLES),
  components: DESIGN_COMPONENTS,
  breakpoints: RESPONSIVE_BREAKPOINTS,
  motion: MOTION_RULES,
  accessibility: ACCESSIBILITY_REQUIREMENTS,
} as const;

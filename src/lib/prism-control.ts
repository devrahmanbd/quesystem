/**
 * QUE Prism Control foundation — §1.1 contract v1.1.0.
 *
 * Prism Control is the product's operational visual language: mineral surfaces,
 * semantic signal colors, disciplined data typography, and a predictable 4px
 * rhythm. This module deliberately does not own route composition or shell
 * behavior; those remain in prism-shell.ts. It owns the meaning shared by
 * every future workspace surface so a component cannot invent a competing
 * palette, type scale, or status interpretation at the call site.
 *
 * The contract is server-safe and pure. Runtime components can consume the
 * helpers directly, while contract tests can audit styles.css without a DOM.
 */

export const PRISM_CONTROL_CONTRACT_VERSION = "1.1.0";

export const PRISM_SURFACE_ROLES = [
  "canvas",
  "surface",
  "surface-muted",
  "surface-raised",
  "navigation",
  "divider",
] as const;
export type PrismSurfaceRole = (typeof PRISM_SURFACE_ROLES)[number];

export const PRISM_SURFACES: Readonly<
  Record<PrismSurfaceRole, { cssVar: string; fallback: string; opaque: boolean }>
> = {
  canvas: { cssVar: "--prism-canvas", fallback: "#f7f9fc", opaque: true },
  surface: { cssVar: "--prism-surface", fallback: "#ffffff", opaque: true },
  "surface-muted": { cssVar: "--prism-surface-muted", fallback: "#eef3f9", opaque: true },
  "surface-raised": { cssVar: "--prism-surface-raised", fallback: "#ffffff", opaque: true },
  navigation: { cssVar: "--prism-navigation", fallback: "#ffffff", opaque: true },
  divider: { cssVar: "--prism-divider", fallback: "#dce5f1", opaque: true },
} as const;

export type PrismSignal = "action" | "live" | "attention" | "risk" | "completion" | "failure";
export const PRISM_SIGNALS: readonly PrismSignal[] = [
  "action",
  "live",
  "attention",
  "risk",
  "completion",
  "failure",
] as const;

export type PrismSignalPolicy = {
  token: string;
  meaning: string;
  interactive: boolean;
  requiresText: boolean;
  ariaRole: "button" | "status" | "alert" | "presentation";
};

export const PRISM_SIGNAL_POLICIES: Readonly<Record<PrismSignal, PrismSignalPolicy>> = {
  action: {
    token: "--que-action",
    meaning: "commit, create, select navigation, or show keyboard focus",
    interactive: true,
    requiresText: true,
    ariaRole: "button",
  },
  live: {
    token: "--que-live",
    meaning: "synchronization, capacity, or live workline state",
    interactive: false,
    requiresText: true,
    ariaRole: "status",
  },
  attention: {
    token: "--que-attention",
    meaning: "a human review or follow-up is required",
    interactive: false,
    requiresText: true,
    ariaRole: "status",
  },
  risk: {
    token: "--que-risk",
    meaning: "a time window, due date, or capacity conflict is tightening",
    interactive: false,
    requiresText: true,
    ariaRole: "status",
  },
  completion: {
    token: "--que-completion",
    meaning: "a requested operation completed successfully",
    interactive: false,
    requiresText: true,
    ariaRole: "status",
  },
  failure: {
    token: "--que-failure",
    meaning: "an error, destructive condition, or irreversible action failed",
    interactive: false,
    requiresText: true,
    ariaRole: "alert",
  },
} as const;

export const PRISM_TYPE_ROLES = ["display", "heading", "body", "label", "data"] as const;
export type PrismTypeRole = (typeof PRISM_TYPE_ROLES)[number];

export type PrismTypeSpec = {
  className: string;
  fontVar: string;
  minSizePx: number;
  maxSizePx: number;
  lineHeight: number;
  letterSpacingEm: { min: number; max: number };
  weight: readonly number[];
  tabularNumerals: boolean;
};

export const PRISM_TYPE_RHYTHM: Readonly<Record<PrismTypeRole, PrismTypeSpec>> = {
  display: {
    className: "prism-type-display",
    fontVar: "--que-font-display",
    minSizePx: 40,
    maxSizePx: 72,
    lineHeight: 1.05,
    letterSpacingEm: { min: -0.04, max: -0.02 },
    weight: [600, 700],
    tabularNumerals: false,
  },
  heading: {
    className: "prism-type-heading",
    fontVar: "--que-font-display",
    minSizePx: 24,
    maxSizePx: 40,
    lineHeight: 1.15,
    letterSpacingEm: { min: -0.032, max: -0.02 },
    weight: [500, 600, 700],
    tabularNumerals: false,
  },
  body: {
    className: "prism-type-body",
    fontVar: "--que-font-body",
    minSizePx: 14,
    maxSizePx: 18,
    lineHeight: 1.55,
    letterSpacingEm: { min: -0.011, max: 0.01 },
    weight: [400, 500, 600],
    tabularNumerals: false,
  },
  label: {
    className: "prism-type-label",
    fontVar: "--que-font-mono",
    minSizePx: 10,
    maxSizePx: 12,
    lineHeight: 1.35,
    letterSpacingEm: { min: 0.08, max: 0.14 },
    weight: [500, 600, 700],
    tabularNumerals: false,
  },
  data: {
    className: "prism-type-data",
    fontVar: "--que-font-mono",
    minSizePx: 13,
    maxSizePx: 16,
    lineHeight: 1.25,
    letterSpacingEm: { min: -0.005, max: 0.01 },
    weight: [500, 600, 700],
    tabularNumerals: true,
  },
} as const;

export const PRISM_SPACING = {
  unitPx: 4,
  mobileGutterPx: 16,
  desktopGutterPx: 32,
  columnGapPx: 24,
  panelPaddingPx: 24,
  compactControlGapPx: 8,
  sectionGapPx: 48,
} as const;

export const PRISM_ACCESSIBILITY = {
  normalTextContrastMin: 4.5,
  largeTextContrastMin: 3,
  focusIndicatorMinCssPx: 2,
  focusIndicatorOffsetCssPx: 2,
  colorOnlyMeaningForbidden: true,
  statusTextRequired: true,
} as const;

export const PRISM_CONTROL_CSS_VARIABLES = [
  ...Object.values(PRISM_SURFACES).map((surface) => surface.cssVar),
  "--prism-space-unit",
  "--prism-gutter-mobile",
  "--prism-gutter-desktop",
  "--prism-column-gap",
  "--prism-panel-padding",
  "--prism-section-gap",
  "--prism-action",
  "--prism-live",
  "--prism-attention",
  "--prism-risk",
  "--prism-completion",
  "--prism-failure",
] as const;

export function prismSurfaceVar(role: PrismSurfaceRole): string {
  return PRISM_SURFACES[role].cssVar;
}

export function prismSignalVar(signal: PrismSignal): string {
  return PRISM_SIGNAL_POLICIES[signal].token;
}

export function prismTypeClass(role: PrismTypeRole): string {
  return PRISM_TYPE_RHYTHM[role].className;
}

export type PrismSignalUsage = {
  signal: PrismSignal;
  interactive?: boolean;
  hasVisibleText?: boolean;
  hasAriaLabel?: boolean;
  usesColorAsOnlyMeaning?: boolean;
};

export type PrismFinding = {
  rule: "interactive-signal" | "status-text" | "color-only-meaning" | "unknown-token";
  signal?: PrismSignal;
  detail: string;
};

/** Validate a signal usage without relying on a browser or React runtime. */
export function validatePrismSignalUsage(usage: PrismSignalUsage): PrismFinding[] {
  const policy = PRISM_SIGNAL_POLICIES[usage.signal];
  const findings: PrismFinding[] = [];
  const hasText = usage.hasVisibleText === true || usage.hasAriaLabel === true;

  if (!policy.interactive && usage.interactive === true) {
    findings.push({
      rule: "interactive-signal",
      signal: usage.signal,
      detail: `${usage.signal} is a status meaning and cannot be used as an interactive control.`,
    });
  }
  if (policy.requiresText && !hasText) {
    findings.push({
      rule: "status-text",
      signal: usage.signal,
      detail: `${usage.signal} requires visible text or an accessible label; color alone is not sufficient.`,
    });
  }
  if (usage.usesColorAsOnlyMeaning === true) {
    findings.push({
      rule: "color-only-meaning",
      signal: usage.signal,
      detail: `Prism signals must pair color with text, iconography, or an accessible announcement.`,
    });
  }
  return findings;
}

/** Render the canonical workspace alias block for styles.css and audits. */
export function renderPrismControlTokenBlock(): string {
  return [
    `/* QUE Prism Control foundation ${PRISM_CONTROL_CONTRACT_VERSION} — §1.1. */`,
    `  --prism-canvas: var(--que-canvas, ${PRISM_SURFACES.canvas.fallback});`,
    `  --prism-surface: var(--que-surface-opaque, ${PRISM_SURFACES.surface.fallback});`,
    `  --prism-surface-muted: var(--que-surface-muted, ${PRISM_SURFACES["surface-muted"].fallback});`,
    `  --prism-surface-raised: var(--que-surface-opaque, ${PRISM_SURFACES["surface-raised"].fallback});`,
    `  --prism-navigation: var(--que-surface-opaque, ${PRISM_SURFACES.navigation.fallback});`,
    `  --prism-divider: var(--que-hairline, ${PRISM_SURFACES.divider.fallback});`,
    `  --prism-space-unit: ${PRISM_SPACING.unitPx}px;`,
    `  --prism-gutter-mobile: ${PRISM_SPACING.mobileGutterPx}px;`,
    `  --prism-gutter-desktop: ${PRISM_SPACING.desktopGutterPx}px;`,
    `  --prism-column-gap: ${PRISM_SPACING.columnGapPx}px;`,
    `  --prism-panel-padding: ${PRISM_SPACING.panelPaddingPx}px;`,
    `  --prism-section-gap: ${PRISM_SPACING.sectionGapPx}px;`,
    `  --prism-action: var(--que-action);`,
    `  --prism-live: var(--que-live);`,
    `  --prism-attention: var(--que-attention);`,
    `  --prism-risk: var(--que-risk);`,
    `  --prism-completion: var(--que-completion);`,
    `  --prism-failure: var(--que-failure);`,
  ].join("\n");
}

/** Audit a Prism CSS scope for missing foundation declarations. */
export function auditPrismControlCss(css: string): PrismFinding[] {
  const findings: PrismFinding[] = [];
  const scopeStart = css.indexOf("Prism Control foundation");
  if (scopeStart < 0) {
    findings.push({
      rule: "unknown-token",
      detail: "Prism Control foundation marker is missing from CSS.",
    });
    return findings;
  }
  for (const token of PRISM_CONTROL_CSS_VARIABLES) {
    if (!css.includes(`${token}:`)) {
      findings.push({ rule: "unknown-token", detail: `Missing Prism Control token ${token}.` });
    }
  }
  return findings;
}

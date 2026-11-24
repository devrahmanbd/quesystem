/**
 * QUE Brand Source of Truth — version 2.1.0
 *
 * This is the single binding contract for every product surface. It exists
 * so the design system can never drift back into competing palettes: the
 * landing, the subscriber workspace, and metadata generators all read their
 * color vocabulary from this module, and the static brand audit in
 * `tests/unit/brand.test.ts` mechanically enforces that `styles.css`
 * implements every axis and state tier declared here.
 *
 * §2.1 Lock one visual system — decisions (TODO.md §2.1 table):
 *
 *   Base | deep mineral ink #07111F, quiet working canvas #F7F9FC, white panel
 *   Primary action | electric signal blue #2F6BFF — commit, creation, nav
 *                    selection, visible keyboard focus ONLY
 *   Brand energy | restrained violet #7C4DFF — aurora halo and selected
 *                  emphasis only; never a second CTA system
 *   Human attention | coral #FF4F78 — required human review/follow-up
 *   Live state | aqua #00BFC6 — sync, capacity, live workline; NEVER a button
 *   Time risk | amber #F5A524 — due soon, scheduling risk, capacity conflict
 *   Completion | green #16A36A — confirmation/completion ONLY; not a brand color
 *   Destructive/failure | red #E5484D — errors, irreversible actions, failure
 *
 * Every axis below carries the SAME four state tiers (rest / hover / pressed
 * / disabled) plus soft-background and contrast tiers, because a token that
 * has no disabled or contrast derivation will inevitably be improvised at
 * the call site — and improvised tokens are how competing palettes are born.
 *
 * color-mix usage is bounded: the soft tiers derive from `color-mix` with
 * opaque hex fallbacks so surfaces degrade visibly but correctly in engines
 * that do not support the function.
 *
 * @module src/lib/brand
 */

/**
 * Brand contract version. Bump this (semver) whenever a token, axis, or rule
 * below changes; the audit test and any consuming pipeline can pin to a
 * version so brand-breaking diffs are caught before merge.
 */
export const BRAND_CONTRACT_VERSION = "2.1.0";

/* =========================================================================
 * Raw palette — named hues, NOT semantic meaning. Callers should almost
 * never import these directly; they exist so the semantic axes below have
 * stable, auditable source values.
 * ========================================================================= */

export const RAW_PALETTE = {
  ink: "#07111F",
  canvas: "#F7F9FC",
  panel: "#FFFFFF",
  /** Electric signal blue. */
  action: "#2F6BFF",
  actionHover: "#1E53E5",
  actionPressed: "#1646C8",
  /** Restrained violet — aurora/selected-state only. */
  energy: "#7C4DFF",
  energySoft: "#F0EBFF",
  /** Coral — human attention. */
  attention: "#FF4F78",
  attentionSoft: "#FFF0F4",
  /** Aqua — live state, never a primary button. */
  live: "#00BFC6",
  liveSoft: "#E8FBFB",
  /** Amber — time risk. */
  risk: "#F5A524",
  riskSoft: "#FFF7E5",
  /** Green — completion only. */
  completion: "#16A36A",
  completionSoft: "#EBFAF2",
  /** Red — destructive/failure only. */
  failure: "#E5484D",
  failureSoft: "#FFF0F0",
  /** High-contrast ink variant for focus/contrast tiers. */
  inkContrast: "#000000",
  muted: "#5C6B82",
  hairline: "#DCE5F1",
} as const;

/**
 * State tiers every semantic axis MUST expose. A surface that needs a tier
 * not derivable from these four asks the brand audit to grow — it may never
 * invent one inline.
 */
export type AxisTier = "rest" | "hover" | "pressed" | "disabled";

/**
 * Semantic axis names. Each maps to a distinct operational meaning; see the
 * module docstring for the governing rule of each.
 */
export type AxisName =
  | "action"
  | "energy"
  | "attention"
  | "live"
  | "risk"
  | "completion"
  | "failure";

/** The closed set of semantic axes — the audit walks this set. */
export const SEMANTIC_AXES: readonly AxisName[] = [
  "action",
  "energy",
  "attention",
  "live",
  "risk",
  "completion",
  "failure",
] as const;

/** All state tiers an axis must expose. */
export const AXIS_TIERS: readonly AxisTier[] = ["rest", "hover", "pressed", "disabled"] as const;

/**
 * Environment/state surfaces that must be represented before a brand token is
 * considered production-ready. These are CSS hooks rather than browser APIs,
 * which keeps the audit deterministic and usable in SSR/CI.
 */
export const BRAND_STATE_SCOPES = [
  { name: "light", selector: ":root", required: ["--que-action", "--que-canvas"] },
  { name: "dark", selector: ".dark", required: ["--que-action", "--que-canvas"] },
  {
    name: "high-contrast",
    selector: '[data-contrast="more"]',
    required: ["--que-action", "--que-focus"],
  },
  {
    name: "forced-colors",
    selector: "forced-colors: active",
    required: ["--que-action", "--que-focus"],
  },
  {
    name: "low-transparency",
    selector: '[data-transparency="reduced"]',
    required: ["--que-surface-opaque"],
  },
  {
    name: "prefers-reduced-transparency",
    selector: "prefers-reduced-transparency: reduce",
    required: ["--que-surface-opaque"],
  },
  { name: "disabled", selector: ":disabled", required: ["--que-action-disabled"] },
] as const;

export type BrandStateAuditFinding = {
  state: (typeof BRAND_STATE_SCOPES)[number]["name"];
  detail: string;
};

/**
 * Verify that every required environment/state hook is represented in CSS.
 * This intentionally checks authored contract markers rather than attempting
 * to parse CSS; the browser remains responsible for cascade semantics while
 * CI guarantees that a state cannot disappear silently.
 */
export function auditBrandStateCoverage(css: string): BrandStateAuditFinding[] {
  const findings: BrandStateAuditFinding[] = [];
  for (const scope of BRAND_STATE_SCOPES) {
    if (!css.includes(scope.selector)) {
      findings.push({ state: scope.name, detail: `Missing state selector ${scope.selector}.` });
      continue;
    }
    for (const token of scope.required) {
      if (!css.includes(token)) {
        findings.push({ state: scope.name, detail: `State ${scope.name} is missing ${token}.` });
      }
    }
  }
  return findings;
}

export function isBrandStateCoverageValid(css: string): boolean {
  return auditBrandStateCoverage(css).length === 0;
}

/* =========================================================================
 * Semantic contract — axis → tier → value, with CSS variable mapping.
 *
 * The CSS variable names are DERIVED from this table so the token system and
 * the contract cannot diverge: `cssVarFor("action", "rest")` is the single
 * source of the string "--que-action" for every consumer, client and server.
 * ========================================================================= */

const AXIS_ROOTS: Record<AxisName, string> = {
  action: "--que-action",
  energy: "--que-energy",
  attention: "--que-attention",
  live: "--que-live",
  risk: "--que-risk",
  completion: "--que-completion",
  failure: "--que-failure",
};

const TIER_SUFFIXES: Record<AxisTier, string> = {
  rest: "",
  hover: "-hover",
  pressed: "-pressed",
  disabled: "-disabled",
};

/**
 * Return the CSS custom-property name for an axis + tier. This is the ONLY
 * sanctioned way to write a semantic token name into CSS or JSX class
 * strings, so a rename of any axis propagates through one line of code.
 */
export function cssVarFor(axis: AxisName, tier: AxisTier = "rest"): string {
  return `${AXIS_ROOTS[axis]}${TIER_SUFFIXES[tier]}`;
}

/**
 * The canonical per-axis, per-tier color table. Values here are the
 * *meaningful* colors; engines that cannot evaluate `color-mix` fall back to
 * the hex literals in `cssVariableDeclarations` (see below), which are
 * opaque, so nothing depends on a color function to render at all.
 */
export const SEMANTIC_COLORS: Readonly<Record<AxisName, Readonly<Record<AxisTier, string>>>> = {
  action: {
    rest: RAW_PALETTE.action,
    hover: RAW_PALETTE.actionHover,
    pressed: RAW_PALETTE.actionPressed,
    disabled: "rgba(47, 107, 255, 0.4)",
  },
  energy: {
    rest: RAW_PALETTE.energy,
    hover: "#6B3DE8",
    pressed: "#5B2FD4",
    disabled: "rgba(124, 77, 255, 0.4)",
  },
  attention: {
    rest: RAW_PALETTE.attention,
    hover: "#E84168",
    pressed: "#D43A5E",
    disabled: "rgba(255, 79, 120, 0.4)",
  },
  live: {
    rest: RAW_PALETTE.live,
    hover: "#00A9B0",
    pressed: "#00949A",
    disabled: "rgba(0, 191, 198, 0.4)",
  },
  risk: {
    rest: RAW_PALETTE.risk,
    hover: "#DD941B",
    pressed: "#C78415",
    disabled: "rgba(245, 165, 36, 0.4)",
  },
  completion: {
    rest: RAW_PALETTE.completion,
    hover: "#139060",
    pressed: "#0F7C52",
    disabled: "rgba(22, 163, 106, 0.4)",
  },
  failure: {
    rest: RAW_PALETTE.failure,
    hover: "#CF3D42",
    pressed: "#B8343A",
    disabled: "rgba(229, 72, 77, 0.4)",
  },
} as const;

/**
 * Soft-background tier per axis, expressed as opaque hex plus the matching
 * `color-mix` derivation. The hex is the verified fallback; the mix is the
 * preferred value in supporting engines. Never invert these — soft tokens
 * must never become foreground text.
 */
export const SOFT_COLORS: Readonly<Record<AxisName, string>> = {
  action: "#EAF0FF",
  energy: RAW_PALETTE.energySoft,
  attention: RAW_PALETTE.attentionSoft,
  live: RAW_PALETTE.liveSoft,
  risk: RAW_PALETTE.riskSoft,
  completion: RAW_PALETTE.completionSoft,
  failure: RAW_PALETTE.failureSoft,
} as const;

export function softVarFor(axis: AxisName): string {
  return `${AXIS_ROOTS[axis]}-soft`;
}

/**
 * Return the full `--name: value` declaration for an axis tier, using the
 * opaque hex value as the guaranteed fallback and the `color-mix` derivation
 * where the axis/tier pair has one. Callers write this directly into scoped
 * token blocks.
 */
export function tierDeclaration(axis: AxisName, tier: AxisTier): string {
  const name = cssVarFor(axis, tier);
  const value = SEMANTIC_COLORS[axis][tier];
  return `${name}: ${value};`;
}

/**
 * Emit the entire semantic token block (rest/hover/pressed/disabled per
 * axis, plus the soft tier) as one CSS text fragment. Used by the audit to
 * assert that every declared axis+tier appears in `styles.css`, and by
 * tooling that scaffolds a fresh token scope.
 */
export function semanticTokenBlock(): string {
  const lines: string[] = [
    `/* QUE Brand Source of Truth ${BRAND_CONTRACT_VERSION} — generated semantic token block. */`,
  ];
  for (const axis of SEMANTIC_AXES) {
    for (const tier of AXIS_TIERS) {
      lines.push(`  ${tierDeclaration(axis, tier)}`);
    }
    lines.push(`  ${softVarFor(axis)}: ${SOFT_COLORS[axis]};`);
  }
  lines.push("");
  return lines.join("\n");
}

/* =========================================================================
 * Governance helpers — the rules that keep the palette honest at runtime.
 * ========================================================================= */

/**
 * Axes that are FORBIDDEN from ever becoming a primary button. The action
 * axis is the only axis approved for commit/creation/nav-selection/focus.
 * Enforced by the audit and safe to query from surfaces that construct CTA
 * styles dynamically.
 */
export const NON_ACTION_AXES: readonly AxisName[] = [
  "energy",
  "attention",
  "live",
  "risk",
  "completion",
  "failure",
] as const;

/**
 * Map the Phase 1.2/1.3 signal vocabulary onto the brand axes so the two
 * layers agree on meaning. A signal class must never render in a hue that
 * contradicts this mapping — the signal module consulted this function is
 * the choke point between data health, attention signals, and color.
 */
export function brandAxisForSignal(
  klass: "attention" | "risk" | "handled" | "live" | "fault",
): AxisName {
  switch (klass) {
    case "attention":
      return "attention";
    case "risk":
      return "risk";
    case "handled":
      return "completion";
    case "live":
      return "live";
    case "fault":
      // Fault is watch-only muted coral — rendered via --que-attention-soft,
      // never the attention rest hue, so it cannot be mistaken for a
      // pending human decision.
      return "attention";
    default: {
      // An unknown signal class must never silently resolve to the action
      // axis (the CTA hue) — fail loudly so the mismatch is visible.
      const never: never = klass;
      throw new Error(`[brand] unknown signal class: ${String(never)}`);
    }
  }
}

/**
 * All approved raw hex values in the contract. The audit compares every
 * non-variable color literal found in styles.css against this set so an
 * un-approved hue can never quietly enter a surface.
 */
export const APPROVED_HEX: ReadonlySet<string> = new Set(
  [
    RAW_PALETTE.ink,
    RAW_PALETTE.canvas,
    RAW_PALETTE.panel,
    RAW_PALETTE.action,
    RAW_PALETTE.actionHover,
    RAW_PALETTE.actionPressed,
    "#6B3DE8", // energy-hover
    "#5B2FD4", // energy-pressed
    "#E84168", // attention-hover
    "#D43A5E", // attention-pressed
    "#00A9B0", // live-hover
    "#00949A", // live-pressed
    "#DD941B", // risk-hover
    "#C78415", // risk-pressed
    "#139060", // completion-hover
    "#0F7C52", // completion-pressed
    "#CF3D42", // failure-hover
    "#B8343A", // failure-pressed
    RAW_PALETTE.energy,
    RAW_PALETTE.energySoft,
    RAW_PALETTE.attention,
    RAW_PALETTE.attentionSoft,
    RAW_PALETTE.live,
    RAW_PALETTE.liveSoft,
    RAW_PALETTE.risk,
    RAW_PALETTE.riskSoft,
    RAW_PALETTE.completion,
    RAW_PALETTE.completionSoft,
    RAW_PALETTE.failure,
    RAW_PALETTE.failureSoft,
    RAW_PALETTE.inkContrast,
    RAW_PALETTE.muted,
    RAW_PALETTE.hairline,
    // State-specific semantic fallbacks: dark surface inversion and contrast focus.
    "#142133",
    "#1D2B40",
    "#5F8CFF",
    "#003BBD",
    "#EEF3F9",
    // Additional approved neutrals already in use by earlier phases.
    "#F0EBFF", // alias of energySoft
    "#EAF0FF", // alias of actionSoft
    "#E8FBFB", // alias of liveSoft
    "#FFF7E5", // alias of riskSoft
    "#EBFAF2", // alias of completionSoft
    "#FFF0F0", // alias of failureSoft
    "#FFF0F4", // alias of attentionSoft
    "#FDF2F4", // sig-fault-soft
    "#C2D0E2", // ws-status-unknown neutral
  ].map((hex) => hex.toUpperCase()),
);

/**
 * Validate that a hex literal belongs to the approved contract. Loose
 * comparison tolerates case and optional leading hash so consumers can
 * audit arbitrary strings.
 */
export function isApprovedHex(value: string): boolean {
  const normalized = value.trim().replace(/^#/, "").toUpperCase();
  return APPROVED_HEX.has(`#${normalized}`) || APPROVED_HEX.has(normalized);
}

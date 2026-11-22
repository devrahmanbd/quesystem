/**
 * QUE Brand Source of Truth — version 3.0.0 ("Warm Operational Precision")
 *
 * This is the single binding contract for every product surface. It exists
 * so the design system can never drift back into competing palettes: the
 * landing, the subscriber workspace, and metadata generators all read their
 * color vocabulary from this module, and the static brand audit in
 * `tests/unit/brand.test.ts` mechanically enforces that `styles.css`
 * implements every axis and state tier declared here.
 *
 * v3.0 (2026-11-22) supersedes v2.1.0 — the v2 to v3 migration, in words:
 * warm paper canvas replaces the cold slate canvas; the ink deepens
 * slightly; the action blue deepens to indigo with real contrast margin;
 * the violet energy axis and its aurora halo are DELETED (a second accent
 * competing with action); live moves from aqua to deep teal and its mint
 * wash is deleted; the status axes are re-valued deeper so dots and spines
 * read at small sizes, and each gains a `text` variant that is the ONLY
 * variant used for words on its soft background; the dark scope is DELETED
 * (light-only; dark mode is a future product decision, not a skin token).
 * Token names are kept except where the contract deletes them; values
 * change per the contract tables. The full tables live in
 * `~/workspace/que-core-first/workspace/skin-system.md` (§4).
 *
 * Governing rules (contract §4):
 *   Base | deep ink, warm paper canvas, white panel
 *   Primary action | indigo — commit, creation, nav selection, visible
 *                    keyboard focus ONLY. The only chrome accent.
 *   Human attention | deep coral — required human review/follow-up
 *   Live state | deep teal — sync, capacity, live workline; NEVER a button
 *   Time risk | deep amber — due soon, scheduling risk, capacity conflict
 *   Completion | deep green — confirmation/completion ONLY; not a brand color
 *   Destructive/failure | deep red — errors, irreversible actions, failure
 *
 * Filled status chips use the `text` variant as the fill; `rest` is for
 * dots and spines only (white text on the live and attention rests fails
 * contrast). Soft tokens must never become foreground text.
 *
 * Every axis below carries the SAME four state tiers (rest / hover / pressed
 * / disabled) plus soft-background and text tiers, because a token that
 * has no disabled or contrast derivation will inevitably be improvised at
 * the call site — and improvised tokens are how competing palettes are born.
 *
 * @module src/lib/brand
 */

/**
 * Brand contract version. Bump this (semver) whenever a token, axis, or rule
 * below changes; the audit test and any consuming pipeline can pin to a
 * version so brand-breaking diffs are caught before merge.
 */
export const BRAND_CONTRACT_VERSION = "3.0.0";

/* =========================================================================
 * Raw palette — named hues, NOT semantic meaning. Callers should almost
 * never import these directly; they exist so the semantic axes below have
 * stable, auditable source values.
 * ========================================================================= */

export const RAW_PALETTE = {
  ink: "#0B1728",
  canvas: "#F5F5F2",
  panel: "#FFFFFF",
  /** Warm tonal steps (depth ladder, §4.1). */
  surface2: "#EDEDE8",
  surface3: "#DFDFD8",
  surfaceWarm: "#FBFBF9",
  gridline: "#ECECE6",
  rowHover: "#FAFAF8",
  /** Indigo action — the only chrome accent. */
  action: "#2E4BE6",
  actionHover: "#2440C4",
  actionPressed: "#1D35A3",
  actionSoft: "#E9EDFF",
  /** Action hue for use ON the dark rail. */
  actionInk: "#8FA9FF",
  /** Deep coral — human attention. */
  attention: "#EE3D68",
  attentionSoft: "#FDEEF2",
  attentionText: "#A42344",
  /** Deep teal — live state, never a primary button. */
  live: "#0B8A7A",
  liveSoft: "#E5F3F0",
  liveText: "#065F54",
  /** Deep amber — time risk. */
  risk: "#E09112",
  riskSoft: "#FBF1DC",
  riskText: "#7A4D05",
  riskBorder: "#E3C98F",
  /** Deep green — completion only. */
  completion: "#158052",
  completionSoft: "#E6F4EC",
  completionText: "#0C5A38",
  /** Deep red — destructive/failure only. */
  failure: "#D92D32",
  failureSoft: "#FDECEC",
  failureText: "#9E1B1F",
  /** High-contrast ink variant for focus/contrast tiers. */
  inkContrast: "#000000",
  muted: "#5B6779",
  subtle: "#646E80",
  disabled: "#A6AEBB",
  hairline: "#E5E5DE",
  borderStrong: "#C6CBD3",
  /** Rail (dark) tokens — the rail background IS the brand ink. */
  onInk: "#F2F5F9",
  onInkMuted: "#9AA7BB",
  onInkFaint: "#8593A8",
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
  | "attention"
  | "live"
  | "risk"
  | "completion"
  | "failure";

/** The closed set of semantic axes — the audit walks this set. */
export const SEMANTIC_AXES: readonly AxisName[] = [
  "action",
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
 *
 * v3.0 ships a light-only workspace: the `dark` scope is DELETED (dark mode
 * is a future product decision, not a skin token). High-contrast and
 * forced-colors scopes are KEPT.
 */
export const BRAND_STATE_SCOPES = [
  { name: "light", selector: ":root", required: ["--que-action", "--que-canvas"] },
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
    disabled: "rgba(46, 75, 230, 0.4)",
  },
  attention: {
    rest: RAW_PALETTE.attention,
    hover: "#D92F5A",
    pressed: "#BC2549",
    disabled: "rgba(238, 61, 104, 0.4)",
  },
  live: {
    rest: RAW_PALETTE.live,
    hover: "#097A6C",
    pressed: "#07685C",
    disabled: "rgba(11, 138, 122, 0.4)",
  },
  risk: {
    rest: RAW_PALETTE.risk,
    hover: "#C07E0D",
    pressed: "#A66E0B",
    disabled: "rgba(224, 145, 18, 0.4)",
  },
  completion: {
    rest: RAW_PALETTE.completion,
    hover: "#116E45",
    pressed: "#0E5C3A",
    disabled: "rgba(21, 128, 82, 0.4)",
  },
  failure: {
    rest: RAW_PALETTE.failure,
    hover: "#C02529",
    pressed: "#A81F23",
    disabled: "rgba(217, 45, 50, 0.4)",
  },
} as const;

/**
 * Soft-background tier per axis, expressed as opaque hex. The hex is the
 * verified value; soft tokens must never become foreground text.
 */
export const SOFT_COLORS: Readonly<Record<AxisName, string>> = {
  action: RAW_PALETTE.actionSoft,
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
 * Text tier per axis — the ONLY variant used for words on that axis's soft
 * background. Each passes AA against its soft (6.44–7.30:1, §4.6).
 */
export const TEXT_COLORS: Readonly<Record<AxisName, string>> = {
  action: RAW_PALETTE.action,
  attention: RAW_PALETTE.attentionText,
  live: RAW_PALETTE.liveText,
  risk: RAW_PALETTE.riskText,
  completion: RAW_PALETTE.completionText,
  failure: RAW_PALETTE.failureText,
} as const;

export function textVarFor(axis: AxisName): string {
  return `${AXIS_ROOTS[axis]}-text`;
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
 * axis, plus the soft and text tiers) as one CSS text fragment. Used by the
 * audit to assert that every declared axis+tier appears in `styles.css`,
 * and by tooling that scaffolds a fresh token scope.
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
    lines.push(`  ${textVarFor(axis)}: ${TEXT_COLORS[axis]};`);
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
      // Fault is watch-only muted coral — rendered via --sig-fault-soft,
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
    RAW_PALETTE.surface2,
    RAW_PALETTE.surface3,
    RAW_PALETTE.surfaceWarm,
    RAW_PALETTE.gridline,
    RAW_PALETTE.rowHover,
    RAW_PALETTE.action,
    RAW_PALETTE.actionHover,
    RAW_PALETTE.actionPressed,
    RAW_PALETTE.actionSoft,
    RAW_PALETTE.actionInk,
    "#D92F5A", // attention-hover
    "#BC2549", // attention-pressed
    "#097A6C", // live-hover
    "#07685C", // live-pressed
    "#C07E0D", // risk-hover
    "#A66E0B", // risk-pressed
    "#116E45", // completion-hover
    "#0E5C3A", // completion-pressed
    "#C02529", // failure-hover
    "#A81F23", // failure-pressed
    RAW_PALETTE.attention,
    RAW_PALETTE.attentionSoft,
    RAW_PALETTE.attentionText,
    RAW_PALETTE.live,
    RAW_PALETTE.liveSoft,
    RAW_PALETTE.liveText,
    RAW_PALETTE.risk,
    RAW_PALETTE.riskSoft,
    RAW_PALETTE.riskText,
    RAW_PALETTE.riskBorder,
    RAW_PALETTE.completion,
    RAW_PALETTE.completionSoft,
    RAW_PALETTE.completionText,
    RAW_PALETTE.failure,
    RAW_PALETTE.failureSoft,
    RAW_PALETTE.failureText,
    RAW_PALETTE.inkContrast,
    RAW_PALETTE.muted,
    RAW_PALETTE.subtle,
    RAW_PALETTE.disabled,
    RAW_PALETTE.hairline,
    RAW_PALETTE.borderStrong,
    RAW_PALETTE.onInk,
    RAW_PALETTE.onInkMuted,
    RAW_PALETTE.onInkFaint,
    // High-contrast focus (kept from v2.1, §10).
    "#003BBD",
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

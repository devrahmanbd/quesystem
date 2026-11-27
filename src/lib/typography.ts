/**
 * QUE Typography Source of Truth — version 2.3.0
 *
 * One closed system for what every character on a QUE surface looks like.
 * Together with `src/lib/brand.ts` (color), this completes the §2 foundation
 * of the Prism Control plan: a color means one thing, and a type role means
 * one thing, on every product surface.
 *
 * §2.2 decisions (TODO.md §2.2), extended by the QUE Workspace Design
 * contract (docs/WORKSPACE-DESIGN.md) in 2.3.0:
 *
 *   Display hierarchy | Sora   — page titles, section headings
 *   Interface reading | Manrope — body copy, labels, buttons, forms,
 *                       navigation, and object/item headings
 *   Data rhythm       | JetBrains Mono — time, IDs, counters, timestamps,
 *                       currency, percentages, compact status metadata ONLY.
 *                       A figure must never render in a proportional face,
 *                       because proportional digits jitter while scanning.
 *
 * 2.3.0 adds the roles the Workspace Design contract requires and v2.2.0
 * could not express: a 30px workspace page title, 14/500 navigation,
 * 14/600 CTA, 14/500 mono operational data, and 12/500 tertiary metadata;
 * object-title is Manrope 16/600 (it was Sora 18/700, the wrong family
 * and size for an object heading).
 *
 * Rules enforced mechanically by `tests/unit/typography.test.ts`:
 *   1. Every role maps to exactly one approved family + approved fallback stack.
 *   2. Every size in the type scale derives from the one strict scale below —
 *      no ad-hoc `font-size` may be authored outside the scale classes.
 *   3. Tabular numerals are only legitimate inside declared data roles.
 *   4. No deprecated family (Inter, Instrument, generic serifs in operational
 *      screens) may appear in any font stack.
 *
 * Font files are self-hosted in `public/fonts/` (no Google Fonts CDN, no
 * runtime request to a third party). `@font-face` declarations live at the
 * top of `src/styles.css`; the preload list in `src/routes/__root.tsx` is
 * kept in sync with the families the shell actually paints first.
 *
 * @module src/lib/typography
 */

/**
 * Typography contract version. Bump (semver) whenever a role, family, weight,
 * scale step, or forbidden-phrase rule changes; the audit pins to it so
 * type-system drift is caught before merge.
 */
export const TYPOGRAPHY_CONTRACT_VERSION = "2.3.0";

/* =========================================================================
 * Font roles — family + fallback stack per role.
 *
 * The fallback stack is ordered so the visual rhythm survives an unloaded
 * webfont (swap), and so a browser that does not know a family name never
 * silently falls back to a deprecated or serif face in an operational screen.
 * ========================================================================= */

export type FontRole = "display" | "body" | "mono";

export interface FontRoleSpec {
  /** Canonical family name, must match the @font-face declaration. */
  family: string;
  /** Ordered fallback stack; system-ui before generic sans-serif. */
  fallbacks: readonly string[];
  /** Weights this role is allowed to render at (matched to self-hosted faces). */
  weights: readonly number[];
}

export const FONT_ROLES: Readonly<Record<FontRole, FontRoleSpec>> = {
  display: {
    family: "Sora",
    fallbacks: ["system-ui", "-apple-system", "sans-serif"],
    weights: [400, 500, 600, 700, 800],
  },
  body: {
    family: "Manrope",
    fallbacks: ["system-ui", "-apple-system", "sans-serif"],
    weights: [400, 500, 600, 700],
  },
  mono: {
    family: "JetBrains Mono",
    fallbacks: ["ui-monospace", "monospace"],
    weights: [400, 500, 600],
  },
} as const;

/**
 * The only sanctioned way to ask "what font stack does role X use", so a
 * family rename propagates through this one module.
 */
export function fontStackFor(role: FontRole): string {
  const spec = FONT_ROLES[role];
  return `"${spec.family}", ${spec.fallbacks.join(", ")}`;
}

/* =========================================================================
 * Type scale — one strict scale for every typographic job.
 *
 * Operational surfaces (workspace, account) live on the compact half
 * (meta → title-md). The landing uses the full editorial range. Sizes are
 * rem so they honor the user's base font preference; line-heights are
 * unitless ratios except the display pair, which needs pixel-anchored
 * optical sizing on big text.
 * ========================================================================= */

export type TypeScaleStep =
  | "meta"
  | "label"
  | "data-label"
  | "tertiary"
  | "body-sm"
  | "body"
  | "nav"
  | "cta"
  | "data"
  | "body-lg"
  | "object-title"
  | "page-title-md"
  | "page-title"
  | "page-title-lg";

export interface TypeScaleEntry {
  sizeRem: number;
  /** Unitless line-height ratio; a 0 means "use the role's default". */
  lineHeight: number;
  role: FontRole;
  weight: number;
  letterSpacingEm: number;
  tabular: boolean;
  /** Surfaces where this step is sanctioned. */
  surfaces: readonly ("workspace" | "landing" | "both")[];
}

export const TYPE_SCALE: Readonly<Record<TypeScaleStep, TypeScaleEntry>> = {
  meta: {
    sizeRem: 0.6875,
    lineHeight: 1.2,
    role: "mono",
    weight: 500,
    letterSpacingEm: 0.04,
    tabular: true,
    surfaces: ["workspace", "landing"],
  },
  label: {
    sizeRem: 0.75,
    lineHeight: 1.3,
    role: "body",
    weight: 600,
    letterSpacingEm: 0.06,
    tabular: false,
    surfaces: ["workspace", "landing"],
  },
  "data-label": {
    sizeRem: 0.6875,
    lineHeight: 1.3,
    role: "body",
    weight: 700,
    letterSpacingEm: 0.08,
    tabular: false,
    surfaces: ["workspace", "landing"],
  },
  /**
   * Workspace Design contract — tertiary metadata. Manrope 12/500 for
   * non-critical metadata only. Never for customer names, appointment
   * state, navigation, or any decision-critical information.
   */
  tertiary: {
    sizeRem: 0.75,
    lineHeight: 1.4,
    role: "body",
    weight: 500,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace"],
  },
  "body-sm": {
    sizeRem: 0.8125,
    lineHeight: 1.4,
    role: "body",
    weight: 400,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace", "landing"],
  },
  body: {
    sizeRem: 0.875,
    lineHeight: 1.5,
    role: "body",
    weight: 400,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace", "landing"],
  },
  /**
   * Workspace Design contract — navigation. Manrope 14/500 (active 600,
   * applied by the active state, not a second step).
   */
  nav: {
    sizeRem: 0.875,
    lineHeight: 1.4,
    role: "body",
    weight: 500,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace"],
  },
  /**
   * Workspace Design contract — primary / secondary CTA labels.
   * Manrope 14/600, sentence case.
   */
  cta: {
    sizeRem: 0.875,
    lineHeight: 1.25,
    role: "body",
    weight: 600,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace"],
  },
  /**
   * Workspace Design contract — operational data. JetBrains Mono 14/500,
   * tabular: times, counts, references, currency, measured values.
   * The only 14px mono step; `meta` stays the 11px compact-status step
   * and must never carry decision-critical figures.
   */
  data: {
    sizeRem: 0.875,
    lineHeight: 1.4,
    role: "mono",
    weight: 500,
    letterSpacingEm: 0,
    tabular: true,
    surfaces: ["workspace"],
  },
  "body-lg": {
    sizeRem: 1,
    lineHeight: 1.5,
    role: "body",
    weight: 400,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace", "landing"],
  },
  /**
   * Workspace Design contract — object / item heading. Manrope 16/600
   * for customer, service, and task titles. (v2.2.0 had Sora 18/700
   * here — the wrong family and size for an object heading.)
   */
  "object-title": {
    sizeRem: 1,
    lineHeight: 1.3,
    role: "body",
    weight: 600,
    letterSpacingEm: 0,
    tabular: false,
    surfaces: ["workspace", "landing"],
  },
  "page-title-md": {
    sizeRem: 1.75,
    lineHeight: 1.15,
    role: "display",
    weight: 700,
    letterSpacingEm: -0.02,
    tabular: false,
    surfaces: ["landing"],
  },
  /**
   * Workspace Design contract — workspace page title. Sora 30/700, the
   * one page-level H1. (v2.2.0 had no 30px step; the nearest was the
   * landing-only 28px page-title-md.)
   */
  "page-title": {
    sizeRem: 1.875,
    lineHeight: 1.2,
    role: "display",
    weight: 700,
    letterSpacingEm: -0.02,
    tabular: false,
    surfaces: ["workspace"],
  },
  "page-title-lg": {
    sizeRem: 2.75,
    lineHeight: 1.06,
    role: "display",
    weight: 800,
    letterSpacingEm: -0.025,
    tabular: false,
    surfaces: ["landing"],
  },
} as const;

/**
 * CSS custom property name for a scale step — the single sanctioned way to
 * write a type-scale token name anywhere in the codebase.
 */
export function scaleVarFor(step: TypeScaleStep): string {
  return `--que-scale-${step}`;
}

/**
 * Emit the complete type-scale token block as CSS text. Consumed by the
 * audit and by tooling that scaffolds a fresh scope.
 */
export function typeScaleTokenBlock(): string {
  const lines: string[] = [
    `/* QUE Typography Source of Truth ${TYPOGRAPHY_CONTRACT_VERSION} — generated type scale block. */`,
  ];
  for (const step of TYPE_SCALE_STEPS) {
    const entry = TYPE_SCALE[step];
    lines.push(`  ${scaleVarFor(step)}-size: ${entry.sizeRem}rem;`);
    lines.push(`  ${scaleVarFor(step)}-lh: ${entry.lineHeight};`);
    lines.push(`  ${scaleVarFor(step)}-tracking: ${entry.letterSpacingEm}em;`);
  }
  lines.push("");
  return lines.join("\n");
}

/** Stable iteration order for the scale, used by generators and audits. */
export const TYPE_SCALE_STEPS: readonly TypeScaleStep[] = [
  "meta",
  "data-label",
  "label",
  "tertiary",
  "body-sm",
  "body",
  "nav",
  "cta",
  "data",
  "body-lg",
  "object-title",
  "page-title-md",
  "page-title",
  "page-title-lg",
] as const;

/* =========================================================================
 * Tabular numerals — where digits must never jitter.
 *
 * Proportional digits reflow horizontally as values change; on a live
 * workline, a price or a clock that wobbles costs the operator attention.
 * Only these roles may set `font-variant-numeric: tabular-nums`.
 * ========================================================================= */

export type TabularRole =
  | "time"
  | "id"
  | "counter"
  | "timestamp"
  | "currency"
  | "percent"
  | "compact-status";

export const TABULAR_ROLES: readonly TabularRole[] = [
  "time",
  "id",
  "counter",
  "timestamp",
  "currency",
  "percent",
  "compact-status",
] as const;

export function tabularVarFor(role: TabularRole): string {
  return `--que-tabular-${role}`;
}

/**
 * The CSS fragment that marks a role's tabular numerals as enforced. The
 * audit asserts the stylesheet contains this fragment for every declared
 * role, which is how "tabular only where declared" becomes mechanical.
 */
export function tabularDeclaration(role: TabularRole): string {
  return `${tabularVarFor(role)}: tabular-nums;`;
}

/**
 * Return the mono + tabular stack a data figure should render with. This is
 * the single sanctioned builder for a data figure style.
 */
export function dataFigureFont(role: TabularRole): {
  font: string;
  numeric: "tabular-nums";
} {
  return {
    font: fontStackFor("mono"),
    numeric: "tabular-nums" as const,
  };
}

/* =========================================================================
 * Governance — weights, forbidden families, and copy language.
 * ========================================================================= */

/**
 * Every weight rendered anywhere in the product MUST belong to this set,
 * because those are the exact faces self-hosted in `public/fonts/`. A weight
 * outside this set would silently synthesize a faux-bold and break the
 * rhythm the audit is meant to protect.
 */
export const APPROVED_FONT_WEIGHTS: ReadonlySet<number> = new Set([400, 500, 600, 700, 800]);

/**
 * Font families that must NEVER appear in an OPERATIONAL (workspace/product)
 * font stack. The copy-audit for fonts (the `fontFamilyAudit` test) greps for
 * these names so a reintroduced Instrument or Grotesk stack fails the build.
 *
 * Historical note: an R16 override (marketing v2.0.0) once sanctioned Inter
 * Tight / Inter on PUBLIC marketing surfaces. Phase 2.2 CLOSED that override
 * (`src/lib/typography.v2.ts` is now a compatibility facade resolving to the
 * canonical contract; its FORBIDDEN_MARKETING_FAMILIES are Inter Tight and
 * Inter). The audit (`tests/unit/typography.test.ts`) rejects Inter in the
 * complete product stylesheet — there is no marketing exception. Do not
 * reintroduce one without a contract version bump.
 */
export const FORBIDDEN_FONT_FAMILIES: readonly string[] = [
  "Inter",
  "Instrument Serif",
  "Instrument Sans",
  "Hanken Grotesk",
  "Space Grotesk",
  "Outfit",
];

/**
 * CSS variable names that operational surfaces must reference for fonts —
 * so an ad-hoc hardcoded stack in JSX or CSS is always visible as a drift.
 */
export const FONT_TOKENS: Readonly<Record<FontRole, string>> = {
  display: "--que-font-display",
  body: "--que-font-body",
  mono: "--que-font-mono",
};

export function fontTokenFor(role: FontRole): string {
  return FONT_TOKENS[role];
}

/* =========================================================================
 * Copy language audit — operational copy is direct, action-based language.
 *
 * Users manage bookings, resolve follow-up, and open a calendar. The product
 * never "activates a workflow artifact", "unlocks" something, or "leverages"
 * anything. This registry is the machine-readable version of §2.2's last
 * checklist item; the audit in typography.test.ts fails the build when any
 * phrase appears in a route or component.
 * ========================================================================= */

export interface CopyPhraseRule {
  phrase: string;
  category: "jargon" | "dark-pattern" | "fabricated-proof";
  /** Preferred replacement wording. */
  replacement: string;
}

export const FORBIDDEN_COPY_PHRASES: readonly CopyPhraseRule[] = [
  { phrase: "workflow artifact", category: "jargon", replacement: "the booking" },
  { phrase: "activate a workflow", category: "jargon", replacement: "set up" },
  { phrase: "unlocks", category: "jargon", replacement: "gets" },
  { phrase: "upgrade to unlock", category: "dark-pattern", replacement: "upgrade to get" },
  { phrase: "unlock this", category: "dark-pattern", replacement: "get this" },
  { phrase: "leverage", category: "jargon", replacement: "use" },
  { phrase: "seamlessly", category: "jargon", replacement: "directly" },
  { phrase: "empower", category: "jargon", replacement: "help" },
  { phrase: "revolutionize", category: "jargon", replacement: "change" },
  { phrase: "frictionless", category: "jargon", replacement: "fast" },
  { phrase: "synergy", category: "jargon", replacement: "the work" },
  { phrase: "next-generation", category: "fabricated-proof", replacement: "modern" },
] as const;

/**
 * Validate an arbitrary font-weight against the approved set. Surfaces that
 * compute weights dynamically must pass them through this gate.
 */
export function isApprovedWeight(weight: number): boolean {
  return APPROVED_FONT_WEIGHTS.has(weight);
}

/**
 * Check a font-family name against the forbidden registry. Loose comparison
 * so the audit catches the family even inside a larger stack string.
 */
export function isForbiddenFamily(stack: string): string | null {
  for (const family of FORBIDDEN_FONT_FAMILIES) {
    if (new RegExp(`\\b${family}\\b`, "i").test(stack)) {
      return family;
    }
  }
  return null;
}

/**
 * Scan source text for forbidden copy phrases. Returns every hit with its
 * location hint so the failure message points at the exact phrase.
 */
export function scanForbiddenPhrases(
  source: string,
): readonly { rule: CopyPhraseRule; index: number }[] {
  const lower = source.toLowerCase();
  const hits: { rule: CopyPhraseRule; index: number }[] = [];
  for (const rule of FORBIDDEN_COPY_PHRASES) {
    let idx = lower.indexOf(rule.phrase.toLowerCase());
    while (idx !== -1) {
      hits.push({ rule, index: idx });
      idx = lower.indexOf(rule.phrase.toLowerCase(), idx + 1);
    }
  }
  return hits;
}

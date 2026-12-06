/**
 * QUE Motion Color Contract — R16 §5 (MOTION_COLOR_CONTRACT_VERSION 1.0.0).
 *
 * The existing brand colors stay (R1.3 semantic contract is inviolable;
 * `src/lib/brand.ts` BRAND_CONTRACT_VERSION 2.1.0). R16 adds the marketing
 * material layer on top — and, because the two layers share one
 * stylesheet, the audit that separates them.
 *
 * Three laws:
 *
 *   1. The material tokens are CLOSED. Every glass/shine/ink/grid value on
 *      marketing surfaces must be one of the tokens exported by
 *      MATERIAL_TOKENS; ad-hoc rgba/hex values in component code are drift.
 *   2. No grey on marketing. The workspace `--que-surface-*` grey ramp
 *      never appears inside any `.que-public-*` rule; a marketing surface
 *      is either the deep canvas (`#070b14`), a glass fill, or one of the
 *      three aurora hues — never an office grey.
 *   3. Shine is white-alpha, never colored. The aurora hues (action
 *      #2F6BFF, energy #7C4DFF, live #00BFC6) remain the ONLY gradient
 *      sources (R2.1.1); sweep streaks are `rgba(255,255,255, x)`.
 *
 * @module src/lib/motion-colors
 */

export const MOTION_COLOR_CONTRACT_VERSION = "1.0.0";

/* =========================================================================
 * 1. The closed material token set — brand.ts v2 marketing surface.
 * ========================================================================= */

/**
 * The closed material token set. Values are pinned to the stylesheet's
 * `.que-glass-material` block (imagery-policy v1.0.0) plus the R16 §5
 * additions `--qp-ink-deep` and `--qp-grid` (marketing canvas and hero
 * hairline grid). The contract test asserts token↔value equality so CSS
 * and contract cannot diverge.
 */
export const MATERIAL_TOKENS: Readonly<Record<string, string>> = {
  "--qp-glass-bg": "rgba(255, 255, 255, 0.06)",
  "--qp-glass-border": "rgba(255, 255, 255, 0.14)",
  "--qp-glass-highlight": "rgba(255, 255, 255, 0.28)",
  "--qp-glass-shadow": "0 40px 80px rgba(0, 0, 0, 0.5)",
  "--qp-glass-inner-glow": "0 1px 0 rgba(255, 255, 255, 0.22) inset",
  "--qp-glass-radius": "12px",
  "--qp-glass-blur": "16px",
  "--qp-ink-deep": "#070b14",
  "--qp-grid": "rgba(187, 208, 255, 0.06)",
} as const;

export const MATERIAL_TOKEN_NAMES = Object.keys(
  MATERIAL_TOKENS,
) as readonly (keyof typeof MATERIAL_TOKENS)[];

/**
 * The legacy workspace grey ramp that must never leak into marketing
 * scopes. The light `.que-public` surfaces (`#ffffff`, `#edf2f9`) are the
 * sanctioned R1.3 Prism palette and are explicitly lawful on marketing —
 * what is banned is the *workspace* surface tokens (`--que-surface-*`) and
 * their mid-grey literals inside marketing rules.
 */
export const FORBIDDEN_GREY_TOKENS: readonly string[] = [
  "--que-surface-50",
  "--que-surface-100",
  "--que-surface-200",
  "--que-surface-300",
  "--que-surface-400",
  "--que-surface-500",
  "--que-surface-600",
  "--que-surface-700",
  "--que-surface-800",
  "--que-surface-900",
  "--que-surface-950",
  "#94a3b8",
  "#64748b",
  "#475569",
  "#334155",
  "#1e293b",
] as const;

/** Closed gradient source list — the ONLY colored gradients allowed on marketing. */
export const SANCTIONED_GRADIENT_SOURCES: readonly string[] = [
  "#2F6BFF", // action
  "#7C4DFF", // energy
  "#00BFC6", // live
  "rgba(47, 107, 255",
  "rgba(124, 77, 255",
  "rgba(0, 191, 198",
] as const;

/** Shine streaks are white-alpha only — no hue may sit inside the sweep. */
export const SHINE_FORBIDDEN_ALPHA_PATTERNS: readonly string[] = [
  "rgba(47, 107, 255",
  "rgba(124, 77, 255",
  "rgba(0, 191, 198",
  "#2F6BFF",
  "#7C4DFF",
  "#00BFC6",
] as const;

/* =========================================================================
 * 2. The no-grey audit — brand surfaces are inviolable, marketing is
 *    audited as text (the same pattern as aurora-policy.ts).
 * ========================================================================= */

export type GreyLeakFinding = {
  rule: string;
  tokenOrValue: string;
};

/**
 * Validate that no legacy grey surface token or literal appears inside a
 * marketing scope rule. Marketing scopes are identified by the closed
 * scope list below; everything else (workspace panels, tables, forms) is
 * untouched — workspace greys are lawful in the workspace.
 */
export const MARKETING_AUDIT_SCOPES: readonly string[] = [
  ".que-public-",
  ".que-landing-",
  ".que-glass-",
  ".que-bento-",
  ".que-lottie-",
  ".que-reveal",
  ".que-count-up",
  ".que-scrub-panel",
  ".que-shine",
  ".que-glass-material",
] as const;

/**
 * Scan one CSS rule block for grey leaks. Returns the first offending
 * workspace token or mid-grey literal, or null.
 */
export function findGreyLeakInRule(rule: string): string | null {
  const lower = rule.toLowerCase();
  // Longest-token-first: `--que-surface-500` must match before its prefix
  // `--que-surface-50`, otherwise a 500-class leak reports as 50-class.
  const sorted = [...FORBIDDEN_GREY_TOKENS].sort((a, b) => b.length - a.length);
  for (const grey of sorted) {
    if (lower.includes(grey.toLowerCase())) return grey;
  }
  // Mid-grey literal detection: workspace slate mid-tones only. The
  // sanctioned marketing values (#070b14 canvas, #ffffff/#edf2f9 light
  // surfaces) are never touched.
  const literalHits = lower.match(/#[0-9a-f]{3,8}\b/g) ?? [];
  for (const literal of literalHits) {
    const exact = literal.toLowerCase();
    for (const grey of ["#94a3b8", "#64748b", "#475569", "#334155", "#1e293b"]) {
      if (exact === grey) return grey;
    }
  }
  return null;
}

/**
 * Full stylesheet scan: walk rule blocks; inside marketing scopes, every
 * declaration is checked for grey leaks. Comments and keyframe bodies are
 * excluded (documentation prose and animation frames are not rendered
 * surfaces).
 */
export function validateNoGreyOnMarketing(source: string): {
  valid: boolean;
  findings: GreyLeakFinding[];
} {
  const findings: GreyLeakFinding[] = [];
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const rulePattern = /([^{}@]+)\{([^{}]*)\}/g;
  for (const match of noComments.matchAll(rulePattern)) {
    const selector = match[1]?.trim() ?? "";
    const body = match[2] ?? "";
    const inMarketingScope = MARKETING_AUDIT_SCOPES.some((scope) => selector.includes(scope));
    if (!inMarketingScope) continue;
    const leak = findGreyLeakInRule(body);
    if (leak) {
      findings.push({ rule: selector, tokenOrValue: leak });
    }
  }
  return { valid: findings.length === 0, findings };
}

export function isMarketingGreyFree(source: string): boolean {
  return validateNoGreyOnMarketing(source).valid;
}

/* =========================================================================
 * 3. Material token resolution — the only sanctioned path from token to
 *    value for component code.
 * ========================================================================= */

/**
 * Resolve a material token to its pinned value. Returns null for any name
 * outside the closed set — a component that cannot resolve its own color
 * through this function is using ad-hoc values, which is drift.
 */
export function resolveMaterialToken(name: string): string | null {
  return MATERIAL_TOKENS[name as keyof typeof MATERIAL_TOKENS] ?? null;
}

/**
 * Build the CSS custom-property declaration for a material token. The
 * component layer may write `var(--qp-*)` references; the raw values must
 * come from this function or from the stylesheet block.
 */
export function materialDeclaration(token: keyof typeof MATERIAL_TOKENS): string {
  return `${token}: ${MATERIAL_TOKENS[token]};`;
}

export function isMaterialToken(name: string): boolean {
  return name in MATERIAL_TOKENS;
}

export default {
  MOTION_COLOR_CONTRACT_VERSION,
  MATERIAL_TOKENS,
  MATERIAL_TOKEN_NAMES,
  SANCTIONED_GRADIENT_SOURCES,
  SHINE_FORBIDDEN_ALPHA_PATTERNS,
  FORBIDDEN_GREY_TOKENS,
  MARKETING_AUDIT_SCOPES,
  findGreyLeakInRule,
  validateNoGreyOnMarketing,
  isMarketingGreyFree,
  resolveMaterialToken,
  materialDeclaration,
  isMaterialToken,
};

/**
 * QUE Aurora Containment Contract — version 2.2.0.
 *
 * The brand palette permits restrained atmospheric gradients only in the
 * workspace shell and selected high-level public focus areas. This contract
 * audits the authored stylesheet as text so a future component cannot quietly
 * introduce aurora texture into tables, forms, dialogs, destructive actions,
 * or every panel. It deliberately does not inspect SVG assets: logo and
 * favicon gradients are identity artwork governed by asset-policy.ts.
 */

export const AURORA_POLICY_CONTRACT_VERSION = "2.2.0" as const;

/** Declaration markers that identify atmospheric aurora treatment. */
export const AURORA_DECLARATION_MARKERS = [
  "radial-gradient(",
  "--que-aura-",
  "--qp-violet",
  "rgba(124, 77, 255",
] as const;

/** Selectors that are allowed to own an authored CSS gradient. */
export const AURORA_APPROVED_SELECTORS = [
  // Global material tokens; rendered surface ownership remains closed below.
  ":root",
  // Authenticated application shell and navigation hierarchy.
  ".workspace-shell::before",
  ".workspace-aurora",
  ".workspace-brand-mark::before",
  ".que-workspace .workspace-rail--atlas::before",
  ".workspace-sidebar",
  ".workspace-sidebar__brand-mark::before",
  ".workspace-command-navigator__backdrop",
  ".que-workspace",
  ".que-workspace .workspace-booking-attention",
  ".que-workspace .workspace-booking-operations",
  // Public focus, article, and conversion surfaces.
  ".que-public-hero__aurora",
  ".que-public-hero h1 em::after",
  ".que-public-signal",
  ".que-public-signal__glow",
  ".que-public-signal__now",
  ".que-public-signal__timeline span:first-child",
  ".que-public-signal__cards article.is-attention",
  ".que-public-proof-card",
  ".que-public-role-stack::before",
  ".que-public-plan.is-featured",
  ".que-public-conversion",
  ".que-public-conversion::before",
  ".phase-9-blog__hero",
  ".phase-9-article__hero",
  ".que-flagship",
  ".que-product-surface__fallback",
  ".que-flagship__hero",
  ".que-flagship__hero::after",
  ".que-flagship__section",
  ".que-flagship__chain-section",
  ".que-flagship__moments",
  ".que-site-palette",
  ".que-flagship .que-flagship__hero-aurora",
  ".que-auth__ambient",
] as const;

/** Surface markers where gradients are never lawful, even if nested. */
export const AURORA_FORBIDDEN_SURFACE_MARKERS = [
  ".workspace-table",
  ".workspace-form",
  ".workspace-dialog",
  ".workspace-destructive",
  ".workspace-panel",
  '[role="dialog"]',
  '[data-surface="destructive"]',
  '[data-surface="form"]',
  '[data-surface="table"]',
] as const;

export type AuroraGradientFinding = {
  selector: string;
  declaration: string;
  reason: "unapproved-selector" | "forbidden-surface";
};

export type AuroraPolicyReport = {
  valid: boolean;
  gradientSelectors: string[];
  findings: AuroraGradientFinding[];
};

/**
 * Extract authored CSS blocks that contain a gradient function.
 *
 * CSS declarations in this project are ordinary rule blocks; ignoring nested
 * braces keeps this audit deterministic and avoids treating keyframe bodies as
 * component selectors. The audit is intentionally conservative: an unusual
 * nested rule is reported rather than silently accepted.
 */
export function findAuroraGradientBlocks(source: string): Array<{ selector: string; declaration: string }> {
  const blocks: Array<{ selector: string; declaration: string }> = [];
  const seenSelectors = new Set<string>();
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of source.matchAll(rulePattern)) {
    const selector = match[1]?.trim();
    const declaration = match[2]?.trim();
    if (!selector || !declaration || !/gradient\s*\(/i.test(declaration)) continue;
    if (!AURORA_DECLARATION_MARKERS.some((marker) => declaration.includes(marker))) continue;
    if (/^@(?:media|supports|layer|keyframes|container|scope)\b/i.test(selector)) continue;
    // Gradient-bearing custom-property declarations are token definitions,
    // not surface uses: `--qp-shine: linear-gradient(...)` defines a
    // reusable token that the shine sweep later consumes via var(). The
    // audit skips any rule where every gradient line is a custom-property
    // declaration, so token vocabulary (which motion-colors.ts governs)
    // cannot be accused of aurora drift.
    const linesWithGradient = declaration.split(";").filter((d) =>
      /gradient\s*\(/i.test(d),
    );
    const gradientSurfaces = linesWithGradient.filter(
      (d) => !d.trim().startsWith("--"),
    );
    if (gradientSurfaces.length === 0) continue;
    // Stylesheet layers may intentionally refine the same approved owner. One
    // selector is one policy surface, so preserve its first authored gradient
    // as the deterministic audit representative rather than reporting it
    // repeatedly.
    if (seenSelectors.has(selector)) continue;
    seenSelectors.add(selector);
    blocks.push({ selector, declaration });
  }
  return blocks;
}

function containsApprovedSelector(selector: string): boolean {
  return AURORA_APPROVED_SELECTORS.some((approved) => selector.includes(approved));
}

function containsForbiddenSurface(selector: string): boolean {
  return AURORA_FORBIDDEN_SURFACE_MARKERS.some((marker) => selector.includes(marker));
}

/** Validate a stylesheet against the closed aurora placement policy. */
export function validateAuroraStylesheet(source: string): AuroraPolicyReport {
  const blocks = findAuroraGradientBlocks(source);
  const findings: AuroraGradientFinding[] = [];

  for (const block of blocks) {
    if (containsForbiddenSurface(block.selector)) {
      findings.push({ ...block, reason: "forbidden-surface" });
      continue;
    }
    if (!containsApprovedSelector(block.selector)) {
      findings.push({ ...block, reason: "unapproved-selector" });
    }
  }

  return {
    valid: findings.length === 0,
    gradientSelectors: blocks.map(({ selector }) => selector),
    findings,
  };
}

export function isAuroraPolicyValid(source: string): boolean {
  return validateAuroraStylesheet(source).valid;
}

export function isAuroraSelectorApproved(selector: string): boolean {
  return containsApprovedSelector(selector) && !containsForbiddenSurface(selector);
}

export const AURORA_POLICY_REQUIRED_TODO_TEXT =
  "Reserve the aurora for shell atmosphere, onboarding moments, and selected high-level focus areas" as const;

export const AURORA_POLICY_FORBIDDEN_TODO_TEXT =
  "Do not use gradient texture inside tables, forms, destructive dialogs, or every panel" as const;

export function isAuroraPolicyContractShapeValid(): boolean {
  return (
    AURORA_POLICY_CONTRACT_VERSION === "2.2.0" &&
    AURORA_DECLARATION_MARKERS.includes("radial-gradient(") &&
    AURORA_APPROVED_SELECTORS.includes(".workspace-aurora") &&
    AURORA_APPROVED_SELECTORS.includes(".que-public-hero__aurora") &&
    AURORA_FORBIDDEN_SURFACE_MARKERS.includes(".workspace-table") &&
    AURORA_FORBIDDEN_SURFACE_MARKERS.includes(".workspace-form")
  );
}

export default {
  AURORA_POLICY_CONTRACT_VERSION,
  AURORA_DECLARATION_MARKERS,
  AURORA_APPROVED_SELECTORS,
  AURORA_FORBIDDEN_SURFACE_MARKERS,
  validateAuroraStylesheet,
  isAuroraPolicyValid,
};

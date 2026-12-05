/**
 * QUE Layout Policy Contract — current component-owned architecture
 * (LAYOUT_POLICY_CONTRACT_VERSION 2.0.0).
 *
 * The ten-block grammar remains a documented composition vocabulary for
 * long-form generic marketing pages. It is not a universal source-of-truth
 * for every public route: current route components own their mounted layout
 * and responsive behavior, while marketing Markdown owns approved narrative.
 *
 * Four laws:
 *
 *   1. When a page explicitly adopts this grammar, its order is CLOSED and
 *      monotone: it may skip optional blocks but never reorder or invent
 *      blocks.
 *   2. Public route components, not editorial Markdown, declare actual
 *      mounted layout. Editorial files must not be treated as render plans.
 *   3. Proportions are pinned: hero 60/40 split, bento 2×2 anchor, zig-zag
 *      80px eye spacing, featured pricing card 4% taller, stats band ≥ 3
 *      columns.
 *   4. Grids and dividers come from the closed utility set
 *      (`que-grid`, `que-hairline-divider`, `que-eye-spacing`) — ad-hoc
 *      spacing arithmetic in components is drift.
 */

export const LAYOUT_POLICY_CONTRACT_VERSION = "2.0.0";

/* =========================================================================
 * 1. The closed block grammar.
 * ========================================================================= */

export const MARKETING_BLOCKS: readonly string[] = [
  "nav",
  "hero",
  "proof-strip",
  "feature-bento",
  "zigzag-deep-dive",
  "comparison-table",
  "stats-band",
  "pricing",
  "testimonials",
  "faq-final-cta",
] as const;

export type MarketingBlock = (typeof MARKETING_BLOCKS)[number];

/**
 * Blocks a page may skip. The hero, nav, and final CTA are never skippable —
 * a marketing page without an entrance, identity, or exit is drift.
 */
export const OPTIONAL_BLOCKS: readonly MarketingBlock[] = [
  "proof-strip",
  "feature-bento",
  "zigzag-deep-dive",
  "comparison-table",
  "stats-band",
  "pricing",
  "testimonials",
] as const;

export const NON_SKIPPABLE_BLOCKS: readonly MarketingBlock[] = [
  "nav",
  "hero",
  "faq-final-cta",
] as const;

/* =========================================================================
 * 2. Pinned proportions (the skeleton's arithmetic).
 * ========================================================================= */

export const SKELETON_PROPORTIONS = {
  /** Hero left/right copy split — 60% copy, 40% live product panel. */
  heroSplitLeftPct: 60,
  heroSplitRightPct: 40,
  /** The feature bento anchors on one 2×2 tile; the rest are 1×1. */
  bentoAnchorCols: 2,
  bentoAnchorRows: 2,
  /** Zig-zag eye spacing between alternating sections (px). */
  zigzagEyeSpacingPx: 80,
  /** Featured pricing card height premium (%). */
  pricingFeaturedTallerPct: 4,
  /** Stats band minimum columns. */
  statsMinColumns: 3,
  /** Scroll threshold at which nav turns to translucent glass (px). */
  navGlassScrollPx: 40,
  /** Pricing card count per pricing page. */
  pricingCardCount: 3,
} as const;

export type SkeletonProportions = typeof SKELETON_PROPORTIONS;

/* =========================================================================
 * 3. Validation — a declared skeleton must honor the grammar.
 * ========================================================================= */

export type LayoutFinding = {
  rule: "unknown-block" | "reorder" | "skip-required" | "duplicate-block" | "empty-skeleton";
  detail: string;
};

/**
 * Validate a declared block order against the closed grammar. Order must
 * be a subsequence of MARKETING_BLOCKS (skipping optional blocks is legal;
 * reordering or duplicating is drift).
 */
export function validateSkeleton(order: string[]): { valid: boolean; findings: LayoutFinding[] } {
  const findings: LayoutFinding[] = [];
  if (order.length === 0) {
    findings.push({ rule: "empty-skeleton", detail: "skeleton declares no blocks" });
    return { valid: false, findings };
  }
  const seen = new Set<string>();
  let cursor = 0;
  for (const block of order) {
    if (!MARKETING_BLOCKS.includes(block)) {
      findings.push({
        rule: "unknown-block",
        detail: `block "${block}" is not in the closed grammar`,
      });
      continue;
    }
    if (seen.has(block)) {
      findings.push({ rule: "duplicate-block", detail: `block "${block}" appears more than once` });
      continue;
    }
    seen.add(block);
    const idx = MARKETING_BLOCKS.indexOf(block);
    if (idx < cursor) {
      findings.push({ rule: "reorder", detail: `block "${block}" appears out of grammar order` });
    }
    cursor = Math.max(cursor, idx);
  }
  for (const required of NON_SKIPPABLE_BLOCKS) {
    if (!seen.has(required)) {
      findings.push({
        rule: "skip-required",
        detail: `non-skippable block "${required}" is missing`,
      });
    }
  }
  return { valid: findings.length === 0, findings };
}

export function isSkeletonValid(order: string[]): boolean {
  return validateSkeleton(order).valid;
}

/* =========================================================================
 * 4. Content-file skeleton coverage — the runner rule.
 * ========================================================================= */

/**
 * An explicit legacy skeleton line marker. A caller may declare the form:
 *
 *     Skeleton: nav → hero → proof-strip → feature-bento → zigzag-deep-dive
 *               → comparison-table → stats-band → pricing → testimonials
 *               → faq-final-cta
 *
 * `parseSkeletonLine` extracts the block order from such a line. A missing
 * marker only means that the source does not opt into this historic grammar;
 * it is not evidence that the mounted route is incomplete.
 */
export const SKELETON_LINE_PREFIX = "Skeleton:" as const;

export function parseSkeletonLine(content: string): string[] | null {
  const match = content.match(/Skeleton:\s*([^\n]*)/i);
  if (!match) return null;
  return (
    match[1]
      // The marker lives inside a Markdown bold token (`**Skeleton:** …`),
      // so any leftover `*` or `:` from the markdown emphasis must be
      // stripped before the block names are split.
      .replace(/→|,|\||\/|-{2,}|[*:]/g, " ")
      .split(/\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
  );
}

export type SkeletonCoverageReport = {
  valid: boolean;
  pages: Array<{ file: string; blocks: string[] | null }>;
};

/**
 * Validate an ordered map of explicit legacy-skeleton declarations. Callers
 * must pass only pages that intentionally use this composition vocabulary;
 * generic editorial Markdown is not a layout authority and must not be
 * included merely because it lives under `docs/marketing-content/`.
 */
export function validateSkeletonCoverage(
  pages: Array<{ file: string; content: string }>,
): SkeletonCoverageReport {
  const report: SkeletonCoverageReport = { valid: true, pages: [] };
  for (const page of pages) {
    const blocks = parseSkeletonLine(page.content);
    report.pages.push({ file: page.file, blocks });
    if (blocks === null) {
      report.valid = false;
      continue;
    }
    if (!isSkeletonValid(blocks)) {
      report.valid = false;
    }
  }
  return report;
}

/* =========================================================================
 * 5. Color psychology on blocks (R16 §7 law 8, pinned here because the
 *    layout grammar owns where the hues live).
 * ========================================================================= */

/** Each marketing hue is allowed only on its sanctioned block families. */
export const HUE_PLACEMENT: Readonly<Record<string, readonly MarketingBlock[]>> = {
  /** action blue — commitment CTAs only. */
  action: ["hero", "faq-final-cta", "pricing"],
  /** energy violet — delight moments (bento glows, one-word gradients). */
  energy: ["feature-bento", "hero"],
  /** live aqua — real-time contexts only. */
  live: ["stats-band", "proof-strip", "hero"],
  /** coral — human-attention states only. */
  coral: ["testimonials", "proof-strip"],
} as const;

export function isHuePlacementValid(hue: string, block: string): boolean {
  const allowed = HUE_PLACEMENT[hue];
  return !!allowed && allowed.includes(block as MarketingBlock);
}

export default {
  LAYOUT_POLICY_CONTRACT_VERSION,
  MARKETING_BLOCKS,
  OPTIONAL_BLOCKS,
  NON_SKIPPABLE_BLOCKS,
  SKELETON_PROPORTIONS,
  validateSkeleton,
  isSkeletonValid,
  SKELETON_LINE_PREFIX,
  parseSkeletonLine,
  validateSkeletonCoverage,
  HUE_PLACEMENT,
  isHuePlacementValid,
};

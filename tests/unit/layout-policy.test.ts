import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HUE_PLACEMENT,
  LAYOUT_POLICY_CONTRACT_VERSION,
  MARKETING_BLOCKS,
  NON_SKIPPABLE_BLOCKS,
  OPTIONAL_BLOCKS,
  SKELETON_PROPORTIONS,
  isHuePlacementValid,
  isSkeletonValid,
  parseSkeletonLine,
  validateSkeleton,
  validateSkeletonCoverage,
} from "../../src/lib/layout-policy";

/* =========================================================================
 * R16 §6 — Layout policy static audit (LAYOUT_POLICY_CONTRACT_VERSION 1.0.0).
 *
 * The closed ten-block page grammar must never silently change: a page may
 * skip optional blocks but never reorder, duplicate, or invent blocks; the
 * hero, nav, and final CTA are never skippable. Every content file in
 * `docs/marketing-content/` declares its skeleton line, and the runner
 * below checks coverage against the live files.
 * ========================================================================= */

const CONTENT_DIR = new URL("../../docs/marketing-content", import.meta.url).pathname;

/* ---------------------------------------------------------------------------
 * Contract integrity.
 * --------------------------------------------------------------------------- */

describe("layout-policy.ts contract integrity", () => {
  it("pins the contract version", () => {
    expect(LAYOUT_POLICY_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("the closed grammar has exactly ten blocks in Framer-home order", () => {
    expect(MARKETING_BLOCKS.length).toBe(10);
    expect(MARKETING_BLOCKS[0]).toBe("nav");
    expect(MARKETING_BLOCKS[1]).toBe("hero");
    expect(MARKETING_BLOCKS[MARKETING_BLOCKS.length - 1]).toBe("faq-final-cta");
    expect(MARKETING_BLOCKS.includes("feature-bento")).toBe(true);
    expect(MARKETING_BLOCKS.includes("stats-band")).toBe(true);
  });

  it("optional and non-skippable sets partition the grammar", () => {
    const all = new Set([...OPTIONAL_BLOCKS, ...NON_SKIPPABLE_BLOCKS]);
    expect(all.size).toBe(OPTIONAL_BLOCKS.length + NON_SKIPPABLE_BLOCKS.length);
    for (const block of MARKETING_BLOCKS) {
      expect(all.has(block), `block ${block} missing from the partition`).toBe(true);
    }
  });

  it("hero, nav, and final CTA are never skippable", () => {
    for (const required of ["nav", "hero", "faq-final-cta"]) {
      expect(NON_SKIPPABLE_BLOCKS.includes(required as never)).toBe(true);
      expect(OPTIONAL_BLOCKS.includes(required as never)).toBe(false);
    }
  });

  it("proportions pin the skeleton arithmetic", () => {
    expect(SKELETON_PROPORTIONS.heroSplitLeftPct).toBe(60);
    expect(SKELETON_PROPORTIONS.heroSplitRightPct).toBe(40);
    expect(SKELETON_PROPORTIONS.zigzagEyeSpacingPx).toBe(80);
    expect(SKELETON_PROPORTIONS.pricingFeaturedTallerPct).toBe(4);
    expect(SKELETON_PROPORTIONS.statsMinColumns).toBe(3);
    expect(SKELETON_PROPORTIONS.navGlassScrollPx).toBe(40);
    expect(SKELETON_PROPORTIONS.pricingCardCount).toBe(3);
  });

  it("hue placement maps each marketing hue to its sanctioned blocks only", () => {
    expect(HUE_PLACEMENT.action).toContain("hero");
    expect(HUE_PLACEMENT.action).toContain("faq-final-cta");
    expect(HUE_PLACEMENT.energy).toContain("feature-bento");
    expect(HUE_PLACEMENT.live).toContain("stats-band");
    expect(HUE_PLACEMENT.coral).toContain("testimonials");
    // Action blue is never sanctioned on testimonials; energy violet is
    // never sanctioned on the final CTA (the peak-end stays blue).
    expect(HUE_PLACEMENT.action).not.toContain("testimonials");
    expect(HUE_PLACEMENT.energy).not.toContain("faq-final-cta");
  });
});

/* ---------------------------------------------------------------------------
 * Skeleton validation math.
 * --------------------------------------------------------------------------- */

describe("validateSkeleton enforces the closed grammar", () => {
  it("accepts the canonical full skeleton", () => {
    expect(isSkeletonValid([...MARKETING_BLOCKS])).toBe(true);
  });

  it("accepts a legal skip of optional blocks", () => {
    expect(isSkeletonValid(["nav", "hero", "stats-band", "faq-final-cta"])).toBe(true);
  });

  it("rejects reordering", () => {
    const report = validateSkeleton(["hero", "nav", "faq-final-cta"]);
    expect(report.valid).toBe(false);
    expect(report.findings.some((f) => f.rule === "reorder")).toBe(true);
  });

  it("rejects duplicated blocks", () => {
    const report = validateSkeleton(["nav", "hero", "hero", "faq-final-cta"]);
    expect(report.valid).toBe(false);
    expect(report.findings.some((f) => f.rule === "duplicate-block")).toBe(true);
  });

  it("rejects unknown blocks", () => {
    const report = validateSkeleton(["nav", "hero", "blog-feed", "faq-final-cta"]);
    expect(report.valid).toBe(false);
    expect(report.findings.some((f) => f.rule === "unknown-block")).toBe(true);
  });

  it("rejects skipping the required trio", () => {
    expect(validateSkeleton(["nav", "hero"]).findings.some((f) => f.rule === "skip-required" && f.detail.includes("faq-final-cta"))).toBe(true);
    expect(validateSkeleton(["hero", "faq-final-cta"]).findings.some((f) => f.rule === "skip-required" && f.detail.includes("nav"))).toBe(true);
    expect(validateSkeleton(["nav", "faq-final-cta"]).findings.some((f) => f.rule === "skip-required" && f.detail.includes("hero"))).toBe(true);
  });

  it("rejects an empty skeleton", () => {
    expect(validateSkeleton([]).findings.some((f) => f.rule === "empty-skeleton")).toBe(true);
  });
});

/* ---------------------------------------------------------------------------
 * Skeleton line parsing + real content-file coverage.
 * --------------------------------------------------------------------------- */

describe("parseSkeletonLine covers every marketing content file", () => {
  const files = readdirSync(CONTENT_DIR).filter((f) => f.endsWith(".md"));

  it("parses arrow-joined skeleton lines correctly", () => {
    const line = "Skeleton: nav → hero → proof-strip → feature-bento → faq-final-cta";
    expect(parseSkeletonLine(line)).toEqual(["nav", "hero", "proof-strip", "feature-bento", "faq-final-cta"]);
  });

  it("returns null when the marker is absent", () => {
    expect(parseSkeletonLine("No skeleton line here.\nJust prose.")).toBeNull();
  });

  it("every content file declares a valid skeleton", () => {
    const pages = files.map((file) => ({
      file,
      content: readFileSync(`${CONTENT_DIR}/${file}`, "utf8"),
    }));
    const report = validateSkeletonCoverage(pages);
    expect(
      report.valid,
      `coverage failures: ${report.pages
        .filter((p) => p.blocks === null || !isSkeletonValid(p.blocks ?? []))
        .map((p) => `${p.file} (${p.blocks === null ? "no skeleton line" : "invalid order"})`)
        .join("; ")}`,
    ).toBe(true);
  });
});

/* ---------------------------------------------------------------------------
 * Hue placement law enforcement.
 * --------------------------------------------------------------------------- */

describe("isHuePlacementValid pins hue→block law", () => {
  it("sanctions action blue on hero, pricing, and final CTA only", () => {
    expect(isHuePlacementValid("action", "hero")).toBe(true);
    expect(isHuePlacementValid("action", "pricing")).toBe(true);
    expect(isHuePlacementValid("action", "faq-final-cta")).toBe(true);
    expect(isHuePlacementValid("action", "stats-band")).toBe(false);
    expect(isHuePlacementValid("action", "testimonials")).toBe(false);
  });

  it("reserves energy violet for delight moments", () => {
    expect(isHuePlacementValid("energy", "feature-bento")).toBe(true);
    expect(isHuePlacementValid("energy", "faq-final-cta")).toBe(false);
  });

  it("keeps live aqua to real-time contexts and coral to human-attention states", () => {
    expect(isHuePlacementValid("live", "stats-band")).toBe(true);
    expect(isHuePlacementValid("live", "proof-strip")).toBe(true);
    expect(isHuePlacementValid("live", "faq-final-cta")).toBe(false);
    expect(isHuePlacementValid("coral", "testimonials")).toBe(true);
    expect(isHuePlacementValid("coral", "hero")).toBe(false);
  });

  it("rejects unknown hues", () => {
    expect(isHuePlacementValid("red", "hero")).toBe(false);
    expect(isHuePlacementValid("green", "pricing")).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet audit — the §6 utility set and block scopes exist in CSS.
 * --------------------------------------------------------------------------- */

describe("styles.css carries the R16 §6 grammar block and utilities", () => {
  const css = readFileSync(new URL("../../src/styles.css", import.meta.url).pathname, "utf8");
  const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

  it("declares the governance comment pinned to LAYOUT_POLICY_CONTRACT_VERSION", () => {
    expect(css).toContain("LAYOUT_POLICY_CONTRACT_VERSION 1.0.0");
  });

  it("declares the three closed grid utilities", () => {
    for (const util of [".que-grid", ".que-hairline-divider", ".que-eye-spacing"]) {
      expect(cssNoComments).toContain(`${util}`);
    }
  });

  it("the eye spacing matches the pinned 80px", () => {
    // 5rem = 80px (16px base) — the pinned zigzagEyeSpacingPx.
    expect(cssNoComments).toContain("margin-top: 5rem");
    expect(css).toContain("80px eye spacing");
  });

  it("every block scope is present", () => {
    const scopes = [
      ".que-bento-tile",
      ".que-zigzag-section",
      ".que-compare-table",
      ".que-stat-band",
      ".que-testimonial-wall",
      ".que-final-cta",
      ".que-pricing-card",
    ];
    for (const scope of scopes) {
      expect(cssNoComments).toContain(scope);
    }
  });

  it("block material reads from the closed glass token set, never ad-hoc", () => {
    const finalCtaPanel = cssNoComments.split(".que-final-cta__panel")[1]?.split("}")[0] ?? "";
    expect(finalCtaPanel).toContain("var(--qp-glass-bg");
    expect(finalCtaPanel).toContain("var(--qp-glass-border");
    expect(finalCtaPanel).toContain("var(--qp-glass-shadow");
    expect(finalCtaPanel).toContain("var(--qp-glass-inner-glow");
  });
});



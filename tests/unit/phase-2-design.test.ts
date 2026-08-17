import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACCESSIBILITY_REQUIREMENTS,
  DESIGN_COMPONENTS,
  MOTION_RULES,
  PHASE_2_DESIGN_CONTRACT,
  RESPONSIVE_BREAKPOINTS,
  auditPhase2Styles,
  isPhase2StylesValid,
} from "../../src/lib/phase-2-design";

const styles = readFileSync("src/styles.css", "utf8");

describe("Phase 2 Signal Atlas design contract", () => {
  it("binds the contract to the existing brand and typography versions", () => {
    expect(PHASE_2_DESIGN_CONTRACT.brandVersion).toBe("2.1.0");
    expect(PHASE_2_DESIGN_CONTRACT.typographyVersion).toBe("2.2.0");
    expect(PHASE_2_DESIGN_CONTRACT.surfaces).toEqual(["public", "workspace", "customer", "auth"]);
  });

  it("has complete semantic token and accessibility marker coverage in CSS", () => {
    expect(isPhase2StylesValid(styles)).toBe(true);
    expect(auditPhase2Styles(styles)).toEqual([]);
  });

  it("covers all required component states and reduced-motion fallbacks", () => {
    expect(DESIGN_COMPONENTS.length).toBeGreaterThanOrEqual(7);
    for (const component of DESIGN_COMPONENTS) {
      expect(component.requiredStates.length).toBeGreaterThanOrEqual(4);
      expect(component.reducedMotionFallback.trim().length).toBeGreaterThan(20);
    }
  });

  it("keeps responsive composition explicit at mobile, tablet, desktop, and wide widths", () => {
    expect(Object.keys(RESPONSIVE_BREAKPOINTS)).toEqual(["mobile", "tablet", "desktop", "wide"]);
    expect(RESPONSIVE_BREAKPOINTS.mobile.minWidth).toBe(0);
    expect(RESPONSIVE_BREAKPOINTS.desktop.minWidth).toBeGreaterThan(
      RESPONSIVE_BREAKPOINTS.tablet.minWidth!,
    );
    expect(RESPONSIVE_BREAKPOINTS.wide.maxWidth).toBeUndefined();
  });

  it("keeps non-instant motion within the interaction budget", () => {
    expect(MOTION_RULES.find((rule) => rule.tier === "instant")?.durationMs).toBe(0);
    for (const rule of MOTION_RULES.filter((rule) => rule.tier !== "ambient")) {
      expect(rule.durationMs).toBeLessThanOrEqual(300);
      expect(rule.fallback.trim().length).toBeGreaterThan(3);
    }
  });

  it("requires accessibility behavior beyond color and motion", () => {
    expect(ACCESSIBILITY_REQUIREMENTS).toEqual(
      expect.arrayContaining([
        "keyboard-focus-visible",
        "reduced-motion",
        "reduced-transparency",
        "high-contrast",
        "forced-colors",
        "no-color-only-meaning",
      ]),
    );
  });
});

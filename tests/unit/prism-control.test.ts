import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PRISM_ACCESSIBILITY,
  PRISM_CONTROL_CONTRACT_VERSION,
  PRISM_CONTROL_CSS_VARIABLES,
  PRISM_SIGNALS,
  PRISM_SIGNAL_POLICIES,
  PRISM_SPACING,
  PRISM_SURFACE_ROLES,
  PRISM_SURFACES,
  PRISM_TYPE_ROLES,
  PRISM_TYPE_RHYTHM,
  auditPrismControlCss,
  prismSignalVar,
  prismSurfaceVar,
  prismTypeClass,
  renderPrismControlTokenBlock,
  validatePrismSignalUsage,
} from "../../src/lib/prism-control";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");

describe("Prism Control §1.1 contract", () => {
  it("pins a versioned foundation and closed surface vocabulary", () => {
    expect(PRISM_CONTROL_CONTRACT_VERSION).toBe("1.1.0");
    expect(PRISM_SURFACE_ROLES).toEqual([
      "canvas",
      "surface",
      "surface-muted",
      "surface-raised",
      "navigation",
      "divider",
    ]);
    for (const role of PRISM_SURFACE_ROLES) {
      expect(prismSurfaceVar(role)).toMatch(/^--prism-/);
      expect(PRISM_SURFACES[role].opaque).toBe(true);
    }
  });

  it("keeps operational signal meaning separate from hue selection", () => {
    expect(PRISM_SIGNALS).toEqual(["action", "live", "attention", "risk", "completion", "failure"]);
    expect(prismSignalVar("action")).toBe("--que-action");
    expect(PRISM_SIGNAL_POLICIES.live.interactive).toBe(false);
    expect(PRISM_SIGNAL_POLICIES.action.interactive).toBe(true);
    expect(PRISM_SIGNAL_POLICIES.failure.ariaRole).toBe("alert");
    for (const signal of PRISM_SIGNALS) {
      expect(PRISM_SIGNAL_POLICIES[signal].requiresText).toBe(true);
      expect(PRISM_SIGNAL_POLICIES[signal].meaning.length).toBeGreaterThan(20);
    }
  });

  it("closes the typography and data-rhythm register", () => {
    expect(PRISM_TYPE_ROLES).toEqual(["display", "heading", "body", "label", "data"]);
    expect(prismTypeClass("data")).toBe("prism-type-data");
    expect(PRISM_TYPE_RHYTHM.display.fontVar).toBe("--que-font-display");
    expect(PRISM_TYPE_RHYTHM.body.fontVar).toBe("--que-font-body");
    expect(PRISM_TYPE_RHYTHM.data.tabularNumerals).toBe(true);
    expect(PRISM_TYPE_RHYTHM.display.letterSpacingEm.max).toBeLessThanOrEqual(-0.02);
    for (const role of PRISM_TYPE_ROLES) {
      const spec = PRISM_TYPE_RHYTHM[role];
      expect(spec.minSizePx).toBeGreaterThan(0);
      expect(spec.maxSizePx).toBeGreaterThanOrEqual(spec.minSizePx);
      expect(spec.lineHeight).toBeGreaterThanOrEqual(1.05);
      expect(spec.weight.length).toBeGreaterThan(0);
    }
  });

  it("pins the 4px rhythm and accessibility floor", () => {
    expect(PRISM_SPACING.unitPx).toBe(4);
    expect(PRISM_SPACING.mobileGutterPx).toBe(16);
    expect(PRISM_SPACING.desktopGutterPx).toBe(32);
    expect(PRISM_SPACING.panelPaddingPx % PRISM_SPACING.unitPx).toBe(0);
    expect(PRISM_ACCESSIBILITY.normalTextContrastMin).toBe(4.5);
    expect(PRISM_ACCESSIBILITY.largeTextContrastMin).toBe(3);
    expect(PRISM_ACCESSIBILITY.colorOnlyMeaningForbidden).toBe(true);
  });
});

describe("Prism signal usage validation", () => {
  it("accepts a labelled action and status", () => {
    expect(
      validatePrismSignalUsage({ signal: "action", interactive: true, hasVisibleText: true }),
    ).toEqual([]);
    expect(
      validatePrismSignalUsage({
        signal: "live",
        hasAriaLabel: true,
        usesColorAsOnlyMeaning: false,
      }),
    ).toEqual([]);
  });

  it("rejects status colors used as controls or color-only meaning", () => {
    const findings = validatePrismSignalUsage({
      signal: "live",
      interactive: true,
      usesColorAsOnlyMeaning: true,
    });
    expect(findings.map((finding) => finding.rule)).toEqual([
      "interactive-signal",
      "status-text",
      "color-only-meaning",
    ]);
  });

  it("requires text or an accessible label for every semantic signal", () => {
    for (const signal of PRISM_SIGNALS) {
      expect(validatePrismSignalUsage({ signal })).toHaveLength(1);
    }
  });
});

describe("styles.css Prism Control implementation", () => {
  it("contains the generated foundation block and every closed token", () => {
    expect(css).toContain(`Prism Control foundation ${PRISM_CONTROL_CONTRACT_VERSION}`);
    const rendered = renderPrismControlTokenBlock();
    expect(rendered).toContain("--prism-canvas:");
    for (const token of PRISM_CONTROL_CSS_VARIABLES) {
      expect(css, `missing ${token}`).toContain(`${token}:`);
    }
    expect(auditPrismControlCss(css)).toEqual([]);
  });

  it("uses scoped aliases rather than redefining the operational palette", () => {
    const marker = css.lastIndexOf("QUE Prism Control foundation");
    const scope = css.slice(marker, marker + 1800);
    expect(scope).toContain("--prism-action: var(--que-action)");
    expect(scope).toContain("--prism-live: var(--que-live)");
    expect(scope).not.toContain("--prism-live: #");
  });

  it("ships explicit data, label, and reduced-transparency hooks", () => {
    expect(css).toContain(".prism-type-data");
    expect(css).toContain("font-variant-numeric: tabular-nums");
    expect(css).toContain('.que-workspace[data-transparency="reduced"]');
    expect(css).toContain('.que-workspace[data-contrast="more"]');
  });
});

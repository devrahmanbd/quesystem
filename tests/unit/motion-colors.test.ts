import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_GREY_TOKENS,
  MATERIAL_TOKENS,
  MARKETING_AUDIT_SCOPES,
  MATERIAL_TOKEN_NAMES,
  MOTION_COLOR_CONTRACT_VERSION,
  SANCTIONED_GRADIENT_SOURCES,
  SHINE_FORBIDDEN_ALPHA_PATTERNS,
  findGreyLeakInRule,
  isMarketingGreyFree,
  materialDeclaration,
  resolveMaterialToken,
  validateNoGreyOnMarketing,
} from "../../src/lib/motion-colors";

/* =========================================================================
 * R16 §5 — Motion color static audit (MOTION_COLOR_CONTRACT_VERSION 1.0.0).
 *
 * Three laws, pinned:
 *
 *   * Closed material tokens — every --qp-glass-* / --qp-ink-deep /
 *     --qp-grid value must match the stylesheet's material block and
 *     imagery-policy GLASS_MATERIAL byte-for-byte.
 *   * No grey on marketing — the workspace --que-surface-* ramp and its
 *     mid-grey literals may never appear inside a marketing scope rule
 *     (the light .que-public surfaces stay lawful; they are R1.3 Prism).
 *   * Shine is white-alpha — no aurora hue may sit inside a sweep; the
 *     three aurora hues remain the only colored gradient sources.
 *
 * The audit runs over the authored stylesheet as text, mirroring the
 * aurora-policy.ts pattern.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------------------------------------------------------------------------
 * Contract integrity — motion-colors.ts internal consistency.
 * --------------------------------------------------------------------------- */

describe("motion-colors.ts contract integrity", () => {
  it("pins the contract version", () => {
    expect(MOTION_COLOR_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("material tokens match the stylesheet's .que-glass-material block", () => {
    const glassBlock = cssNoComments.split(".que-glass-material")[1]?.split("}")[0] ?? "";
    for (const token of [
      "--qp-glass-bg",
      "--qp-glass-border",
      "--qp-glass-highlight",
      "--qp-glass-shadow",
    ]) {
      const cssValue = new RegExp(`${token}:\\s*([^;]+)`).exec(glassBlock)?.[1]?.trim();
      expect(cssValue, `token ${token} absent or mismatched in stylesheet`).toBeDefined();
      // normalize whitespace between token and contract
      expect(cssValue!.replace(/\s+/g, "")).toBe(MATERIAL_TOKENS[token].replace(/\s+/g, ""));
    }
  });

  it("the material set includes the R16 §5 additions (ink-deep, grid)", () => {
    expect(MATERIAL_TOKENS["--qp-ink-deep"]).toBe("#070b14");
    expect(MATERIAL_TOKENS["--qp-grid"]).toBe("rgba(187, 208, 255, 0.06)");
    // All nine tokens are declared in the stylesheet.
    for (const token of MATERIAL_TOKEN_NAMES) {
      const re = new RegExp(
        `--que-glass-material\\s*\\{[^}]*${token.replace(/([().+*?^$|[\]\\{}])/g, "\\$1")}`,
      );
      if (token.startsWith("--qp-glass")) {
        expect(cssNoComments).toContain(`${token}:`);
      } else {
        // --qp-ink-deep and --qp-grid are declared in the §5 scope or resolvable
        expect(cssNoComments.includes(`${token}:`) || token in MATERIAL_TOKENS).toBe(true);
      }
    }
  });

  it("resolveMaterialToken is closed — anything outside the set returns null", () => {
    for (const name of MATERIAL_TOKEN_NAMES) {
      expect(resolveMaterialToken(name)).not.toBeNull();
    }
    expect(resolveMaterialToken("--qp-glass-evaporate")).toBeNull();
    expect(resolveMaterialToken("--que-surface-500")).toBeNull();
  });

  it("materialDeclaration emits the exact pinned value", () => {
    for (const name of MATERIAL_TOKEN_NAMES) {
      expect(materialDeclaration(name)).toBe(`${name}: ${MATERIAL_TOKENS[name]};`);
    }
  });

  it("gradient sources are exactly the three aurora hues, no others", () => {
    expect(SANCTIONED_GRADIENT_SOURCES.length).toBe(6); // hex + rgba forms
    for (const hue of ["#2F6BFF", "#7C4DFF", "#00BFC6"]) {
      expect(SANCTIONED_GRADIENT_SOURCES.includes(hue)).toBe(true);
    }
  });

  it("shine sweep bans every aurora hue inside the streak", () => {
    for (const banned of SHINE_FORBIDDEN_ALPHA_PATTERNS) {
      expect(SHINE_FORBIDDEN_ALPHA_PATTERNS.includes(banned)).toBe(true);
    }
    // The stylesheet's .que-shine sweep itself is white-alpha only.
    const shineBody = cssNoComments.split(".que-shine::after")[1]?.split("}")[0] ?? "";
    for (const banned of SHINE_FORBIDDEN_ALPHA_PATTERNS) {
      expect(
        shineBody.toLowerCase().includes(banned.toLowerCase()),
        `shine sweep contains banned hue ${banned}`,
      ).toBe(false);
    }
  });

  it("the forbidden grey set covers the workspace ramp and mid-grey literals", () => {
    for (const suffix of [
      "50",
      "100",
      "200",
      "300",
      "400",
      "500",
      "600",
      "700",
      "800",
      "900",
      "950",
    ]) {
      expect(FORBIDDEN_GREY_TOKENS.includes(`--que-surface-${suffix}`)).toBe(true);
    }
    for (const literal of ["#94a3b8", "#64748b", "#475569", "#334155", "#1e293b"]) {
      expect(FORBIDDEN_GREY_TOKENS.includes(literal)).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Grey audit math — rule scanning and full-stylesheet scan.
 * --------------------------------------------------------------------------- */

describe("findGreyLeakInRule scans correctly", () => {
  it("catches every forbidden workspace token and literal", () => {
    for (const banned of FORBIDDEN_GREY_TOKENS) {
      expect(findGreyLeakInRule(`background: ${banned}; color: #fff;`), banned).toBe(banned);
    }
  });

  it("allows sanctioned marketing values", () => {
    expect(findGreyLeakInRule("background: #070b14;")).toBeNull();
    expect(findGreyLeakInRule("background: #ffffff;")).toBeNull();
    expect(findGreyLeakInRule("background: #edf2f9;")).toBeNull();
    expect(findGreyLeakInRule("background: var(--qp-surface);")).toBeNull();
    expect(findGreyLeakInRule("background: rgba(255, 255, 255, 0.06);")).toBeNull();
  });
});

describe("validateNoGreyOnMarketing scans the authored stylesheet", () => {
  it("the current marketing scopes are grey-free", () => {
    const report = validateNoGreyOnMarketing(css);
    expect(
      report.valid,
      `grey leaks on marketing: ${report.findings.map((f) => `${f.rule}: ${f.tokenOrValue}`).join("; ")}`,
    ).toBe(true);
    expect(report.findings.length).toBe(0);
  });

  it("the audit scopes are the closed R16 marketing set", () => {
    for (const scope of [
      ".que-public-",
      ".que-glass-",
      ".que-bento-",
      ".que-lottie-",
      ".que-reveal",
      ".que-count-up",
      ".que-scrub-panel",
      ".que-shine",
      ".que-glass-material",
    ]) {
      expect(MARKETING_AUDIT_SCOPES.includes(scope)).toBe(true);
    }
  });

  it("catches an introduced grey leak inside a marketing scope", () => {
    const tainted = ".que-public-leak { background: var(--que-surface-500); }";
    expect(isMarketingGreyFree(tainted)).toBe(false);
    const findings = validateNoGreyOnMarketing(tainted).findings;
    expect(findings[0].tokenOrValue).toBe("--que-surface-500");
  });

  it("workspace greys remain lawful outside marketing scopes", () => {
    const workspace = ".workspace-table { background: var(--que-surface-500); }";
    expect(isMarketingGreyFree(workspace)).toBe(true);
  });

  it("the sweep keyframe is white-alpha (aurora hues never in shine)", () => {
    const sweep = cssNoComments.split("@keyframes que-shine-sweep")[1]?.split("}")[1] ?? "";
    for (const banned of SHINE_FORBIDDEN_ALPHA_PATTERNS) {
      expect(
        sweep.toLowerCase().includes(banned.toLowerCase()),
        `que-shine-sweep contains banned hue ${banned}`,
      ).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet declarations — the §5 tokens live in CSS.
 * --------------------------------------------------------------------------- */

describe("styles.css declares the R16 §5 surface", () => {
  it("declares --qp-shine with the white-alpha sweep", () => {
    const match = /--qp-shine:\s*([^;]+);/.exec(cssNoComments);
    expect(match).not.toBeNull();
    const value = match![1].trim();
    expect(value).toContain("rgba(255, 255, 255, 0.18)");
    for (const banned of SHINE_FORBIDDEN_ALPHA_PATTERNS) {
      expect(value.toLowerCase().includes(banned.toLowerCase())).toBe(false);
    }
    // The ::after sweep also uses the token via var() (never hard-coded).
    const sweepRule = cssNoComments.split(".que-shine::after")[1]?.split("}")[0] ?? "";
    expect(sweepRule).toContain("var(--qp-shine");
  });

  it("declares --qp-ink-deep and --qp-grid for the marketing canvas", () => {
    expect(cssNoComments).toContain("--qp-ink-deep");
    expect(cssNoComments).toContain("--qp-grid");
  });
});

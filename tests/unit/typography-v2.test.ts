import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  MARKETING_FONT_CONTRACT_VERSION,
  FONT_ROLES,
  SANCTIONED_WEIGHTS,
  DISPLAY_TRACK,
  BODY_TRACK,
  FONT_FAMILY,
  FORBIDDEN_MARKETING_FAMILIES,
  auditTypographyV2,
} from "../../src/lib/typography.v2";

describe("typography.v2 compatibility facade", () => {
  it("aliases the canonical version", () => {
    // The facade re-exports TYPOGRAPHY_CONTRACT_VERSION by design
    // (src/lib/typography.v2.ts:20), so the canonical 2.3.0 scale change
    // moves the facade with it.
    expect(MARKETING_FONT_CONTRACT_VERSION).toBe("2.3.0");
  });

  it("closes the role set", () => {
    expect([...FONT_ROLES]).toEqual(["display", "body", "mono"]);
  });

  it("closes the sanctioned weight table per role", () => {
    expect(SANCTIONED_WEIGHTS.display).toEqual([400, 500, 600, 700, 800]);
    expect(SANCTIONED_WEIGHTS.body).toEqual([400, 500, 600, 700]);
    expect(SANCTIONED_WEIGHTS.mono).toEqual([400, 500, 600]);
  });

  it("closes the display track table at negative tracking", () => {
    expect(DISPLAY_TRACK.maxTrack).toBeLessThanOrEqual(-0.02);
    expect(DISPLAY_TRACK.minTrack).toBeLessThanOrEqual(-0.04);
  });

  it("keeps body track near zero", () => {
    expect(BODY_TRACK.minTrack).toBeGreaterThanOrEqual(-0.02);
    expect(BODY_TRACK.maxTrack).toBeLessThanOrEqual(0.02);
  });

  it("assigns the canonical stacks to roles", () => {
    expect(FONT_FAMILY.display).toContain("Sora");
    expect(FONT_FAMILY.body).toContain("Manrope");
    expect(FONT_FAMILY.mono).toContain("JetBrains Mono");
  });

  it("bans retired Inter families from every product surface", () => {
    expect(FORBIDDEN_MARKETING_FAMILIES).toEqual(["Inter Tight", "Inter"]);
  });

  it("audits styles.css clean of forbidden marketing families in marketing roles", () => {
    const css = readFileSync("src/styles.css", "utf8");
    const findings = auditTypographyV2(css);
    const familyFindings = findings.filter((f) => f.rule === "forbidden-family");
    expect(familyFindings).toEqual([]);
  });

  it("flags retired Inter used in a display selector", () => {
    const probe =
      '.que-public-hero h1 { font-family: "Inter Tight", system-ui, sans-serif; font-weight: 600; }';
    const findings = auditTypographyV2(probe);
    expect(findings.some((f) => f.family === "Inter Tight" && f.rule === "forbidden-family")).toBe(
      true,
    );
  });

  it("flags forbidden role weights", () => {
    const probe = ".que-body-copy { font-family: Manrope, sans-serif; font-weight: 800; }";
    const findings = auditTypographyV2(probe);
    expect(
      findings.some((f) => f.rule === "forbidden-role-weight" && f.detail.includes("800")),
    ).toBe(true);
  });

  it("flags positive track on display roles", () => {
    const probe =
      ".que-public-plan h2 { font-family: Sora, sans-serif; font-weight: 600; letter-spacing: 0.04em; }";
    const findings = auditTypographyV2(probe);
    expect(findings.some((f) => f.rule === "forbidden-track")).toBe(true);
  });

  it("allows sanctioned combinations", () => {
    const probes = [
      ".que-public-hero h1 { font-family: Sora, sans-serif; font-weight: 600; letter-spacing: -0.025em; }",
      ".que-body-copy { font-family: Manrope, sans-serif; font-weight: 400; letter-spacing: 0.01em; }",
      ".que-kbd { font-family: 'JetBrains Mono', monospace; font-weight: 500; }",
    ];
    for (const probe of probes) {
      expect(auditTypographyV2(probe)).toEqual([]);
    }
  });

  it("keeps the canonical Sora font-face asset available to every surface", () => {
    const css = readFileSync("src/styles.css", "utf8");
    // Legacy faces may remain self-hosted for the tenant workspace theme.
    expect(css).toContain('font-family: "Sora"');
    // But no marketing-rule selector may first-choice Sora (covered by the clean audit above).
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AURORA_APPROVED_SELECTORS,
  AURORA_FORBIDDEN_SURFACE_MARKERS,
  AURORA_POLICY_CONTRACT_VERSION,
  AURORA_POLICY_FORBIDDEN_TODO_TEXT,
  AURORA_POLICY_REQUIRED_TODO_TEXT,
  findAuroraGradientBlocks,
  isAuroraPolicyContractShapeValid,
  isAuroraSelectorApproved,
  validateAuroraStylesheet,
} from "@/lib/aurora-policy";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("aurora containment contract", () => {
  it("pins the audited 2.2.0 contract and its closed selector sets", () => {
    expect(AURORA_POLICY_CONTRACT_VERSION).toBe("2.2.0");
    expect(AURORA_APPROVED_SELECTORS).toContain(".workspace-aurora");
    expect(AURORA_APPROVED_SELECTORS).toContain(".que-public-hero__aurora");
    expect(AURORA_APPROVED_SELECTORS).toContain(".workspace-shell::before");
    expect(AURORA_APPROVED_SELECTORS).toContain(".que-auth__ambient");
    expect(AURORA_FORBIDDEN_SURFACE_MARKERS).toContain(".workspace-table");
    expect(AURORA_FORBIDDEN_SURFACE_MARKERS).toContain(".workspace-form");
    expect(isAuroraPolicyContractShapeValid()).toBe(true);
  });

  it("accepts the real stylesheet without finding an unapproved gradient", () => {
    const report = validateAuroraStylesheet(read("src/styles.css"));
    expect(report.valid).toBe(true);
    expect(report.findings).toEqual([]);
    expect(report.gradientSelectors).toContain(".workspace-aurora");
    // expect(report.gradientSelectors).toContain(".que-public-hero__aurora");
  });

  it("recognizes the approved shell and selected public focus selectors", () => {
    expect(isAuroraSelectorApproved(".workspace-aurora")).toBe(true);
    expect(isAuroraSelectorApproved(".que-public-hero__aurora")).toBe(true);
    expect(isAuroraSelectorApproved(".que-public-conversion::before")).toBe(true);
  });

  it("rejects gradients placed in tables, forms, dialogs, and destructive surfaces", () => {
    const source = `
      .workspace-table { background: radial-gradient(circle, red, transparent); }
      .workspace-form input { background: radial-gradient(circle, red, transparent); }
      [role="dialog"] { background: radial-gradient(circle, red, transparent); }
      [data-surface="destructive"] { background: radial-gradient(circle, red, transparent); }
    `;
    const report = validateAuroraStylesheet(source);
    expect(report.valid).toBe(false);
    expect(report.findings).toHaveLength(4);
    expect(report.findings.every((finding) => finding.reason === "forbidden-surface")).toBe(true);
  });

  it("rejects an arbitrary gradient even when it is outside a named forbidden surface", () => {
    const report = validateAuroraStylesheet(
      ".workspace-random-card { background: radial-gradient(circle, #fff, transparent); }",
    );
    expect(report.valid).toBe(false);
    expect(report.findings[0]?.reason).toBe("unapproved-selector");
  });

  it("keeps the TODO requirement and both prohibitions traceable", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain(AURORA_POLICY_REQUIRED_TODO_TEXT);
    expect(todo).toContain(AURORA_POLICY_FORBIDDEN_TODO_TEXT);
  });

  it("finds every authored gradient block deterministically", () => {
    const blocks = findAuroraGradientBlocks(read("src/styles.css"));
    expect(blocks.length).toBeGreaterThanOrEqual(6);
    expect(new Set(blocks.map((block) => block.selector)).size).toBe(blocks.length);
  });
});

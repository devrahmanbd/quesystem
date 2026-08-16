import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateHomeContent } from "../../src/lib/home-content-contract";

const home = readFileSync(resolve(process.cwd(), "docs/marketing-content/home.md"), "utf8");

describe("QUE Home page content contract", () => {
  it("passes the substantive long-form content gate", () => {
    const result = validateHomeContent(home);
    expect(result.wordCount).toBeGreaterThanOrEqual(4_000);
    expect(result.missingSections).toEqual([]);
    expect(result.missingLinks).toEqual([]);
  });

  it("uses the approved CTA and evidence language", () => {
    const result = validateHomeContent(home);
    expect(result.ctaFindings).toEqual([]);
    expect(result.evidenceFindings).toEqual([]);
    expect(home).toContain("Start with QUE");
    expect(home).toContain("approved evidence record");
    expect(home).toContain("conceptual illustration");
  });

  it("does not introduce forbidden unsupported marketing claims", () => {
    const result = validateHomeContent(home);
    expect(result.narrativeFindings).toEqual([]);
  });
});

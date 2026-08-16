import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { validateSolutionsContent } from "@/lib/solutions-content-contract";

const solutionsPath = resolve("docs/marketing-content/solutions.md");

describe("QUE Phase 6 Solutions content contract", () => {
  it("passes the canonical Solutions page gate", () => {
    const result = validateSolutionsContent(readFileSync(solutionsPath, "utf8"));

    expect(result.wordCount).toBeGreaterThanOrEqual(4_000);
    expect(result.missingSections).toEqual([]);
    expect(result.missingLinks).toEqual([]);
    expect(result.missingUseCaseTerms).toEqual([]);
    expect(result.ctaFindings).toEqual([]);
    expect(result.evidenceFindings).toEqual([]);
    expect(result.narrativeFindings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("requires the complete use-case and evidence surface", () => {
    const result = validateSolutionsContent(
      "# Solutions\n\nA conceptual diagram has no provenance and the system guarantees outcomes.",
    );

    expect(result.ok).toBe(false);
    expect(result.missingSections.length).toBeGreaterThan(0);
    expect(result.missingLinks.length).toBeGreaterThan(0);
    expect(result.missingUseCaseTerms.length).toBeGreaterThan(0);
    expect(result.evidenceFindings.length).toBeGreaterThan(0);
    expect(result.narrativeFindings.length).toBeGreaterThan(0);
  });
});

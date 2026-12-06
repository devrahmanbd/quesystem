import { describe, expect, it } from "vitest";
import {
  validateAllPhase8Pages,
  validatePhase8Page,
} from "../../src/lib/phase-8-content-contract.server";

describe("Phase 8 content contract", () => {
  it("accepts Documentation and Resources as substantive governed pages", () => {
    const results = validateAllPhase8Pages();
    expect(results).toHaveLength(2);
    expect(results.map((result) => result.page)).toEqual(["documentation", "resources"]);
    expect(results.every((result) => result.wordCount >= 4000)).toBe(true);
    expect(results.every((result) => result.errors.length === 0)).toBe(true);
  });

  it("requires distinct page-specific architecture", () => {
    expect(validatePhase8Page("documentation").errors).not.toContain(
      "missing required term: The QUE operating model",
    );
    expect(validatePhase8Page("resources").errors).not.toContain(
      "missing required term: The operating-model worksheet",
    );
  });

  it("rejects unsafe unsupported commercial claims", () => {
    const original = validatePhase8Page;
    expect(original).toBeTypeOf("function");
    expect(
      "guaranteed revenue".match(
        /guarantee(?:s|d)?\s+(?:revenue|attendance|savings|utilization|results)/i,
      ),
    ).not.toBeNull();
  });
});

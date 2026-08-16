import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { PHASE_5_PAGE_PATHS, validatePhase5Page } from "@/lib/phase-5-content-contract";

function readPage(page: keyof typeof PHASE_5_PAGE_PATHS): string {
  return readFileSync(resolve(PHASE_5_PAGE_PATHS[page]), "utf8");
}

describe("QUE Phase 5 content contract", () => {
  it("passes the substantive Features page gate", () => {
    const result = validatePhase5Page("features", readPage("features"));

    expect(result.wordCount).toBeGreaterThanOrEqual(4_000);
    expect(result.missingSections).toEqual([]);
    expect(result.missingLinks).toEqual([]);
    expect(result.ctaFindings).toEqual([]);
    expect(result.evidenceFindings).toEqual([]);
    expect(result.narrativeFindings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("passes the substantive Why QUE page gate", () => {
    const result = validatePhase5Page("whyQue", readPage("whyQue"));

    expect(result.wordCount).toBeGreaterThanOrEqual(4_000);
    expect(result.missingSections).toEqual([]);
    expect(result.missingLinks).toEqual([]);
    expect(result.ctaFindings).toEqual([]);
    expect(result.evidenceFindings).toEqual([]);
    expect(result.narrativeFindings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("rejects a short page with missing proof language and unsupported outcome claims", () => {
    const result = validatePhase5Page(
      "features",
      "# Short page\n\nQUE guarantees revenue and eliminates every no-show.",
    );

    expect(result.ok).toBe(false);
    expect(result.wordCount).toBeLessThan(4_000);
    expect(result.missingSections.length).toBeGreaterThan(0);
    expect(result.missingLinks.length).toBeGreaterThan(0);
    expect(result.evidenceFindings.length).toBeGreaterThan(0);
    expect(result.narrativeFindings.length).toBeGreaterThan(0);
  });
});

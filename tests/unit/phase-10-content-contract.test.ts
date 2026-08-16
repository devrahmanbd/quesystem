import { describe, expect, it } from "vitest";
import {
  readPhase10Page,
  validateAllPhase10Pages,
  validatePhase10Page,
} from "@/lib/phase-10-content-contract";

describe("phase 10 content contract", () => {
  it("accepts Contact, Legal, and Refund Policy pages", () => {
    const results = validateAllPhase10Pages();
    expect(
      results.every((result) => result.ok),
      results.flatMap((result) => result.errors).join("\n"),
    ).toBe(true);
    expect(results.map((result) => result.wordCount)).toEqual([5489, 5587, 5496]);
  });

  it("preserves page-specific legal, consent, and review markers", () => {
    expect(validatePhase10Page("contact", readPhase10Page("contact")).errors).toEqual([]);
    expect(validatePhase10Page("legal", readPhase10Page("legal")).errors).toEqual([]);
    expect(validatePhase10Page("refund-policy", readPhase10Page("refund-policy")).errors).toEqual(
      [],
    );
  });

  it("rejects short pages and unsupported guarantees", () => {
    const result = validatePhase10Page(
      "refund-policy",
      "# QUE Refund Policy\n\nWe guarantee refunds and zero downtime.",
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/4,000|unsupported assertion|FAQ/i);
  });
});

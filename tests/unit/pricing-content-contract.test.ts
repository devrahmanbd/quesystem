import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { validatePricingContent } from "@/lib/pricing-content-contract";

const pricingPath = resolve("docs/marketing-content/pricing.md");

describe("QUE Phase 7 Pricing content contract", () => {
  it("passes the canonical Pricing page gate", () => {
    const result = validatePricingContent(readFileSync(pricingPath, "utf8"));

    expect(result.wordCount).toBeGreaterThanOrEqual(4_000);
    expect(result.missingSections).toEqual([]);
    expect(result.missingLinks).toEqual([]);
    expect(result.ctaFindings).toEqual([]);
    expect(result.commercialFindings).toEqual([]);
    expect(result.consentFindings).toEqual([]);
    expect(result.narrativeFindings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("rejects an incomplete or commercially unsafe pricing draft", () => {
    const result = validatePricingContent(
      "# Pricing\n\n$49 forever with a guaranteed 40% savings. Buy now before the discount ends.",
    );

    expect(result.ok).toBe(false);
    expect(result.missingSections.length).toBeGreaterThan(0);
    expect(result.missingLinks.length).toBeGreaterThan(0);
    expect(result.commercialFindings.length).toBeGreaterThan(0);
    expect(result.consentFindings.length).toBeGreaterThan(0);
    expect(result.narrativeFindings).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import {
  MARKETING_PAGE_CONTRACTS,
  MARKETING_PAGE_WORD_TARGET,
  MARKETING_SEO_CONTRACT_VERSION,
  marketingPageByPath,
  validateMarketingInventory,
} from "../../src/lib/marketing-seo";

describe("QUE marketing SEO contract", () => {
  it("pins the Phase 1 contract and eleven-page inventory", () => {
    expect(MARKETING_SEO_CONTRACT_VERSION).toBe("1.0.0");
    expect(MARKETING_PAGE_CONTRACTS).toHaveLength(11);
    expect(
      MARKETING_PAGE_CONTRACTS.every((page) => page.wordTarget >= MARKETING_PAGE_WORD_TARGET),
    ).toBe(true);
  });

  it("has a unique canonical path and no inventory findings", () => {
    expect(validateMarketingInventory()).toEqual([]);
    expect(new Set(MARKETING_PAGE_CONTRACTS.map((page) => page.path)).size).toBe(11);
    expect(new Set(MARKETING_PAGE_CONTRACTS.map((page) => page.id)).size).toBe(11);
  });

  it("keeps commercial and policy pages behind legal review", () => {
    for (const path of ["/pricing", "/contact", "/legal", "/legal/refunds"]) {
      expect(marketingPageByPath(path)?.legalReviewRequired).toBe(true);
    }
  });

  it("keeps the future why page separate from current supporting about content", () => {
    expect(marketingPageByPath("/why-que")?.path).toBe("/why-que");
    expect(marketingPageByPath("/about")).toBeUndefined();
  });

  it("requires meaningful metadata for every primary page", () => {
    for (const page of MARKETING_PAGE_CONTRACTS) {
      expect(page.title).toContain("QUE");
      expect(page.description.length).toBeGreaterThanOrEqual(20);
      expect(page.description.length).toBeLessThanOrEqual(160);
      expect(page.supportingRoutes.length).toBeGreaterThan(0);
    }
  });
});

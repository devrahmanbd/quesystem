import { describe, expect, it } from "vitest";
import { MARKETING_PAGE_CONTRACTS } from "../../src/lib/marketing-seo";
import {
  PHASE_1_AUDIENCES,
  PHASE_1_INTERNAL_LINKS,
  PHASE_1_PAGE_BRIEFS,
  PHASE_1_ROUTE_ALIASES,
  validatePhase1IA,
} from "../../src/lib/phase-1-ia";

describe("QUE Phase 1 information architecture contract", () => {
  it("covers the eleven governed marketing pages", () => {
    expect(MARKETING_PAGE_CONTRACTS).toHaveLength(11);
    expect(PHASE_1_PAGE_BRIEFS).toHaveLength(11);
    expect(validatePhase1IA()).toEqual([]);
  });

  it("defines six audiences with a job and decision barrier", () => {
    expect(PHASE_1_AUDIENCES).toHaveLength(6);
    for (const audience of PHASE_1_AUDIENCES) {
      expect(audience.jobToBeDone.length).toBeGreaterThan(40);
      expect(audience.decisionBarrier.length).toBeGreaterThan(40);
      expect(audience.primaryRoutes.length).toBeGreaterThan(0);
    }
  });

  it("requires a 4,000-word brief and evidence requirement for every page", () => {
    for (const brief of PHASE_1_PAGE_BRIEFS) {
      expect(brief.minimumMeaningfulWords).toBe(4000);
      expect(brief.coreQuestion).toMatch(/\?/);
      expect(brief.proofRequirement.length).toBeGreaterThan(40);
      expect(brief.primaryCta.length).toBeGreaterThan(3);
      expect(brief.secondaryCta.length).toBeGreaterThan(3);
    }
  });

  it("maps alternate requested slugs to the established canonical paths", () => {
    expect(PHASE_1_ROUTE_ALIASES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ alias: "/documentation", canonicalPath: "/docs" }),
        expect.objectContaining({ alias: "/refund-policy", canonicalPath: "/legal/refunds" }),
      ]),
    );
  });

  it("gives every primary page a contextual link source", () => {
    const sources = new Set(PHASE_1_INTERNAL_LINKS.map((link) => link.from));
    for (const page of MARKETING_PAGE_CONTRACTS) expect(sources.has(page.path)).toBe(true);
  });

  it("does not authorize internal links into private or API namespaces", () => {
    expect(
      PHASE_1_INTERNAL_LINKS.some((link) =>
        /^\/(api|auth|dashboard|account|embed|u|m)(\/|$)/.test(link.to),
      ),
    ).toBe(false);
  });
});

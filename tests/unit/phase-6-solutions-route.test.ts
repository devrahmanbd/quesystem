import { describe, expect, it } from "vitest";
import {
  getMissingSolutionInternalLinks,
  getSolutionRouteContract,
  isSupportedSolutionPath,
  SOLUTIONS_HUB_ROUTE,
  SOLUTIONS_ROUTE_CONTRACT,
  SUPPORTED_SOLUTION_SLUGS,
} from "@/lib/phase-6-solutions-route";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("QUE Phase 6 Solutions route contract", () => {
  it("covers the canonical hub and every supported child slug", () => {
    expect(SOLUTIONS_ROUTE_CONTRACT.map((route) => route.path)).toEqual([
      "/solutions",
      "/solutions/clinics-medspas",
      "/solutions/studios-salons",
      "/solutions/multi-location-teams",
    ]);
    expect(SOLUTIONS_ROUTE_CONTRACT.every((route) => route.requiresLongFormReview)).toBe(true);
  });

  it("binds each supported slug to governed content and canonical metadata", () => {
    for (const slug of SUPPORTED_SOLUTION_SLUGS) {
      const route = getSolutionRouteContract(slug);
      expect(route.path).toBe(`${SOLUTIONS_HUB_ROUTE}/${slug}`);
      expect(route.canonical).toBe(route.path);
      expect(route.title.length).toBeGreaterThan(10);
      expect(route.description.length).toBeGreaterThan(40);
    }
  });

  it("accepts only public Solutions paths", () => {
    expect(isSupportedSolutionPath("/solutions")).toBe(true);
    expect(isSupportedSolutionPath("/solutions/clinics-medspas")).toBe(true);
    expect(isSupportedSolutionPath("/solutions/unknown")).toBe(false);
    expect(isSupportedSolutionPath("/dashboard/solutions")).toBe(false);
    expect(isSupportedSolutionPath("/api/solutions")).toBe(false);
  });

  it("verifies the canonical Solutions artifact has all governed internal links", () => {
    const markdown = readFileSync(resolve("docs/marketing-content/solutions.md"), "utf8");
    expect(getMissingSolutionInternalLinks(markdown)).toEqual([]);
  });
});

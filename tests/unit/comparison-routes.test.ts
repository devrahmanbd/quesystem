import { describe, it, expect } from "vitest";
import {
  COMPARISON_COMPETITORS,
  getCompetitor,
  listCompetitors,
} from "@/lib/comparison-data";
import fs from "fs";
import path from "path";

describe("Comparison Hub & Competitor Pages Integrity", () => {
  const REQUIRED_SLUGS = ["calendly", "cal-com", "acuity", "fresha"] as const;

  it("registers all 4 required competitor pages", () => {
    const list = listCompetitors();
    expect(list.length).toBeGreaterThanOrEqual(4);

    const slugs = list.map((c) => c.slug);
    for (const req of REQUIRED_SLUGS) {
      expect(slugs).toContain(req);
    }
  });

  REQUIRED_SLUGS.forEach((slug) => {
    describe(`Competitor Route Data: /compare/${slug}`, () => {
      const comp = getCompetitor(slug);

      it("exists and has valid identity attributes", () => {
        expect(comp).toBeDefined();
        expect(comp?.slug).toBe(slug);
        expect(comp?.name.length).toBeGreaterThan(0);
        expect(comp?.category.length).toBeGreaterThan(0);
        expect(comp?.tagline.length).toBeGreaterThan(0);
        expect(comp?.verdict.length).toBeGreaterThan(0);
        expect(comp?.pricingSummary.length).toBeGreaterThan(0);
      });

      it("contains a multi-point side-by-side feature matrix", () => {
        expect(comp?.matrix.length).toBeGreaterThanOrEqual(5);
        for (const row of comp!.matrix) {
          expect(row.feature).toBeDefined();
          expect(row.que).toBeDefined();
          expect(row.competitor).toBeDefined();
          expect(["critical", "high", "standard"]).toContain(row.importance);
        }
      });

      it("includes balanced pros, cons, and when-to-choose editorial guidance", () => {
        expect(comp?.prosQue.length).toBeGreaterThanOrEqual(3);
        expect(comp?.consCompetitor.length).toBeGreaterThanOrEqual(3);
        expect(comp?.whenToChooseCompetitor.length).toBeGreaterThan(20);
      });

      it("provides an FAQ array with at least 2 high-intent Q&As for FAQPage schema", () => {
        expect(comp?.faq.length).toBeGreaterThanOrEqual(2);
        for (const item of comp!.faq) {
          expect(item.question.length).toBeGreaterThan(10);
          expect(item.answer.length).toBeGreaterThan(30);
        }
      });
    });
  });

  it("verifies the Calendly comparison specifies 3-way resource constraint vs single person", () => {
    const calendly = getCompetitor("calendly");
    const constraintRow = calendly?.matrix.find((m) =>
      m.feature.includes("Compound Capacity")
    );
    expect(constraintRow).toBeDefined();
    expect(constraintRow?.que).toContain("Native Atomic Join");
  });

  it("verifies the Fresha comparison explicitly highlights the 0% vs 20% commission take-rate", () => {
    const fresha = getCompetitor("fresha");
    const commissionRow = fresha?.matrix.find((m) =>
      m.feature.includes("Commission")
    );
    expect(commissionRow).toBeDefined();
    expect(commissionRow?.que).toContain("0%");
    expect(commissionRow?.competitor).toContain("20%");
  });

  it("verifies the Cal.com comparison does not claim an MCP server (claim-ledger row 10)", () => {
    const calcom = getCompetitor("cal-com");
    const mcpRow = calcom?.matrix.find((m) => m.feature.includes("MCP"));
    expect(mcpRow).toBeUndefined();
  });

  it("verifies the Acuity comparison highlights mobile speed and SSR load time", () => {
    const acuity = getCompetitor("acuity");
    const speedRow = acuity?.matrix.find((m) => m.feature.includes("Speed"));
    expect(speedRow).toBeDefined();
    expect(speedRow?.que).toContain("Sub-400ms");
  });

  it("comparison data contains no MCP server claims", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "src/lib/comparison-data.ts"),
      "utf-8",
    );
    expect(content).not.toContain("MCP");
    expect(content).not.toContain("check_capacity");
  });
});

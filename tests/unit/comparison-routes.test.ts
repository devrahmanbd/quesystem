import { describe, it, expect } from "vitest";
import { COMPARISON_COMPETITORS, getCompetitor, listCompetitors } from "@/lib/comparison-data";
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
        expect(comp?.positioning.length).toBeGreaterThan(0);
        expect(comp?.pricingNote.length).toBeGreaterThan(0);
      });

      it("contains a multi-point capability table of verified QUE mechanisms", () => {
        expect(comp?.capabilities.length).toBeGreaterThanOrEqual(5);
        for (const row of comp!.capabilities) {
          expect(row.feature).toBeDefined();
          expect(row.que).toBeDefined();
          expect(row.why).toBeDefined();
          expect(["critical", "high", "standard"]).toContain(row.importance);
        }
      });

      it("includes balanced strengths, fit differences, and when-to-choose editorial guidance", () => {
        expect(comp?.strengths.length).toBeGreaterThanOrEqual(3);
        expect(comp?.fitDifferences.length).toBeGreaterThanOrEqual(3);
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

  it("verifies the Calendly comparison states single-transaction admission guarded by advisory locks", () => {
    const calendly = getCompetitor("calendly");
    const admissionRow = calendly?.capabilities.find((m) =>
      m.feature.includes("One booking per slot"),
    );
    expect(admissionRow).toBeDefined();
    expect(admissionRow?.que).toContain("advisory locks");
  });

  it("verifies the Fresha comparison states QUE takes no commission, with no competitor figure", () => {
    const fresha = getCompetitor("fresha");
    const pricingRow = fresha?.capabilities.find((m) => m.feature.includes("Flat monthly rate"));
    expect(pricingRow).toBeDefined();
    expect(pricingRow?.que).toContain("no commission");
    expect(fresha?.pricingNote).toContain("no commission");
  });

  it("verifies the Cal.com comparison does not claim an MCP server (claim-ledger row 10)", () => {
    const calcom = getCompetitor("cal-com");
    const mcpRow = calcom?.capabilities.find((m) => m.feature.includes("MCP"));
    expect(mcpRow).toBeUndefined();
  });

  it("verifies the Acuity comparison states branded booking pages without an invented load time", () => {
    const acuity = getCompetitor("acuity");
    const deliveryRow = acuity?.capabilities.find((m) =>
      m.feature.includes("Booking page delivery"),
    );
    expect(deliveryRow).toBeDefined();
    expect(deliveryRow?.que).toContain("Branded booking pages");
    expect(deliveryRow?.que).not.toMatch(/\d+\s*(ms|seconds?)/i);
  });

  it("comparison data contains no MCP server claims", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "src/lib/comparison-data.ts"),
      "utf-8",
    );
    expect(content).not.toContain("MCP");
    expect(content).not.toContain("check_capacity");
  });

  it("comparison data contains no unverified figures or removed claims (2026-11-18 investigation)", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "src/lib/comparison-data.ts"),
      "utf-8",
    );
    for (const banned of [
      "PITR",
      "card hold",
      "Apple Calendar",
      "20%",
      "Sub-400ms",
      "300KB",
      "85%",
      "34%",
      "Cartesian",
      "3-way",
      "blue-green",
      "Shield Payroll",
      "direct carrier",
    ]) {
      expect(content).not.toContain(banned);
    }
  });
});

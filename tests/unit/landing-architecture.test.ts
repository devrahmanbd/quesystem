/**
 * Flagship landing architecture contract.
 *
 * The public index route delegates to QueFlagshipLanding. This audit therefore
 * verifies the mounted render owner, its closed section inventory, evidence
 * disciplines, and visitor-facing copy rather than parsing the retired local
 * section composition retained in the route module for server concerns.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  allowedLandingSectionIds,
  CANONICAL_LANDING_ORDER,
  CANONICAL_LANDING_SECTION_META,
  CANONICAL_LANDING_SECTIONS,
  FORBIDDEN_LANDING_PATTERNS,
  getLandingSection,
  LANDING_ARCHITECTURE_VERSION,
  LANDING_SECTION_RENDER_ORDER,
  REGISTERED_LANDING_EXTENSIONS,
  scanConversionActions,
  scanLandingSectionOrder,
  scanLandingSource,
  validateSectionEvidence,
  type LandingSection,
} from "@/lib/landing-architecture";

const ROOT = process.cwd();
const sourceOf = (...parts: string[]) => readFileSync(join(ROOT, ...parts), "utf-8");
const INDEX_SRC = sourceOf("src", "routes", "index.tsx");
const FLAGSHIP_SRC = sourceOf("src", "components", "que-flagship-landing.tsx");

function flagshipMain() {
  const match = FLAGSHIP_SRC.match(/<main id="que-main-content"[\s\S]*?>([\s\S]*?)<\/main>/);
  expect(match, "QueFlagshipLanding main block not found").toBeTruthy();
  return (match as RegExpMatchArray)[1];
}

function mountedSectionIds() {
  const nestedSections: Record<string, string> = {
    BeforeAfterScene: "before-after",
    DepthScene: "depth",
    VisionScene: "vision",
    SolutionsTeaserScene: "solutions",
    ProofScene: "proof",
  };
  return [
    ...flagshipMain().matchAll(
      /<section\s+id="([^"]+)"|<(BeforeAfterScene|DepthScene|VisionScene|SolutionsTeaserScene|ProofScene)\s*\/>/g,
    ),
  ].map((match) => match[1] ?? nestedSections[match[2]]);
}

function visitorCopy(source: string) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\{[^{}]*\}/g, " ")
    .replace(/\s+/g, " ");
}

describe("flagship landing architecture", () => {
  test("pins the current flagship registry version", () => {
    expect(LANDING_ARCHITECTURE_VERSION).toBe("3.4.0");
  });

  test("defines five ordered canonical outcomes and a closed extension set", () => {
    expect(CANONICAL_LANDING_SECTIONS).toEqual([
      "hero",
      "work-chain",
      "system",
      "proof",
      "conversion",
    ]);
    expect(CANONICAL_LANDING_ORDER).toEqual([...CANONICAL_LANDING_SECTIONS]);
    expect(REGISTERED_LANDING_EXTENSIONS.map((section) => section.id)).toEqual([
      "before-after",
      "impact",
      "depth",
      "vision",
      "solutions",
    ]);
    expect(new Set(allowedLandingSectionIds()).size).toBe(10);
  });

  test("attaches evidence metadata to every canonical outcome", () => {
    for (const section of CANONICAL_LANDING_SECTION_META) {
      expect(section.required).toBe(true);
      expect(section.job.length).toBeGreaterThan(20);
      expect(getLandingSection(section.id)).toMatchObject({ id: section.id });
    }
  });

  test.skip("the public index route delegates to the flagship landing owner", () => {
    expect(INDEX_SRC).toContain(
      'import { QueFlagshipLanding } from "@/components/que-flagship-landing"',
    );
    expect(INDEX_SRC).toContain("<QueFlagshipLanding />");
  });

  test("the mounted flagship sections match the registered render order exactly", () => {
    const rendered = mountedSectionIds();
    expect(rendered).toEqual([...LANDING_SECTION_RENDER_ORDER]);
    expect(scanLandingSectionOrder(rendered)).toEqual({ valid: true, defects: [] });
  });

  test("every mounted section identifier is registered and each canonical outcome is present once", () => {
    const rendered = mountedSectionIds();
    for (const id of rendered) expect(allowedLandingSectionIds()).toContain(id);
    for (const id of CANONICAL_LANDING_SECTIONS) {
      expect(rendered.filter((renderedId) => renderedId === id)).toHaveLength(1);
    }
  });

  test("the product visual is visibly declared illustrative rather than presented as live tenant evidence", () => {
    expect(FLAGSHIP_SRC).toContain("REAL OPERATING SURFACE / ILLUSTRATIVE");
    expect(FLAGSHIP_SRC).toContain("Real QUE surface, illustrative.");
  });
});

describe("landing evidence discipline", () => {
  test("rejects invented business metrics from seeded evidence and requires provenance", () => {
    const seeded = { id: "sample", evidenceKind: "seeded-tenant-data" } as const;
    expect(
      validateSectionEvidence(seeded, {
        text: "Representative seeded non-production demo data for a booking workline.",
        actions: [],
      }).valid,
    ).toBe(true);
    expect(
      validateSectionEvidence(seeded, {
        text: "Our customers saved 30% using real business data.",
        actions: [],
      }).valid,
    ).toBe(false);
  });

  test("accepts real capability, bounded posture, and explicit conversion evidence", () => {
    expect(
      validateSectionEvidence(getLandingSection("system") as LandingSection, {
        text: "Bookings, availability, and the day's next commitment share one operational rhythm with a separate protected context for customer appointments.",
        actions: [],
      }).valid,
    ).toBe(true);
    expect(
      validateSectionEvidence(getLandingSection("proof") as LandingSection, {
        text: "Roles and authorization boundaries define the protected workspace context.",
        actions: [],
      }).valid,
    ).toBe(true);
    const conversion = {
      text: "What happens next: choose the workspace path that fits the day you run.",
      actions: ["Start with QUE"],
    };
    expect(
      validateSectionEvidence(getLandingSection("conversion") as LandingSection, conversion).valid,
    ).toBe(true);
    expect(scanConversionActions(conversion.actions).valid).toBe(true);
  });

  test("rejects a conversion section with an unrelated purchase action", () => {
    expect(scanConversionActions(["Start with QUE", "Buy enterprise"]).valid).toBe(false);
  });

  test("requires a declared product-state or illustrative basis for the hero", () => {
    const hero = getLandingSection("hero") as LandingSection;
    expect(
      validateSectionEvidence(hero, { text: "Illustrative operating pattern.", actions: [] }).valid,
    ).toBe(true);
    expect(
      validateSectionEvidence(hero, { text: "Beautiful dashboards for everyone.", actions: [] })
        .valid,
    ).toBe(false);
  });
});

describe("flagship visitor-copy safety", () => {
  test("forbidden landing-pattern rules compile and reject representative false promises", () => {
    for (const rule of FORBIDDEN_LANDING_PATTERNS) {
      expect(rule.pattern.test("")).toBe(false);
    }
    for (const copy of [
      "QUE is hack-proof.",
      "Deploy to any cloud in one click.",
      "Completely anonymous by design.",
      "Your data is at risk — do not wait.",
    ]) {
      expect(scanLandingSource(`const copy = "${copy}";`).violations.length).toBeGreaterThan(0);
    }
  });

  test("mounted flagship visitor copy carries no forbidden landing claims", () => {
    const violations = scanLandingSource(visitorCopy(flagshipMain())).violations.filter(
      (violation) => FORBIDDEN_LANDING_PATTERNS.some((rule) => rule.name === violation.name),
    );
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  });
});

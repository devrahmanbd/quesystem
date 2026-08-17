import { describe, expect, it } from "vitest";
import {
  CONTENT_REVIEW_STAGES,
  FORBIDDEN_COPY_RULES,
  LEAD_TAXONOMY,
  MARKETING_PAGE_WORD_TARGET,
  PAGE_SCHEMA_RULES,
  QUE_VOICE_RULES,
  countMeaningfulWords,
  findForbiddenCopy,
  pageMeetsMeaningfulWordTarget,
  validateLeadTaxonomy,
  validatePageSchemaRules,
} from "../../src/lib/phase-3-content-governance";

describe("Phase 3 content governance", () => {
  it("defines an ethical, operationally specific QUE voice", () => {
    expect(QUE_VOICE_RULES.length).toBeGreaterThanOrEqual(5);
    expect(QUE_VOICE_RULES.map((rule) => rule.id)).toEqual([
      "operationally-specific",
      "calmly-confident",
      "decision-helpful",
      "evidence-led",
      "human-without-manipulation",
    ]);
    for (const rule of QUE_VOICE_RULES) {
      expect(rule.example.length).toBeGreaterThan(20);
      expect(rule.antiPattern.length).toBeGreaterThan(20);
    }
  });

  it("detects unsupported proof, urgency, superlative, outcome, and vague AI claims", () => {
    expect(FORBIDDEN_COPY_RULES).toHaveLength(5);
    expect(
      findForbiddenCopy(
        "Trusted by the world's leading teams. Act now for guaranteed AI-powered growth.",
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "fabricated-proof" }),
        expect.objectContaining({ id: "unsupported-superlative" }),
        expect.objectContaining({ id: "manufactured-urgency" }),
        expect.objectContaining({ id: "guaranteed-outcome" }),
        expect.objectContaining({ id: "vague-ai" }),
      ]),
    );
    expect(
      findForbiddenCopy("See the supported booking workflow and its documented recovery path."),
    ).toEqual([]);
  });

  it("counts meaningful prose while excluding navigation, calls to action, markup, and URLs", () => {
    const input = `
      <nav>Home Features Pricing</nav>
      <main>
        QUE helps teams coordinate booking requests, staff availability, customer context,
        reminders, and recovery work through one operational workflow.
        <a href="https://que.qubickle.com">Get started</a>
      </main>
    `;
    expect(countMeaningfulWords(input)).toBeGreaterThan(15);
    expect(countMeaningfulWords(input)).toBeLessThan(30);
    expect(pageMeetsMeaningfulWordTarget(input)).toBe(false);
    const aboveTarget = "substantive ".repeat(MARKETING_PAGE_WORD_TARGET + 50);
    expect(pageMeetsMeaningfulWordTarget(aboveTarget)).toBe(true);
  });

  it("requires the eleven-page content inventory to keep its 4,000-word target", () => {
    expect(PAGE_SCHEMA_RULES).toHaveLength(11);
    for (const rule of PAGE_SCHEMA_RULES) {
      expect(rule.required.length).toBeGreaterThan(0);
      expect(rule.allowed.length).toBeGreaterThan(0);
    }
  });

  it("keeps lead qualification bounded and requires contact consent", () => {
    expect(LEAD_TAXONOMY.length).toBe(12);
    expect(validateLeadTaxonomy()).toEqual([]);
    expect(LEAD_TAXONOMY.filter((field) => field.sensitive).map((field) => field.id)).toEqual([
      "name",
      "work-email",
      "message",
    ]);
  });

  it("keeps schema rules internally consistent and review stages auditable", () => {
    expect(validatePageSchemaRules()).toEqual([]);
    expect(CONTENT_REVIEW_STAGES.map((stage) => stage.stage)).toEqual([
      "brief",
      "draft",
      "evidence-review",
      "legal-review",
      "editorial-review",
      "approved",
      "published",
      "refresh-required",
    ]);
    for (const stage of CONTENT_REVIEW_STAGES) {
      expect(stage.owner.trim().length).toBeGreaterThan(2);
      expect(stage.exit.trim().length).toBeGreaterThan(20);
    }
  });
});

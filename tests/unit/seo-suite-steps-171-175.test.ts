import { describe, it, expect } from "vitest";
import {
  interpolateSeoTemplate,
  extractTemplateVariables,
  DEFAULT_SEO_TEMPLATES,
} from "@/lib/seo/templates";
import { analyzeReadability, countSyllables } from "@/lib/seo/readability";
import { SERP_LIMITS } from "@/lib/seo-suite-contract";

describe("Phase J: SEO Suite Steps 171-175 Unit & Contract Tests", () => {
  describe("Step 171 & 173: SERP Limits & Pixel Budgets", () => {
    it("adheres strictly to §U6 SERP limit contracts", () => {
      expect(SERP_LIMITS.titleChars).toBe(60);
      expect(SERP_LIMITS.titlePixels).toBe(580);
      expect(SERP_LIMITS.descriptionChars).toBe(160);
      expect(SERP_LIMITS.descriptionPixels).toBe(990);
    });

    it("evaluates simulated character and pixel length thresholds accurately", () => {
      const shortTitle = "About Our Clinic";
      const exactTitle = "Award-Winning Dermatology & MedSpa Clinic | Expert Consults";
      const longTitle =
        "Award-Winning Dermatology & MedSpa Clinic Offering Exceptional Aesthetic Skin Consultations In Downtown Manhattan NYC";

      expect(shortTitle.length).toBeLessThanOrEqual(SERP_LIMITS.titleChars);
      expect(exactTitle.length).toBeLessThanOrEqual(SERP_LIMITS.titleChars);
      expect(longTitle.length).toBeGreaterThan(SERP_LIMITS.titleChars);

      // Pixel calculations: standard Arial ~8.6px per char
      const exactPixels = exactTitle.length * 8.6;
      expect(exactPixels).toBeLessThanOrEqual(SERP_LIMITS.titlePixels);

      const longPixels = longTitle.length * 8.6;
      expect(longPixels).toBeGreaterThan(SERP_LIMITS.titlePixels);
    });
  });

  describe("Step 172: Title & Description Template Variable Substitution", () => {
    it("substitutes all standard template variables accurately", () => {
      const template = "%post_title% %sep% %site_title% — Book by %current_year%";
      const context = {
        pageTitle: "Facial Rejuvenation",
        siteTitle: "Aura MedSpa",
        separator: "·",
        currentDate: new Date("2026-06-15T00:00:00Z"),
      };

      const result = interpolateSeoTemplate(template, context);
      expect(result).toBe("Facial Rejuvenation · Aura MedSpa — Book by 2026");
    });

    it("provides sane fallbacks when template is empty or variables are missing", () => {
      const emptyTemplateResult = interpolateSeoTemplate("", {
        pageTitle: "Contact Us",
        siteTitle: "Aura Clinic",
        separator: "|",
      });
      expect(emptyTemplateResult).toBe("Contact Us | Aura Clinic");

      const defaultPost = interpolateSeoTemplate(DEFAULT_SEO_TEMPLATES.post.title, {
        pageTitle: "Winter Skincare Guide",
        siteTitle: "Aura MedSpa",
      });
      expect(defaultPost).toBe("Winter Skincare Guide — Aura MedSpa");
    });

    it("extracts template variable tokens cleanly", () => {
      const template = "%site_title% - %page_title% (%category%) by %author% in %year%";
      const vars = extractTemplateVariables(template);
      expect(vars).toContain("%site_title%");
      expect(vars).toContain("%page_title%");
      expect(vars).toContain("%category%");
      expect(vars).toContain("%author%");
      expect(vars).toContain("%year%");
    });
  });

  describe("Step 175: Readability Analysis (Flesch, Sentences, Transitions, Passive)", () => {
    it("counts syllables with phonetic heuristics", () => {
      expect(countSyllables("cat")).toBe(1);
      expect(countSyllables("simple")).toBe(2);
      expect(countSyllables("beautiful")).toBe(3);
      expect(countSyllables("extraordinary")).toBeGreaterThanOrEqual(5);
    });

    it("calculates Flesch reading ease and grade level for accessible text", () => {
      const simpleText = `
        The clinic is open every day. You can book an appointment online anytime.
        Our doctors are friendly and skilled. We want to help you look and feel your best.
        Please call us if you have any questions.
      `;

      const report = analyzeReadability(simpleText);
      expect(report.metrics.fleschScore).toBeGreaterThanOrEqual(70);
      expect(report.rating).toMatch(/Easy|Standard/);
      expect(report.score).toBeGreaterThanOrEqual(75);
    });

    it("flags excessively long sentences (> 20 words)", () => {
      const longSentenceText = `
        When you visit our state-of-the-art facility located conveniently in the historic downtown medical district of the city,
        you will experience unparalleled compassionate care delivered by our team of board-certified specialists who have dedicated their entire careers to aesthetic excellence.
      `;

      const report = analyzeReadability(longSentenceText);
      expect(report.metrics.longSentencesCount).toBeGreaterThan(0);
      expect(report.metrics.longSentencesPercentage).toBe(100);
      const longSentenceIssue = report.issues.find((i) => i.type === "sentence_length");
      expect(longSentenceIssue).toBeDefined();
    });

    it("detects transition words density and flags low usage", () => {
      const textWithoutTransitions = `
        We offer laser skin resurfacing.
        The procedure takes thirty minutes.
        Patients return to work the next day.
        Results appear within two weeks.
      `;

      const lowReport = analyzeReadability(textWithoutTransitions);
      expect(lowReport.metrics.transitionPercentage).toBe(0);
      expect(lowReport.issues.some((i) => i.type === "transition_words")).toBe(true);

      const textWithTransitions = `
        We offer laser skin resurfacing for damaged skin.
        However, the procedure only takes thirty minutes to complete.
        Consequently, patients can return to work the next day with confidence.
        For example, most clients notice radiant results within two weeks.
      `;

      const goodReport = analyzeReadability(textWithTransitions);
      expect(goodReport.metrics.transitionPercentage).toBeGreaterThanOrEqual(50);
    });

    it("handles empty and single-word content gracefully", () => {
      const emptyReport = analyzeReadability("");
      expect(emptyReport.score).toBe(0);
      expect(emptyReport.metrics.wordCount).toBe(0);

      const singleWordReport = analyzeReadability("Hello");
      expect(singleWordReport.metrics.wordCount).toBe(1);
    });
  });
});

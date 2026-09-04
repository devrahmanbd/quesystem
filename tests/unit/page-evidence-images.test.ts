import { describe, expect, it } from "vitest";
import {
  evidenceForPage,
  PAGE_EVIDENCE_IMAGES,
  PAGE_EVIDENCE_IMAGES_EXTENDED,
  PHASE_8_EVIDENCE_IMAGES,
  TRUST_EVIDENCE_IMAGES,
} from "../../src/lib/page-evidence-images";

describe("page-evidence-images", () => {
  describe("evidenceForPage", () => {
    it("resolves a direct key from PAGE_EVIDENCE_IMAGES", () => {
      expect(evidenceForPage("features")).toEqual(PAGE_EVIDENCE_IMAGES.features);
      expect(evidenceForPage("whyQue")).toEqual(PAGE_EVIDENCE_IMAGES.whyQue);
    });

    it("resolves an extended key from PAGE_EVIDENCE_IMAGES_EXTENDED", () => {
      expect(evidenceForPage("pricing")).toEqual(PAGE_EVIDENCE_IMAGES_EXTENDED.pricing);
      expect(evidenceForPage("solutions")).toEqual(PAGE_EVIDENCE_IMAGES_EXTENDED.solutions);
    });

    it("returns undefined for an unknown key", () => {
      expect(evidenceForPage("unknown-page")).toBeUndefined();
      expect(evidenceForPage("documentation")).toBeUndefined(); // In PHASE_8_EVIDENCE_IMAGES, not PAGE_EVIDENCE_IMAGES
      expect(evidenceForPage("/contact")).toBeUndefined(); // In TRUST_EVIDENCE_IMAGES, not PAGE_EVIDENCE_IMAGES
    });
  });

  describe("Evidence image maps", () => {
    it("all direct images have src and alt properties", () => {
      for (const [key, value] of Object.entries(PAGE_EVIDENCE_IMAGES)) {
        expect(value).toHaveProperty("src");
        expect(typeof value.src).toBe("string");
        expect(value).toHaveProperty("alt");
        expect(typeof value.alt).toBe("string");
      }
    });

    it("all extended images have src and alt properties", () => {
      for (const [key, value] of Object.entries(PAGE_EVIDENCE_IMAGES_EXTENDED)) {
        expect(value).toHaveProperty("src");
        expect(typeof value.src).toBe("string");
        expect(value).toHaveProperty("alt");
        expect(typeof value.alt).toBe("string");
      }
    });

    it("all phase 8 images have src and alt properties", () => {
      for (const [key, value] of Object.entries(PHASE_8_EVIDENCE_IMAGES)) {
        expect(value).toHaveProperty("src");
        expect(typeof value.src).toBe("string");
        expect(value).toHaveProperty("alt");
        expect(typeof value.alt).toBe("string");
      }
    });

    it("all trust images have src, alt, and label properties", () => {
      for (const [key, value] of Object.entries(TRUST_EVIDENCE_IMAGES)) {
        expect(value).toHaveProperty("src");
        expect(typeof value.src).toBe("string");
        expect(value).toHaveProperty("alt");
        expect(typeof value.alt).toBe("string");
        expect(value).toHaveProperty("label");
        expect(typeof value.label).toBe("string");
      }
    });
  });
});

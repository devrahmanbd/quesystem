import { describe, expect, it } from "vitest";
import {
  PHASE_3_EVIDENCE_RECORDS,
  PHASE_3_VISUAL_ASSETS,
  validateEvidenceRecord,
  validatePhase3EvidenceRegistry,
  validateVisualAsset,
} from "../../src/lib/marketing-evidence";

describe("QUE marketing evidence contract", () => {
  it("registers evidence with provenance and page mappings", () => {
    expect(PHASE_3_EVIDENCE_RECORDS.length).toBeGreaterThanOrEqual(3);
    for (const record of PHASE_3_EVIDENCE_RECORDS) {
      expect(record.pageIds.length).toBeGreaterThan(0);
      expect(record.sourcePath.length).toBeGreaterThan(0);
      expect(validateEvidenceRecord(record)).toEqual([]);
    }
  });

  it("keeps conceptual art separate from current product proof", () => {
    const conceptual = PHASE_3_VISUAL_ASSETS.find((asset) => asset.conceptual);
    expect(conceptual?.kind).toBe("conceptual-art");
    expect(conceptual?.reducedMotionFallback).toBeTruthy();
  });

  it("requires self-hosting, alt text, and reduced-motion fallbacks", () => {
    for (const asset of PHASE_3_VISUAL_ASSETS) {
      expect(validateVisualAsset(asset)).toEqual([]);
    }
    expect(
      validateVisualAsset({
        assetId: "remote",
        kind: "conceptual-art",
        source: "https://example.test/asset.svg",
        selfHosted: false,
        conceptual: true,
        altText: "Conceptual illustration.",
        reducedMotionFallback: "Static illustration.",
        breakpointCoverage: ["desktop"],
        contrastVerified: true,
        reviewStatus: "approved",
      }),
    ).toContain("remote: marketing visual assets must be self-hosted");
  });

  it("passes the registered Phase 3 evidence gate", () => {
    expect(validatePhase3EvidenceRegistry()).toEqual([]);
  });
});

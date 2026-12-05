import { describe, expect, it } from "vitest";
import {
  EMOTION_SIGNAL_MAP,
  EXPRESSION_CUES,
  FORBIDDEN_EXPRESSION_CUES,
  PRODUCT_EMOTION_CONTRACT_VERSION,
  PRODUCT_MOMENTS,
  PRODUCT_MOMENT_POLICIES,
  auditProductMomentExpressions,
  emotionMomentAttributes,
  validateProductMomentExpression,
} from "@/lib/product-emotion";

describe("product emotion contract §1.3", () => {
  it("is versioned and keeps a closed five-moment map", () => {
    expect(PRODUCT_EMOTION_CONTRACT_VERSION).toBe("1.3.0");
    expect(PRODUCT_MOMENTS).toEqual([
      "dashboard-open",
      "action-complete",
      "exception-seen",
      "context-switch",
      "public-visit",
    ]);
    expect(Object.keys(PRODUCT_MOMENT_POLICIES)).toHaveLength(PRODUCT_MOMENTS.length);
  });

  it("uses only the existing stable attention signal vocabulary", () => {
    const known = new Set([
      "action",
      "energy",
      "attention",
      "live",
      "risk",
      "completion",
      "failure",
      "neutral",
    ]);
    for (const signals of Object.values(EMOTION_SIGNAL_MAP)) {
      for (const signal of signals) expect(known.has(signal)).toBe(true);
    }
  });

  it("requires calm, explicit dashboard grouping with one primary action", () => {
    const result = validateProductMomentExpression({
      moment: "dashboard-open",
      zone: "workline",
      signals: ["neutral", "action"],
      cues: ["dominant-action-cluster", "quiet-secondary-information", "workline-priority"],
      primaryActionCount: 1,
      hasVisibleMeaning: true,
      hasNonColorMeaning: true,
    });
    expect(result.ok).toBe(true);
    expect(result.feeling).toBe("operational-clarity");
  });

  it("rejects celebratory or looping completion feedback", () => {
    const result = validateProductMomentExpression({
      moment: "action-complete",
      zone: "feedback",
      signals: ["completion"],
      cues: ["settled-confirmation", "timeline-update", "single-settle-motion"],
      forbiddenCuesPresent: ["confetti", "repeated-pulse"],
      primaryActionCount: 0,
      hasVisibleMeaning: true,
      hasNonColorMeaning: true,
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("FORBIDDEN_CUE");
  });

  it("requires an affected object and one recovery path for exceptions", () => {
    const result = validateProductMomentExpression({
      moment: "exception-seen",
      zone: "feedback",
      signals: ["risk"],
      cues: ["direct-exception-label", "affected-object", "single-resolution-path"],
      primaryActionCount: 1,
      hasVisibleMeaning: true,
      hasNonColorMeaning: true,
      hasAffectedObject: false,
      hasResolutionPath: false,
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(["MISSING_AFFECTED_OBJECT", "MISSING_RESOLUTION_PATH"]),
    );
  });

  it("requires role identity during context switches", () => {
    const result = validateProductMomentExpression({
      moment: "context-switch",
      zone: "navigation",
      signals: ["neutral"],
      cues: ["role-name", "identity-cue", "clean-context-transition"],
      primaryActionCount: 0,
      hasVisibleMeaning: true,
      hasNonColorMeaning: true,
      hasRoleIdentity: false,
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("MISSING_ROLE_IDENTITY");
  });

  it("rejects conceptual evidence from public product proof", () => {
    const result = validateProductMomentExpression({
      moment: "public-visit",
      zone: "content",
      signals: ["energy", "neutral"],
      cues: ["product-evidence", "real-workflow-language", "single-primary-cta"],
      primaryActionCount: 1,
      hasVisibleMeaning: true,
      hasNonColorMeaning: true,
      evidenceSource: "conceptual-copy",
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("UNAPPROVED_EVIDENCE");
  });

  it("rejects color-only meaning and multiple primary actions", () => {
    const result = validateProductMomentExpression({
      moment: "public-visit",
      zone: "content",
      signals: ["action"],
      cues: ["product-evidence", "real-workflow-language", "single-primary-cta"],
      primaryActionCount: 2,
      hasVisibleMeaning: true,
      hasNonColorMeaning: false,
      evidenceSource: "live-data",
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(["PRIMARY_ACTION_BUDGET", "MISSING_NONCOLOR_MEANING"]),
    );
  });

  it("audits a collection without hiding the first failing expression", () => {
    const result = auditProductMomentExpressions([
      {
        moment: "action-complete",
        zone: "feedback",
        signals: ["completion"],
        cues: ["settled-confirmation", "timeline-update", "single-settle-motion"],
        primaryActionCount: 0,
        hasVisibleMeaning: true,
        hasNonColorMeaning: true,
      },
      {
        moment: "context-switch",
        zone: "navigation",
        signals: ["neutral"],
        cues: ["role-name", "identity-cue", "clean-context-transition"],
        primaryActionCount: 0,
        hasVisibleMeaning: true,
        hasNonColorMeaning: true,
        hasRoleIdentity: false,
      },
    ]);
    expect(result.ok).toBe(false);
    expect(result.feeling).toBe("settled-control");
    expect(result.issues).toHaveLength(1);
  });

  it("emits stable QA and CSS attributes", () => {
    expect(emotionMomentAttributes("exception-seen")).toEqual({
      "data-product-moment": "exception-seen",
      "data-intended-feeling": "diagnosable-resolution",
      "data-emotion-contract": "1.3.0",
    });
  });

  it("keeps expression and forbidden cue registries closed", () => {
    expect(new Set(EXPRESSION_CUES).size).toBe(EXPRESSION_CUES.length);
    expect(new Set(FORBIDDEN_EXPRESSION_CUES).size).toBe(FORBIDDEN_EXPRESSION_CUES.length);
    expect(FORBIDDEN_EXPRESSION_CUES).toContain("fake-urgency");
    expect(FORBIDDEN_EXPRESSION_CUES).toContain("invented-proof");
  });
});

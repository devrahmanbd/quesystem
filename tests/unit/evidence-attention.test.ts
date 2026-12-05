import { describe, expect, it } from "vitest";
import {
  AURA_RESTRICTED_SELECTORS,
  ATTENTION_ZONES,
  CALM_FEEDBACK,
  DEGRADED_STATE_POLICY,
  EVIDENCE_ATTENTION_CONTRACT_VERSION,
  SALIENCE_BUDGET,
  SIGNAL_POLICIES,
  auditAttentionUses,
  canUseAura,
  emitAttentionDataAttributes,
  isAuraRestrictedSelector,
  resolveDegradedState,
  validateSignalSemantics,
} from "../../src/lib/evidence-attention";
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.resolve(process.cwd(), "src/styles.css"), "utf8");

describe("evidence-led attention contract", () => {
  it("is versioned and has a closed signal vocabulary", () => {
    expect(EVIDENCE_ATTENTION_CONTRACT_VERSION).toBe("1.2.0");
    expect(Object.keys(SIGNAL_POLICIES)).toEqual([
      "action",
      "energy",
      "attention",
      "live",
      "risk",
      "completion",
      "failure",
      "neutral",
    ]);
    expect(validateSignalSemantics()).toEqual({ ok: true, issues: [] });
  });

  it("keeps saturated signals scarce and semantically placed", () => {
    const result = auditAttentionUses([
      {
        signal: "action",
        priority: "decision",
        zone: "action-stack",
        hasTextLabel: true,
        hasIconOrShape: true,
      },
      {
        signal: "attention",
        priority: "deadline",
        zone: "workline",
        hasTextLabel: true,
        hasIconOrShape: true,
      },
      {
        signal: "risk",
        priority: "deadline",
        zone: "time-rail",
        hasTextLabel: true,
        hasIconOrShape: true,
      },
      {
        signal: "failure",
        priority: "critical",
        zone: "feedback",
        hasTextLabel: true,
        hasIconOrShape: true,
      },
    ]);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.code === "SATURATION_BUDGET")).toBe(true);
    expect(result.issues.some((issue) => issue.code === "DECISION_BUDGET")).toBe(true);
    expect(result.saturatedCount).toBe(4);
  });

  it("rejects color-only or mislabeled operational signals", () => {
    const result = auditAttentionUses([
      {
        signal: "risk",
        priority: "quiet",
        zone: "content",
        hasTextLabel: false,
        hasIconOrShape: false,
      },
    ]);
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual([
      "SIGNAL_ZONE",
      "SIGNAL_PRIORITY",
      "MISSING_LABEL",
      "MISSING_NONCOLOR_CUE",
    ]);
  });

  it("enforces one animated feedback response per action", () => {
    const result = auditAttentionUses([
      {
        signal: "completion",
        priority: "selected",
        zone: "feedback",
        hasTextLabel: true,
        hasIconOrShape: true,
        animated: true,
      },
      {
        signal: "failure",
        priority: "critical",
        zone: "feedback",
        hasTextLabel: true,
        hasIconOrShape: true,
        animated: true,
      },
    ]);
    expect(result.issues.some((issue) => issue.code === "ANIMATED_FEEDBACK")).toBe(true);
    expect(CALM_FEEDBACK.confetti).toBe(false);
    expect(CALM_FEEDBACK.repeatedPulse).toBe(false);
    expect(CALM_FEEDBACK.autoplayLoop).toBe(false);
    expect(CALM_FEEDBACK.maxDurationMs).toBeLessThanOrEqual(SALIENCE_BUDGET.feedbackDurationMs.max);
  });

  it("keeps grouping zones explicit and bounded", () => {
    expect(Object.keys(ATTENTION_ZONES)).toEqual([
      "workline",
      "navigation",
      "action-stack",
      "time-rail",
      "feedback",
      "content",
    ]);
    expect(ATTENTION_ZONES.workline.maxSaturatedSignals).toBe(2);
    expect(ATTENTION_ZONES.navigation.maxSaturatedSignals).toBe(1);
  });

  it("never permits aura on routine operational surfaces", () => {
    for (const selector of AURA_RESTRICTED_SELECTORS) {
      expect(isAuraRestrictedSelector(selector)).toBe(true);
      expect(canUseAura(selector)).toBe(false);
    }
    expect(canUseAura(".workspace-shell", true)).toBe(false);
    expect(canUseAura(".workspace-shell", false)).toBe(true);
  });

  it("resolves stale data without inventing a new state", () => {
    expect(resolveDegradedState("partial", 120_001, 0)).toBe("stale");
    expect(resolveDegradedState("loading", 120_001, 0)).toBe("loading");
    expect(DEGRADED_STATE_POLICY.partial.inventData).toBe(false);
    expect(DEGRADED_STATE_POLICY.unavailable.retryAllowed).toBe(true);
    expect(Object.values(DEGRADED_STATE_POLICY).every((policy) => policy.preserveLayout)).toBe(
      true,
    );
  });

  it("emits stable, inspectable data attributes for component markup", () => {
    expect(
      emitAttentionDataAttributes({ signal: "risk", priority: "deadline", zone: "time-rail" }),
    ).toEqual({
      "data-prism-signal": "risk",
      "data-prism-priority": "deadline",
      "data-prism-zone": "time-rail",
    });
  });

  it("implements the contract in the workspace stylesheet", () => {
    expect(css).toContain("Evidence-led attention contract 1.2.0");
    expect(css).toContain('.que-workspace [data-prism-signal="risk"]');
    expect(css).toContain('[data-prism-degraded="stale"]');
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain('workspace-destructive-dialog[data-prism-aura="true"]');
  });
});

/**
 * Plan feature labels — the billing page must never render raw feature
 * keys ("ai: —", "page_builder: —"). Covers every key present in the
 * plans table today plus keys reported from the live billing render, and
 * pins the humanizing fallback for any future key.
 */
import { describe, expect, it } from "vitest";
import { humanizeFeatureKey, PLAN_FEATURE_LABELS, planFeatureLabel } from "@/lib/plan-features";

describe("plan feature labels", () => {
  it("labels every feature key stored in the plans table", () => {
    // Live plans rows (staging + production, 2026-11-20): ai,
    // page_builder, custom_domain, sso, white_label.
    for (const key of ["ai", "page_builder", "custom_domain", "sso", "white_label"]) {
      const label = planFeatureLabel(key);
      expect(label).not.toBe(key);
      expect(label).not.toContain("_");
    }
  });

  it("labels keys reported from the billing render", () => {
    expect(planFeatureLabel("analytics")).toBe("Analytics");
    expect(planFeatureLabel("team_capacity")).toBe("Team capacity");
    expect(planFeatureLabel("branding")).toBe("Custom branding");
  });

  it("uses the product's own wording where it exists", () => {
    expect(planFeatureLabel("white_label")).toBe("White label");
    expect(planFeatureLabel("page_builder")).toBe("Page builder");
    expect(planFeatureLabel("sso")).toBe("SSO");
  });

  it("humanizes unknown keys instead of rendering raw snake_case", () => {
    expect(planFeatureLabel("future_feature_key")).toBe("Future feature key");
    expect(planFeatureLabel("some-new-thing")).toBe("Some new thing");
    expect(planFeatureLabel("")).toBe("Feature");
  });

  it("the label map never contains a raw snake_case label", () => {
    for (const label of Object.values(PLAN_FEATURE_LABELS)) {
      expect(label).not.toContain("_");
    }
  });

  it("humanizeFeatureKey keeps the first word capitalized only", () => {
    expect(humanizeFeatureKey("team_capacity")).toBe("Team capacity");
  });
});

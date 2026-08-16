import { describe, expect, it } from "vitest";
import {
  CONTENT_LIFECYCLE,
  CONSENT_SAFE_EVENTS,
  LEAD_STATES,
  PHASE_11_PUBLIC_ROUTES,
  PERFORMANCE_BUDGETS,
  isConsentSafeEvent,
  isValidLeadState,
  validatePageMetadata,
  validateSchemaCandidates,
} from "@/lib/phase-11-foundations";

describe("phase 11 technical foundations", () => {
  it("covers all eleven indexable public routes and lifecycle states", () => {
    expect(PHASE_11_PUBLIC_ROUTES).toHaveLength(11);
    expect(CONTENT_LIFECYCLE).toContain("review-required");
    expect(CONSENT_SAFE_EVENTS).toContain("form_success");
    expect(LEAD_STATES).toContain("provider_failure");
  });

  it("validates truthful metadata and rejects unsafe schema", () => {
    const valid = validatePageMetadata({
      route: "/features",
      title: "QUE Features | Booking Operations",
      description: "Explore QUE capabilities for clearer booking operations.",
      canonical: "https://que.example/features",
      indexable: true,
      schema: ["WebPage", "FAQPage"],
      owner: "Product Marketing",
      contentId: "features-v1",
      status: "review-required",
      lastReviewedAt: "2026-08-17",
      nextReviewAt: "2026-09-17",
    });
    expect(valid.ok).toBe(true);
    expect(validateSchemaCandidates(["Review", "AggregateRating"]).ok).toBe(false);
  });

  it("keeps optional analytics free of sensitive form properties", () => {
    expect(isConsentSafeEvent("cta_activation", { page: "/pricing" })).toBe(true);
    expect(isConsentSafeEvent("form_success", { email: "person@example.com" })).toBe(false);
    expect(isConsentSafeEvent("unknown_event")).toBe(false);
    expect(isValidLeadState("rate_limited")).toBe(true);
    expect(isValidLeadState("sent")).toBe(false);
    expect(PERFORMANCE_BUDGETS.optionalAnalyticsMustBeDeferred).toBe(true);
  });
});

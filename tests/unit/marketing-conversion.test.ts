import { describe, expect, it } from "vitest";
import {
  LEAD_FORM_FIELDS,
  MARKETING_CTA_CONTRACTS,
  MARKETING_CONVERSION_CONTRACT_VERSION,
  PRIMARY_MARKETING_CTA,
  validateLeadFormContract,
  validateMarketingCtaLabels,
  validateMarketingEventPayload,
} from "../../src/lib/marketing-conversion";

describe("QUE marketing conversion contract", () => {
  it("pins the contract and one primary CTA", () => {
    expect(MARKETING_CONVERSION_CONTRACT_VERSION).toBe("1.0.0");
    expect(MARKETING_CTA_CONTRACTS.filter((cta) => cta.kind === "primary")).toHaveLength(1);
    expect(MARKETING_CTA_CONTRACTS.find((cta) => cta.kind === "primary")?.label).toBe(
      PRIMARY_MARKETING_CTA,
    );
  });

  it("rejects CTA drift and duplicate primary actions", () => {
    expect(validateMarketingCtaLabels([PRIMARY_MARKETING_CTA, "Explore Features"])).toEqual([]);
    expect(validateMarketingCtaLabels([PRIMARY_MARKETING_CTA, PRIMARY_MARKETING_CTA])).toContain(
      "a page may expose only one primary CTA label",
    );
    expect(validateMarketingCtaLabels(["Get started"])).toContain(
      "unsupported marketing CTA label: Get started",
    );
  });

  it("keeps optional updates consent separate and non-required", () => {
    expect(LEAD_FORM_FIELDS.find((field) => field.id === "optionalUpdates")?.required).toBe(false);
    expect(validateLeadFormContract()).toEqual([]);
  });

  it("rejects personal or raw request data from conversion telemetry", () => {
    expect(validateMarketingEventPayload({ pageId: "home", ctaId: "primary-start" })).toEqual([]);
    expect(
      validateMarketingEventPayload({ pageId: "contact", route: "sales", requestId: "req-123" }),
    ).toEqual([]);
    expect(
      validateMarketingEventPayload({
        pageId: "contact",
        route: "sales",
        requestId: "req-123",
        // Deliberately exercise the runtime boundary even though TypeScript
        // does not expose prohibited fields in MarketingEventPayload.
        email: "person@example.test",
      } as unknown as Parameters<typeof validateMarketingEventPayload>[0]),
    ).toContain("event payload contains a prohibited personal or raw request field");
  });
});

/**
 * Phase 9 Unit Tests: Telemetry Harvesting & Reinforcement Learning Pipeline
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fnv1aHash,
  resolveDeviceClass,
  extractUtmParams,
  collectVisitorTelemetry,
} from "../../src/lib/ai/visitor-telemetry";
import { computeFeedbackReward } from "../../src/lib/ai/conversation.functions";

describe("Visitor Telemetry Collector", () => {
  it("computes deterministic FNV-1a hash", () => {
    const hash1 = fnv1aHash("Mozilla/5.0 (Macintosh) en-US");
    const hash2 = fnv1aHash("Mozilla/5.0 (Macintosh) en-US");
    const hash3 = fnv1aHash("Mozilla/5.0 (iPhone) fr-FR");

    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hash3);
    expect(hash1).toHaveLength(8);
  });

  it("resolves device class from screen dimensions and user agent", () => {
    expect(resolveDeviceClass(375, "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0)")).toBe("mobile");
    expect(resolveDeviceClass(820, "Mozilla/5.0 (iPad; CPU OS 15_0)")).toBe("tablet");
    expect(resolveDeviceClass(1440, "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe(
      "desktop",
    );
  });

  it("extracts UTM parameters accurately", () => {
    const query = "?utm_source=google&utm_medium=cpc&utm_campaign=spring_sale";
    const utm = extractUtmParams(query);
    expect(utm.utmSource).toBe("google");
    expect(utm.utmMedium).toBe("cpc");
    expect(utm.utmCampaign).toBe("spring_sale");
  });

  it("safely evaluates in server/SSR environment without window", () => {
    const telemetry = collectVisitorTelemetry();
    expect(telemetry.fingerprintHash).toBeDefined();
    expect(telemetry.deviceClass).toBe("desktop");
  });
});

describe("Reinforcement Learning Reward Computation", () => {
  it("calculates reward score accurately on thumbs up/down and 1-5 rating", () => {
    // Thumbs up test (+1.0)
    expect(computeFeedbackReward(true, undefined)).toBe(1.0);

    // Thumbs down test (-1.0)
    expect(computeFeedbackReward(false, undefined)).toBe(-1.0);

    // 5-star rating test (normalized to +1.0)
    expect(computeFeedbackReward(undefined, 5)).toBe(1.0);

    // 3-star rating test (neutral 0.0)
    expect(computeFeedbackReward(undefined, 3)).toBe(0.0);

    // 1-star rating test (normalized to -1.0)
    expect(computeFeedbackReward(undefined, 1)).toBe(-1.0);

    // 4-star rating test (+0.5)
    expect(computeFeedbackReward(undefined, 4)).toBe(0.5);
  });
});

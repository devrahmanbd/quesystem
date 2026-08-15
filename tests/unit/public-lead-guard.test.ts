import { describe, expect, it } from "vitest";
import {
  PUBLIC_LEAD_ATTEMPT_WINDOW_MS,
  activePublicLeadAttempts,
  canSubmitPublicLead,
  nextPublicLeadAttempts,
  safePublicLeadRetryAfter,
} from "../../src/lib/public-lead-guard";

describe("public lead guard", () => {
  const now = 1_000_000;

  it("keeps only finite attempt timestamps within the configured window", () => {
    const attempts = activePublicLeadAttempts(
      [now - PUBLIC_LEAD_ATTEMPT_WINDOW_MS - 1, now - 100, "bad", Number.NaN, now + 20],
      now,
    );
    expect(attempts).toEqual([now - 100]);
  });

  it("fails open from malformed persisted state but preserves the local throttle boundary", () => {
    expect(activePublicLeadAttempts("not-json", now)).toEqual([]);
    expect(canSubmitPublicLead([now - 300, now - 200], now)).toBe(true);
    expect(canSubmitPublicLead([now - 300, now - 200, now - 100], now)).toBe(false);
  });

  it("records a bounded, current window after a new attempt", () => {
    const attempts = nextPublicLeadAttempts([now - 300, now - 200, now - 100], now);
    expect(attempts).toEqual([now - 200, now - 100, now]);
  });

  it("clamps untrusted Retry-After values to a safe user-visible range", () => {
    expect(safePublicLeadRetryAfter(null)).toBe(60);
    expect(safePublicLeadRetryAfter("invalid")).toBe(60);
    expect(safePublicLeadRetryAfter("0")).toBe(60);
    expect(safePublicLeadRetryAfter("10.9")).toBe(10);
    expect(safePublicLeadRetryAfter("999999")).toBe(3600);
  });
});

import { describe, expect, it } from "vitest";
import { formatServiceMoney, serviceDepositLabel } from "@/lib/service-deposit";

describe("serviceDepositLabel", () => {
  it("reads None when no deposit is persisted (the deferred default)", () => {
    expect(serviceDepositLabel({ deposit_amount_cents: 0, deposit_percent: 0 }, "USD")).toBe(
      "None",
    );
    expect(serviceDepositLabel({}, "USD")).toBe("None");
    expect(serviceDepositLabel({ deposit_amount_cents: null, deposit_percent: null })).toBe("None");
  });

  it("restates a persisted fixed deposit amount", () => {
    expect(serviceDepositLabel({ deposit_amount_cents: 2500, deposit_percent: 0 }, "USD")).toBe(
      "$25.00 required",
    );
  });

  it("restates a persisted percentage deposit", () => {
    expect(serviceDepositLabel({ deposit_amount_cents: 0, deposit_percent: 50 }, "USD")).toBe(
      "50% upfront",
    );
  });

  it("never invents a currency when none is configured", () => {
    expect(formatServiceMoney(9500)).toBe("9,500 cents");
    expect(serviceDepositLabel({ deposit_amount_cents: 2500 })).toBe("2,500 cents required");
  });
});

import { describe, it, expect } from "vitest";
import { computeChargeable } from "../../../src/lib/payments.server";

describe("computeChargeable", () => {
  it("paymentMode === none", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "none",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 0 });
  });

  it("paymentMode === full", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 2000 });
  });

  it("paymentMode === deposit with depositAmountCents", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "deposit",
      depositAmountCents: 500,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 500 });
  });

  it("paymentMode === deposit with depositPercent", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "deposit",
      depositAmountCents: 0,
      depositPercent: 20,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 400 }); // 20% of 2000
  });

  it("partySize <= 0 defaults to 1", () => {
    const result1 = computeChargeable({
      basePriceCents: 1000,
      partySize: 0,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result1).toEqual({ total: 1000, due: 1000 });

    const result2 = computeChargeable({
      basePriceCents: 1000,
      partySize: -5,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result2).toEqual({ total: 1000, due: 1000 });
  });

  it("discountCents is applied correctly", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 500,
    });
    expect(result).toEqual({ total: 1500, due: 1500 });
  });

  it("discountCents exceeds calculated base price", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 2500, // exceeds 2000
    });
    expect(result).toEqual({ total: 0, due: 0 }); // total is at least 0
  });

  it("depositAmountCents exceeds subtotal", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "deposit",
      depositAmountCents: 3000, // exceeds 2000
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 2000 }); // due capped at total
  });

  it("depositPercent exceeds 100", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "deposit",
      depositAmountCents: 0,
      depositPercent: 150, // 150% of 2000 is 3000
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 2000 }); // due capped at total
  });

  it("depositAmountCents and depositPercent both present, depositAmountCents takes precedence", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "deposit",
      depositAmountCents: 600,
      depositPercent: 50, // 50% of 2000 is 1000, but amount is 600
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 600 });
  });
});

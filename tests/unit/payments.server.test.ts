import { describe, expect, it, afterEach, beforeEach, vi } from "vitest";
import { getStripe, computeChargeable } from "../../src/lib/payments.server";
import Stripe from "stripe";

describe("getStripe", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns null if no secret key is provided and STRIPE_SECRET_KEY is not set", () => {
    delete process.env.STRIPE_SECRET_KEY;
    expect(getStripe()).toBeNull();
  });

  it("returns a Stripe instance if secretKey is provided", () => {
    const stripe = getStripe("sk_test_123456");
    expect(stripe).toBeInstanceOf(Stripe);
  });

  it("returns a Stripe instance using STRIPE_SECRET_KEY from env", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_env_123";
    const stripe = getStripe();
    expect(stripe).toBeInstanceOf(Stripe);
  });
});

describe("computeChargeable", () => {
  it("calculates correctly with paymentMode 'none'", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "none",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 500,
    });
    expect(result).toEqual({ total: 1500, due: 0 });
  });

  it("calculates correctly with paymentMode 'full'", () => {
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

  it("calculates correctly with paymentMode 'deposit' and depositPercent", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 2,
      paymentMode: "deposit",
      depositAmountCents: 0,
      depositPercent: 50,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 2000, due: 1000 });
  });

  it("calculates correctly with paymentMode 'deposit' and depositAmountCents", () => {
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

  it("limits due amount to total when deposit is larger than total", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 1,
      paymentMode: "deposit",
      depositAmountCents: 2000,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 1000, due: 1000 });
  });

  it("handles minimum party size of 1", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 0,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 0,
    });
    expect(result).toEqual({ total: 1000, due: 1000 });
  });

  it("never returns a negative total", () => {
    const result = computeChargeable({
      basePriceCents: 1000,
      partySize: 1,
      paymentMode: "full",
      depositAmountCents: 0,
      depositPercent: 0,
      discountCents: 2000,
    });
    expect(result).toEqual({ total: 0, due: 0 });
  });
});

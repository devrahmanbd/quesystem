/**
 * M-3 — wallet ledger balance semantics (backend half).
 *
 * Pure-module tests for wallet-balance.server.ts: earning rows count
 * NET (not gross), domain charges/credits count, refunds and payouts
 * count negative, and kinds with no writer (`adjustment`, unknown
 * kinds) are gated — excluded from the balance and reported, never
 * silently absorbed.
 */
import { describe, expect, it } from "vitest";
import {
  computeWalletBalance,
  isCountedWalletKind,
  walletRowNetCents,
  type WalletLedgerRowLike,
} from "../../src/lib/wallet-balance.server";

const earning = (over: Partial<WalletLedgerRowLike> = {}): WalletLedgerRowLike => ({
  kind: "earning",
  amount_cents: 10000,
  gross_cents: 10000,
  platform_fee_cents: 500,
  net_to_tenant_cents: 9500,
  currency: "usd",
  ...over,
});

describe("walletRowNetCents", () => {
  it("counts an earning row at net, not gross", () => {
    expect(walletRowNetCents(earning())).toBe(9500);
  });

  it("derives net from gross minus fee when net_to_tenant_cents is null", () => {
    expect(walletRowNetCents(earning({ net_to_tenant_cents: null }))).toBe(9500);
    expect(walletRowNetCents(earning({ net_to_tenant_cents: null, platform_fee_cents: 0 }))).toBe(
      10000,
    );
  });

  it("counts refunds, domain rows, and payouts at their signed amount", () => {
    expect(walletRowNetCents({ kind: "refund", amount_cents: -1000 })).toBe(-1000);
    expect(walletRowNetCents({ kind: "domain_addon", amount_cents: 2000 })).toBe(2000);
    expect(walletRowNetCents({ kind: "domain_addon_credit", amount_cents: -500 })).toBe(-500);
    expect(walletRowNetCents({ kind: "payout", amount_cents: -3000 })).toBe(-3000);
  });

  it("contributes 0 for gated and unknown kinds", () => {
    expect(walletRowNetCents({ kind: "adjustment", amount_cents: 9999 })).toBe(0);
    expect(walletRowNetCents({ kind: "something_new", amount_cents: 9999 })).toBe(0);
  });
});

describe("isCountedWalletKind", () => {
  it("counts exactly the kinds with writers and defined semantics", () => {
    for (const kind of ["earning", "refund", "domain_addon", "domain_addon_credit", "payout"]) {
      expect(isCountedWalletKind(kind)).toBe(true);
    }
    expect(isCountedWalletKind("adjustment")).toBe(false);
    expect(isCountedWalletKind("mystery")).toBe(false);
  });
});

describe("computeWalletBalance", () => {
  it("sums net earnings plus domain rows minus refunds and payouts", () => {
    const balance = computeWalletBalance([
      earning(),
      { kind: "domain_addon", amount_cents: 2000, currency: "usd" },
      { kind: "domain_addon_credit", amount_cents: -500, currency: "usd" },
      { kind: "refund", amount_cents: -1000, currency: "usd" },
      { kind: "payout", amount_cents: -3000, currency: "usd" },
    ]);
    // 9500 + 2000 - 500 - 1000 - 3000 = 7000
    expect(balance.balanceCents).toBe(7000);
    expect(balance.byKind).toEqual({
      earning: 9500,
      domain_addon: 2000,
      domain_addon_credit: -500,
      refund: -1000,
      payout: -3000,
    });
    expect(balance.gatedKinds).toEqual([]);
    expect(balance.gatedRowCount).toBe(0);
  });

  it("excludes gated kinds and reports them instead of counting them", () => {
    const balance = computeWalletBalance([
      earning(),
      { kind: "adjustment", amount_cents: 9999, currency: "usd" },
      { kind: "adjustment", amount_cents: 1, currency: "usd" },
    ]);
    expect(balance.balanceCents).toBe(9500);
    expect(balance.gatedKinds).toEqual(["adjustment"]);
    expect(balance.gatedRowCount).toBe(2);
    expect(balance.byKind).toEqual({ earning: 9500 });
  });

  it("proves the old gross-sum bug: gross 10000 must not become the balance", () => {
    const balance = computeWalletBalance([earning()]);
    expect(balance.balanceCents).toBe(9500);
    expect(balance.balanceCents).not.toBe(10000);
  });

  it("returns null balance across currencies but exact per-currency totals", () => {
    const balance = computeWalletBalance([
      earning(),
      { kind: "domain_addon", amount_cents: 2000, currency: "cad" },
    ]);
    expect(balance.balanceCents).toBeNull();
    expect(balance.byCurrency).toEqual({ usd: 9500, cad: 2000 });
    expect(balance.currencies).toEqual(["cad", "usd"]);
  });

  it("is zero (not null) for an empty ledger", () => {
    const balance = computeWalletBalance([]);
    expect(balance.balanceCents).toBe(0);
    expect(balance.byKind).toEqual({});
    expect(balance.currencies).toEqual([]);
  });
});

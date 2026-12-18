/**
 * Payments audit fixes — source-contract tests (H-1, H-2, H-3, H-6,
 * L-2, L-3, M-1, M-3, M-5).
 *
 * Server functions cannot be invoked in-process here (they need a live
 * request + Supabase session), so — following the confirm-release
 * round's pattern — these tests pin the wiring in source: the auth
 * middleware, the owner/member checks, the encryption boundary, the
 * redemption RPC call, and the migration + docs corrections. The SQL
 * itself is proven against a disposable database
 * (tests/security/payments-owner-guards.local.sql), not here.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

const paymentsFn = read("src/lib/payments.functions.ts");
const accountsFn = read("src/lib/payments-accounts.functions.ts");
const migration = read(
  "supabase/migrations/20261125061000_payments_owner_only_and_coupon_redemption.sql",
);
// WS21 merge dedupe: the wallet-ledger owner-only read policy is owned
// by the reporting migration that landed on main earlier in the chain.
const ledgerMigration = read(
  "supabase/migrations/20261125053000_wallet_ledger_owner_only_read.sql",
);
const docs = read("src/lib/que-docs-content.ts");

/** Source slice from `export const <name>` up to the next export. */
function fnBlock(src: string, name: string): string {
  const start = src.indexOf(`export const ${name}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = src.indexOf("export const", start + 1);
  return next === -1 ? src.slice(start) : src.slice(start, next);
}

describe("H-1: createBookingCheckout is authenticated and authorized", () => {
  const block = fnBlock(paymentsFn, "createBookingCheckout");

  it("has the auth middleware (it used to have none)", () => {
    expect(block).toContain(".middleware([requireSupabaseAuth, requireActiveSession])");
  });

  it("checks the caller may act on the booking's company before anything else", () => {
    expect(block).toContain(
      "await requireCompanyAccess(context.supabase, context.userId, booking.company_id)",
    );
    // The authorization runs before the paid check, so a non-member
    // learns nothing about the booking's payment state.
    expect(block.indexOf("requireCompanyAccess(context.supabase")).toBeLessThan(
      block.indexOf('throw new Error("Already paid")'),
    );
  });

  it("decrypts stored credentials at the point of use before the provider call", () => {
    expect(block).toContain("decryptPaymentCredentials(account!.credentials)");
    expect(block).toContain("provider.createCheckout(accountForProvider, platformCommission, {");
    expect(block).not.toContain("provider.createCheckout(account, commission, {");
  });
});

describe("H-6: financial server functions are owner-only", () => {
  it.each(["listCoupons", "upsertCoupon", "listWalletLedger"])(
    "%s requires the company owner",
    (name) => {
      expect(fnBlock(paymentsFn, name)).toContain(
        "await requireCompanyOwner(context.supabase, context.userId, data.companyId)",
      );
    },
  );

  it("deleteCoupon resolves the owning company from the row, then requires the owner", () => {
    const block = fnBlock(paymentsFn, "deleteCoupon");
    expect(block).toContain('.select("company_id")');
    expect(block).toContain(
      "await requireCompanyOwner(context.supabase, context.userId, row.company_id)",
    );
  });

  it.each(["listPaymentAccounts", "upsertPaymentAccount", "startOnboarding"])(
    "%s requires the company owner",
    (name) => {
      expect(fnBlock(accountsFn, name)).toContain(
        "await requireCompanyOwner(context.supabase, context.userId, data.companyId)",
      );
    },
  );

  it("deletePaymentAccount resolves the owning company from the row, then requires the owner", () => {
    const block = fnBlock(accountsFn, "deletePaymentAccount");
    expect(block).toContain('.select("company_id")');
    expect(block).toContain(
      "await requireCompanyOwner(context.supabase, context.userId, row.company_id)",
    );
  });

  it("listPayouts without a companyId is super-admin-only (was: any member, all companies)", () => {
    const block = fnBlock(accountsFn, "listPayouts");
    // Wave 2: common super-admin boundary (role + allowlist + AAL2)
    // replaces the hand-rolled has_role check on the admin branch.
    expect(block).toContain("assertAal2(context");
    expect(block).toContain("await assertSuperAdmin(context)");
  });
});

describe("H-3: credentials are encrypted and never returned in plaintext", () => {
  it("upsertPaymentAccount merges and encrypts instead of storing the payload raw", () => {
    const block = fnBlock(accountsFn, "upsertPaymentAccount");
    expect(block).toContain("mergeCredentialUpdate(existing?.credentials, data.credentials)");
    expect(block).not.toContain("credentials: data.credentials");
    expect(block).not.toContain("credentials: data.credentials ?? {}");
  });

  it("listPaymentAccounts returns presence markers, not values", () => {
    const block = fnBlock(accountsFn, "listPaymentAccounts");
    expect(block).toContain("credentials: redactPaymentCredentials(row.credentials)");
  });

  it("upsertPaymentAccount returns the redacted row", () => {
    const block = fnBlock(accountsFn, "upsertPaymentAccount");
    expect(block).toContain(
      "return { ...row, credentials: redactPaymentCredentials(row.credentials) };",
    );
  });
});

describe("M-1: coupon redemption primitive", () => {
  it("redeemCoupon exists, is authenticated, and calls the atomic RPC", () => {
    const block = fnBlock(paymentsFn, "redeemCoupon");
    expect(block).toContain(".middleware([requireSupabaseAuth, requireActiveSession])");
    expect(block).toContain('.rpc(\n      "redeem_coupon" as never,');
    expect(block).toContain("p_company_id: data.companyId");
    expect(block).toContain("p_booking_id: data.bookingId");
    expect(block).toContain("alreadyRedeemed");
  });

  it("the migration defines the redemptions table and the RPC", () => {
    expect(migration).toContain("create table if not exists public.coupon_redemptions");
    expect(migration).toContain("unique (booking_id)");
    expect(migration).toContain("create or replace function public.redeem_coupon(");
    expect(migration).toContain("security definer");
    expect(migration).toContain("for update");
    expect(migration).toContain("on conflict (booking_id) do nothing");
    // Qualified: `used_count` is also a RETURNS TABLE output name, so
    // the SET right-hand side must read `coupons.used_count`.
    expect(migration).toContain("set used_count = coupons.used_count + 1");
    expect(migration).toContain("payments_enabled");
  });

  it("N1: the booking lookup is scoped to the company (no cross-company redemption)", () => {
    expect(migration).toContain("bookings.company_id = p_company_id");
    expect(migration).toContain("booking not found for this business");
    // The old unscoped lookup must be gone.
    expect(migration).not.toContain("from public.bookings where id = p_booking_id");
  });

  it("N2: a replay returns the originally redeemed coupon's terms, not the new code's", () => {
    expect(migration).toContain("join public.coupons orig on orig.id = red.coupon_id");
    expect(migration).toContain("where red.booking_id = p_booking_id");
    expect(migration).toContain("select v_original.id, v_original.code, v_original.discount_type,");
  });
});

describe("M-3: payout ledger row + corrected balance in the wallet fn", () => {
  it("recordPayout writes a negative payout-kind ledger row linked to the payout", () => {
    const block = fnBlock(accountsFn, "recordPayout");
    expect(block).toContain('kind: "payout"');
    expect(block).toContain("amount_cents: -net");
    expect(block).toContain("payout_id: row.id");
    expect(block).toContain("external_ref: `payout:${row.id}`");
    // The ledger has no authenticated INSERT policy; the write goes
    // through the admin client inside this super-admin-gated fn.
    expect(block).toContain("supabaseAdmin");
  });

  it("listWalletLedger returns the corrected balance alongside legacy totals", () => {
    const block = fnBlock(paymentsFn, "listWalletLedger");
    expect(block).toContain("balance: computeWalletBalance(rows ?? [])");
    expect(block).toContain("totals");
  });
});

describe("M-5: percent coupons are capped at 100", () => {
  it("upsertCoupon rejects a percent discount above 100", () => {
    const block = fnBlock(paymentsFn, "upsertCoupon");
    expect(block).toContain(".superRefine((v, ctx) => {");
    expect(block).toContain("Percent discount must be between 1 and 100.");
  });
});

describe("H-2 + H-6: migration drops member-level policies", () => {
  it("drops the subscriptions member-update policy and nothing else on that table", () => {
    expect(migration).toContain('drop policy if exists "subscriptions member update"');
    expect(migration).not.toContain("subscriptions member read");
  });

  it("replaces member policies with owner-only policies", () => {
    // This migration: payment accounts + coupons.
    for (const name of ['"members manage payment accounts"', '"members manage coupons"']) {
      expect(migration).toContain(`drop policy if exists ${name}`);
    }
    for (const name of ['"owners manage payment accounts"', '"owners manage coupons"']) {
      expect(migration).toContain(`create policy ${name}`);
    }
    // Wallet ledger: deduped at the WS21 merge — the policy lives in
    // the reporting migration (20261125053000), not in this file.
    expect(ledgerMigration).toContain('DROP POLICY IF EXISTS "members read ledger"');
    expect(ledgerMigration).toContain('CREATE POLICY "owners read ledger"');
    expect(migration).not.toContain('create policy "owners read ledger"');
    // Owner = companies.owner_id (or super admin), in every new policy.
    expect(migration.match(/c\.owner_id = auth\.uid\(\)/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("records the reporting-migration dedupe (20261125053000)", () => {
    expect(migration).toContain("20261125053000");
    expect(migration).toContain("dedupe");
  });

  it("lives at the renumbered timestamp, not the collided ones", () => {
    expect(
      existsSync(
        resolve(
          root,
          "supabase/migrations/20261125061000_payments_owner_only_and_coupon_redemption.sql",
        ),
      ),
    ).toBe(true);
    // 20261125060000 is the applied actor-deletion migration — the
    // payments file must never carry that timestamp again.
    expect(
      existsSync(
        resolve(
          root,
          "supabase/migrations/20261125060000_payments_owner_only_and_coupon_redemption.sql",
        ),
      ),
    ).toBe(false);
    expect(
      existsSync(
        resolve(
          root,
          "supabase/migrations/20261125050000_payments_owner_only_and_coupon_redemption.sql",
        ),
      ),
    ).toBe(false);
  });
});

describe("L-2 + L-3: docs claims match the code", () => {
  it("no longer claims a per-tenant webhook secret", () => {
    expect(docs).not.toContain("tenant's webhook secret");
    expect(docs).toContain("platform webhook secret");
    expect(docs).toContain("STRIPE_WEBHOOK_SECRET");
  });

  it("no longer claims all secrets at rest are encrypted", () => {
    expect(docs).not.toContain("All secrets at rest are encrypted");
    expect(docs).toContain(
      "Payment provider credentials stored by QUE are encrypted at rest using AES-256-GCM",
    );
  });

  it("N3: the key-derivation sentence is qualified for the unset-key fallback", () => {
    // The key comes from INTEGRATION_SECRET_KEY only when it is set;
    // otherwise the helper falls back to a deterministic derivation
    // that is obfuscation, not protection. The docs must not present
    // the env-var derivation as unconditional.
    expect(docs).toContain("when it is set");
    expect(docs).toContain("falls back to a deterministic derivation");
    expect(docs).toContain("which is obfuscation, not protection");
    expect(docs).toContain("set `INTEGRATION_SECRET_KEY` in staging and production");
    expect(docs).not.toContain(
      "environment variable (never committed to source). Credentials are decrypted",
    );
  });
});

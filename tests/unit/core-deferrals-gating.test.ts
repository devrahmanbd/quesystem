/**
 * QUE Core — formal deferrals gating pins (2026-11-25).
 *
 * The createServerFn handlers below are not unit-runnable (they need the
 * TanStack request context), so — following the established pattern in
 * customers-privacy-phase01.test.ts and backend-workflows.test.ts — the
 * gating is pinned by source probes plus live imports of the pure parts
 * (registry, deferral messages). The handlers themselves are verified
 * live on staging; these pins fail loudly if the gate is removed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  getIntegration,
  getProductionIntegrations,
} from "@/lib/integration-registry.server";
import {
  PAYMENTS_DEFERRED_MESSAGE,
  STRIPE_BYO_REJECTED_MESSAGE,
} from "@/lib/payments.server";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

function slice(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  return source.slice(from, to);
}

describe("Stripe readiness matches the park (deferred, not production)", () => {
  it("stripe is readiness future, never production", () => {
    const stripe = getIntegration("stripe");
    expect(stripe).not.toBeNull();
    expect(stripe!.category).toBe("payments");
    expect(stripe!.readiness).toBe("future");
    expect(stripe!.readiness).not.toBe("production");
  });

  it("stripe is not listed as a production integration", () => {
    const production = getProductionIntegrations();
    expect(production.map((i) => i.id)).not.toContain("stripe");
    for (const i of production) {
      expect(i.readiness).toBe("production");
    }
  });
});

describe("Deferral messages are explicit", () => {
  it("checkout refusal names the deferral and the park", () => {
    expect(PAYMENTS_DEFERRED_MESSAGE).toMatch(/deferred/i);
    expect(PAYMENTS_DEFERRED_MESSAGE).toMatch(/parked/i);
    expect(PAYMENTS_DEFERRED_MESSAGE).toMatch(/No payment state was changed/);
  });

  it("BYO refusal names Stripe, BYO, and the park", () => {
    expect(STRIPE_BYO_REJECTED_MESSAGE).toMatch(/Stripe/i);
    expect(STRIPE_BYO_REJECTED_MESSAGE).toMatch(/bring-your-own/i);
    expect(STRIPE_BYO_REJECTED_MESSAGE).toMatch(/secret key/i);
    expect(STRIPE_BYO_REJECTED_MESSAGE).toMatch(/parked/i);
  });
});

describe("createBookingCheckout is auth-gated and fail-closed", () => {
  const source = read("src/lib/payments.functions.ts");
  const fn = slice(
    source,
    "export const createBookingCheckout",
    "/* ---------------- Dashboard: coupons CRUD ---------------- */",
  );

  it("requires authentication like its neighbours", () => {
    expect(fn).toContain(".middleware([requireSupabaseAuth, requireActiveSession])");
    expect(fn.indexOf(".middleware([requireSupabaseAuth, requireActiveSession])")).toBeLessThan(
      fn.indexOf(".handler("),
    );
  });

  it("checks the caller may act on the booking's company", () => {
    expect(fn).toContain(
      "requireCompanyAccess(context.supabase, context.userId, booking.company_id)",
    );
  });

  it("throws the deferred error before any provider call", () => {
    expect(fn).toContain("throw new Error(PAYMENTS_DEFERRED_MESSAGE);");
    expect(fn.indexOf("throw new Error(PAYMENTS_DEFERRED_MESSAGE);")).toBeLessThan(
      fn.indexOf("provider.createCheckout"),
    );
    expect(fn.indexOf("requireCompanyAccess")).toBeLessThan(
      fn.indexOf("throw new Error(PAYMENTS_DEFERRED_MESSAGE);"),
    );
  });
});

describe("upsertPaymentAccount rejects BYO Stripe while parked", () => {
  const source = read("src/lib/payments-accounts.functions.ts");
  const fn = slice(
    source,
    "export const upsertPaymentAccount",
    "export const deletePaymentAccount",
  );

  it("rejects Stripe BYO mode and any Stripe secret_key", () => {
    expect(fn).toContain('data.provider === "stripe"');
    expect(fn).toContain('data.mode === "byo"');
    expect(fn).toContain('"secret_key" in');
    expect(fn).toContain("throw new Error(STRIPE_BYO_REJECTED_MESSAGE);");
  });

  it("rejects before the account is written", () => {
    expect(fn.indexOf("throw new Error(STRIPE_BYO_REJECTED_MESSAGE);")).toBeLessThan(
      fn.indexOf(".upsert("),
    );
  });

  it("does not reject other providers or Stripe platform mode without a key", () => {
    // The guard is scoped to provider === "stripe"; a PayPal BYO account
    // is unaffected by the Stripe park, and platform-mode Stripe (which
    // uses the platform env key, not tenant credentials) is not rejected
    // here — it is already inert because no platform key exists.
    expect(fn).toContain('data.provider === "stripe"');
    expect(fn).not.toContain('data.provider === "paypal"');
  });
});

describe("D5 actor-deletion migration (files only, unapplied)", () => {
  const migration = read(
    "supabase/migrations/20261125060000_actor_deletion_set_null.sql",
  );

  it("converts all 11 actor FKs to ON DELETE SET NULL", () => {
    const pairs: Array<[string, string]> = [
      ["booking_lifecycle_events", "actor_id"],
      ["booking_cancellation_work", "requested_by"],
      ["page_lifecycle_events", "actor_id"],
      ["booking_embed_publications", "created_by"],
      ["booking_embed_publications", "revoked_by"],
      ["booking_embed_publication_origins", "created_by"],
      ["booking_embed_publication_origins", "retired_by"],
      ["booking_embed_lifecycle_events", "actor_id"],
      ["system_updates", "requested_by"],
      ["platform_observability", "updated_by"],
      ["platform_settings", "updated_by"],
    ];
    for (const [table, column] of pairs) {
      expect(migration).toContain(`('${table}', '${column}')`);
    }
    expect(migration).toContain("ON DELETE SET NULL");
    expect(migration).toContain("DROP NOT NULL");
  });

  it("relaxes the two paired CHECKs that would otherwise block deletion", () => {
    expect(migration).toContain("booking_embed_publications_check");
    expect(migration).toContain("booking_embed_publication_origins_check");
    expect(migration).toContain("revoked_by IS NULL");
    expect(migration).toContain("retired_at IS NOT NULL");
  });

  it("uses the fresh 20261125060000 timestamp, not the collided 20261125050000", () => {
    // The header names the collided timestamp once, in the warning never to
    // reuse it; the migration itself must not carry it as a filename.
    expect(migration).toContain("20261125060000");
    expect(migration).not.toMatch(/20261125050000_\w+\.sql/);
  });
});

describe("Deferral decision record exists and names every deferred item", () => {
  const record = read("docs/core-deferrals.md");

  it("formally defers deposits, card-on-file, revenue reporting, and the three views", () => {
    for (const item of [
      "deposits",
      "card-on-file",
      "revenue reporting",
      "3-day",
      "Team Timeline",
      "standalone Agenda",
    ]) {
      expect(record.toLowerCase()).toContain(item.toLowerCase());
    }
  });

  it("records the D5 SET NULL decision and the outbox post-Core decision", () => {
    expect(record).toContain("ON DELETE SET NULL");
    expect(record).toContain("post-Core hardening");
  });
});

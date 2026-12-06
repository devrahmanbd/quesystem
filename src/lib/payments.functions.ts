import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyAccess, requireCompanyOwner } from "./company-access";
import { computeWalletBalance } from "./wallet-balance.server";
import { getRequestHost } from "@tanstack/react-start/server";
import { PAYMENTS_DEFERRED_MESSAGE } from "./payments.server";
import type {
  AccountMode,
  PaymentAccount,
  PlatformCommission,
  ProviderId,
} from "./payments/providers";

function publicClient() {
  return createPublicClient();
}

/** Validate a coupon code against a company. Returns null if invalid. */
export const validateCoupon = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ companyId: z.string().uuid(), code: z.string().min(1).max(64) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: c } = await supabaseAdmin
      .from("coupons")
      .select(
        "id, code, discount_type, discount_value, max_uses, used_count, expires_at, is_active",
      )
      .eq("company_id", data.companyId)
      .ilike("code", data.code)
      .eq("is_active", true)
      .maybeSingle();
    if (!c) return null;

    if (c.expires_at && new Date(c.expires_at) < new Date()) return null;
    if (c.max_uses != null && c.used_count >= c.max_uses) return null;
    return {
      code: c.code,
      discountType: c.discount_type as "percent" | "fixed",
      discountValue: c.discount_value as number,
    };
  });

/** Create a hosted checkout session for a booking, routed via tenant's payment provider.
 *
 * CORE DEFERRAL (2026-11-25, docs/core-deferrals.md): fail-closed while
 * Stripe is parked (owner decision 2026-11-17). The fn requires an
 * authenticated caller who may act on the booking's company, then throws
 * PAYMENTS_DEFERRED_MESSAGE before any provider is called, so no checkout
 * can execute and no booking flips to payment_status='pending'. The code
 * below the gate is the resume path: it runs only if the gate is removed
 * when Stripe is un-parked by explicit owner decision. Re-enabling also
 * needs a customer-facing auth design for this fn (today it has no
 * customer caller); do not just delete the throw.
 */
export const createBookingCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        provider: z.enum(["stripe", "paypal", "twocheckout", "authorizenet"]).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getProvider } = await import("./payments/registry");
    const { decryptPaymentCredentials } = await import("./payment-credentials.server");

    const { data: booking } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, company_id, customer_email, total_cents, deposit_cents, payment_status, scheduled_at",
      )
      .eq("id", data.bookingId)
      .maybeSingle();
    if (!booking) throw new Error("Booking not found");
    // H-1: this endpoint used to be callable anonymously for any booking.
    // Only a member of the booking's company (owner/staff, or a platform
    // super admin) may create a checkout link for it. There is no
    // anonymous customer self-pay path: a guest paying from a booking link
    // needs a signed-token design first (2.3 work, not this round).
    await requireCompanyAccess(context.supabase, context.userId, booking.company_id);
    if (booking.payment_status === "paid") throw new Error("Already paid");

    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("id, name, slug, default_currency, payments_enabled, default_payment_provider")
      .eq("id", booking.company_id)
      .maybeSingle();
    if (!company) throw new Error("Company not found");
    if (!company.payments_enabled) throw new Error("This business hasn't enabled payments yet.");

    // Fail closed while payments are deferred: the caller is
    // authenticated (middleware) and company access was enforced once,
    // above, before the payment-state checks — nobody reaches the
    // provider call below while Stripe is parked.
    throw new Error(PAYMENTS_DEFERRED_MESSAGE);

    // The throw above makes the rest unreachable until payments resume,
    // and tsc cannot carry narrowing past an unconditional throw — so
    // the guards below do not narrow. The `!` assertions restate what
    // those guards guarantee at runtime; remove them if the throw goes.
    if (!booking) throw new Error("Booking not found");
    if (!company) throw new Error("Company not found");
    const rawProviderId = data.provider || company!.default_payment_provider || "stripe";
    if (
      rawProviderId !== "stripe" &&
      rawProviderId !== "paypal" &&
      rawProviderId !== "twocheckout" &&
      rawProviderId !== "authorizenet"
    ) {
      throw new Error("Unknown payment provider");
    }
    // Validated by the membership check above.
    const providerId = rawProviderId as ProviderId;
    const { data: account } = await supabaseAdmin
      .from("payment_accounts")
      .select("*")
      .eq("company_id", booking!.company_id)
      .eq("provider", providerId)
      .maybeSingle();
    if (!account) throw new Error(`No ${providerId} account connected.`);

    const { data: commission } = await supabaseAdmin
      .from("platform_payment_settings")
      .select("*")
      .eq("provider", providerId)
      .maybeSingle();
    if (!commission) throw new Error("Payment settings not configured.");
    // platform_payment_settings Row matches PlatformCommission
    // except for the provider union (stored as a plain string).
    const platformCommission: PlatformCommission = {
      provider: providerId,
      commission_bps: commission!.commission_bps,
      commission_flat_cents: commission!.commission_flat_cents,
      min_fee_cents: commission!.min_fee_cents,
      enabled: commission!.enabled,
    };

    const due = booking!.deposit_cents > 0 ? booking!.deposit_cents : booking!.total_cents;
    if (due <= 0) throw new Error("Nothing to charge.");

    const host = getRequestHost();
    const proto = host.includes("localhost") ? "http" : "https";
    const origin = `${proto}://${host}`;

    const provider = getProvider(providerId);
    // H-3: credentials are stored encrypted; decrypt only here, at the
    // point of use, so the provider sees plaintext and nothing else does.
    if (!account) throw new Error(`No ${providerId} account connected.`);
    // The payment_accounts Row is the PaymentAccount shape except
    // for the provider/mode unions (stored as plain strings).
    const accountForProvider: PaymentAccount = {
      ...account!,
      provider: account!.provider as ProviderId,
      mode: account!.mode as AccountMode,
      credentials: decryptPaymentCredentials(account!.credentials),
    };
    const result = await provider.createCheckout(accountForProvider, platformCommission, {
      bookingId: booking!.id,
      companyId: booking!.company_id,
      companySlug: company!.slug,
      companyName: company!.name,
      amountCents: due,
      currency: company!.default_currency || "usd",
      customerEmail: booking!.customer_email ?? undefined,
      description: `${company!.name} — ${new Date(booking!.scheduled_at).toLocaleString()}`,
      successUrl: `${origin}/u/${company!.slug}/book?paid=1&booking=${booking!.id}`,
      cancelUrl: `${origin}/u/${company!.slug}/book?canceled=1&booking=${booking!.id}`,
    });

    await supabaseAdmin
      .from("bookings")
      .update({ stripe_session_id: result.externalRef, payment_status: "pending" })
      .eq("id", booking!.id);

    return { url: result.url, provider: providerId };
  });

/* ---------------- Coupons: redemption primitive (M-1) ---------------- */

/**
 * Redeem a coupon against a booking: validate the code, then atomically
 * increment `used_count` exactly once per booking.
 *
 * This is the redemption primitive only — it has NO checkout caller
 * today (no booking flow passes a coupon in, and payments are parked),
 * and none is created here. Its use is gated behind payments being
 * enabled: `public.redeem_coupon` raises unless the company's
 * `payments_enabled` is true. Do not present coupon redemption as
 * working in any UI until a checkout flow actually calls this.
 *
 * Idempotency: one redemption row per booking (`coupon_redemptions`,
 * UNIQUE on booking_id). Replaying the same booking returns the
 * ORIGINALLY redeemed coupon's terms with `alreadyRedeemed: true`
 * and does NOT increment again — even if a different code is passed
 * in the replay call. The booking must exist and belong to the
 * company, or the RPC raises instead of consuming a use.
 * Concurrency: the coupon row is locked inside the RPC, so two
 * redemptions racing the last use cannot both increment past
 * `max_uses`. Returns null when the code is invalid, inactive,
 * expired, or exhausted. Any company member (owner/staff) may redeem
 * while serving a booking; coupon *management* stays owner-only.
 */
export const redeemCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        code: z.string().min(1).max(64),
        bookingId: z.string().uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // redeem_coupon is absent from the generated Functions union
    // (stale generated types); the result is Json.
    const { data: rows, error } = await context.supabase.rpc(
      "redeem_coupon" as never,
      {
        p_company_id: data.companyId,
        p_code: data.code,
        p_booking_id: data.bookingId,
      } as never,
    );
    if (error) throw error;
    const row = (
      (rows ?? []) as unknown as Array<{
        coupon_id: string;
        code: string;
        discount_type: "percent" | "fixed";
        discount_value: number;
        used_count: number;
        already_redeemed: boolean;
      }>
    )[0];
    if (!row) return null;
    return {
      couponId: row.coupon_id,
      code: row.code,
      discountType: row.discount_type,
      discountValue: row.discount_value,
      usedCount: row.used_count,
      alreadyRedeemed: row.already_redeemed,
    };
  });

/* ---------------- Dashboard: coupons CRUD ---------------- */

export const listCoupons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ companyId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    // H-6: coupon management is owner-only (was: any company member).
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await context.supabase
      .from("coupons")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const upsertCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        companyId: z.string().uuid(),
        code: z.string().min(1).max(64),
        discountType: z.enum(["percent", "fixed"]),
        discountValue: z.number().int().min(1),
        maxUses: z.number().int().min(1).optional().nullable(),
        expiresAt: z.string().optional().nullable(),
        isActive: z.boolean().default(true),
      })
      .superRefine((v, ctx) => {
        // M-5: a percent discount above 100% was storable; cap it.
        if (v.discountType === "percent" && v.discountValue > 100) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["discountValue"],
            message: "Percent discount must be between 1 and 100.",
          });
        }
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // H-6: coupon management is owner-only (was: any company member).
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    const payload = {
      company_id: data.companyId,
      code: data.code.toUpperCase(),
      discount_type: data.discountType,
      discount_value: data.discountValue,
      max_uses: data.maxUses ?? null,
      expires_at: data.expiresAt || null,
      is_active: data.isActive,
    };
    const q = data.id
      ? context.supabase.from("coupons").update(payload).eq("id", data.id).select().single()
      : context.supabase.from("coupons").insert(payload).select().single();
    const { data: row, error } = await q;
    if (error) throw error;
    return row;
  });

export const deleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    // H-6: owner-only. The id carries no company, so resolve the owning
    // company from the row first; a non-owner (or a missing row) gets the
    // same "not found" outcome — no company information leaks.
    const { data: row } = await context.supabase
      .from("coupons")
      .select("company_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!row?.company_id) throw new Error("Coupon not found");
    await requireCompanyOwner(context.supabase, context.userId, row.company_id);
    const { error } = await context.supabase.from("coupons").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/* ---------------- Dashboard: wallet ledger ---------------- */

export const listWalletLedger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ companyId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    // H-6 + home reporting (2026-11-25): the wallet ledger is
    // owner-only (was: any company member could read every row via
    // this fn and via PostgREST — the "members read ledger" RLS
    // policy plus a client-supplied companyId with no check).
    // Financial reads stay owner-only (or super_admin, per
    // requireCompanyOwner) until a reporting.financial.view grant
    // exists to check instead. The matching RLS tightening is
    // migration 20261125053000 (wallet ledger owner-only read); the
    // payments migration's duplicate copy of that policy was deduped
    // at the WS21 merge (2026-11-28).
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await context.supabase
      .from("wallet_ledger")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    const totals = (rows ?? []).reduce(
      (acc: Record<string, number>, r) => {
        acc[r.kind] = (acc[r.kind] ?? 0) + r.amount_cents;
        return acc;
      },
      {} as Record<string, number>,
    );
    // M-3: `totals` is the legacy per-kind gross sum, kept for
    // compatibility. `balance` is the corrected net balance (earning
    // counts net, domain rows count, payout counts, gated kinds are
    // excluded and reported) — see wallet-balance.server.ts. The wallet
    // page formula itself is Codex's work; it should consume `balance`.
    return { rows: rows ?? [], totals, balance: computeWalletBalance(rows ?? []) };
  });

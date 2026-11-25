import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequestHost } from "@tanstack/react-start/server";
import { requireCompanyAccess, requireCompanyOwner } from "./company-access";
import { PAYMENTS_DEFERRED_MESSAGE } from "./payments.server";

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
    const { data: c } = await (supabaseAdmin as any)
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
  .middleware([requireSupabaseAuth])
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

    const { data: booking } = await (supabaseAdmin as any)
      .from("bookings")
      .select(
        "id, company_id, customer_email, total_cents, deposit_cents, payment_status, scheduled_at",
      )
      .eq("id", data.bookingId)
      .maybeSingle();
    if (!booking) throw new Error("Booking not found");
    if (booking.payment_status === "paid") throw new Error("Already paid");

    const { data: company } = await (supabaseAdmin as any)
      .from("companies")
      .select("id, name, slug, default_currency, payments_enabled, default_payment_provider")
      .eq("id", booking.company_id)
      .maybeSingle();
    if (!company?.payments_enabled) throw new Error("This business hasn't enabled payments yet.");

    // Fail closed while payments are deferred: only an authenticated caller
    // who may act on this booking's company gets this far, and nobody
    // reaches the provider call below.
    await requireCompanyAccess(context.supabase, context.userId, booking.company_id);
    throw new Error(PAYMENTS_DEFERRED_MESSAGE);

    const providerId = data.provider || company.default_payment_provider || "stripe";
    const { data: account } = await (supabaseAdmin as any)
      .from("payment_accounts")
      .select("*")
      .eq("company_id", booking.company_id)
      .eq("provider", providerId)
      .maybeSingle();
    if (!account) throw new Error(`No ${providerId} account connected.`);

    const { data: commission } = await (supabaseAdmin as any)
      .from("platform_payment_settings")
      .select("*")
      .eq("provider", providerId)
      .maybeSingle();

    const due = booking.deposit_cents > 0 ? booking.deposit_cents : booking.total_cents;
    if (due <= 0) throw new Error("Nothing to charge.");

    const host = getRequestHost();
    const proto = host.includes("localhost") ? "http" : "https";
    const origin = `${proto}://${host}`;

    const provider = getProvider(providerId);
    const result = await provider.createCheckout(account, commission, {
      bookingId: booking.id,
      companyId: booking.company_id,
      companySlug: company.slug,
      companyName: company.name,
      amountCents: due,
      currency: company.default_currency || "usd",
      customerEmail: booking.customer_email ?? undefined,
      description: `${company.name} — ${new Date(booking.scheduled_at).toLocaleString()}`,
      successUrl: `${origin}/u/${company.slug}/book?paid=1&booking=${booking.id}`,
      cancelUrl: `${origin}/u/${company.slug}/book?canceled=1&booking=${booking.id}`,
    });

    await (supabaseAdmin as any)
      .from("bookings")
      .update({ stripe_session_id: result.externalRef, payment_status: "pending" })
      .eq("id", booking.id);

    return { url: result.url, provider: providerId };
  });

/* ---------------- Dashboard: coupons CRUD ---------------- */

export const listCoupons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ companyId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any)
      .from("coupons")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const upsertCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
      .parse(data),
  )
  .handler(async ({ data, context }) => {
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
      ? (context.supabase as any)
          .from("coupons")
          .update(payload)
          .eq("id", data.id)
          .select()
          .single()
      : (context.supabase as any).from("coupons").insert(payload).select().single();
    const { data: row, error } = await q;
    if (error) throw error;
    return row;
  });

export const deleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any).from("coupons").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/* ---------------- Dashboard: wallet ledger ---------------- */

export const listWalletLedger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ companyId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    // Home reporting (2026-11-25): the ledger used to be readable by ANY
    // company member — the "members read ledger" RLS policy plus a
    // client-supplied companyId with no check. Financial reads are
    // owner-only (or super_admin, per requireCompanyOwner) until a
    // reporting.financial.view grant exists to check instead. The matching
    // RLS tightening is migration 20261125053000 (file only, unapplied).
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await (context.supabase as any)
      .from("wallet_ledger")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    const totals = (rows ?? []).reduce(
      (acc: Record<string, number>, r: any) => {
        acc[r.kind] = (acc[r.kind] ?? 0) + r.amount_cents;
        return acc;
      },
      {} as Record<string, number>,
    );
    return { rows: rows ?? [], totals };
  });

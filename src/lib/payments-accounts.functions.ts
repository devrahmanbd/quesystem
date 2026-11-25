import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequestHost } from "@tanstack/react-start/server";
import type { ProviderId } from "./payments/providers";
import { STRIPE_BYO_REJECTED_MESSAGE } from "./payments.server";

const ProviderEnum = z.enum(["stripe", "paypal", "twocheckout", "authorizenet"]);

export const listPaymentAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any)
      .from("payment_accounts")
      .select("*")
      .eq("company_id", data.companyId)
      .order("provider");
    if (error) throw error;
    return rows ?? [];
  });

export const upsertPaymentAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        provider: ProviderEnum,
        mode: z.enum(["platform", "byo"]),
        account_id: z.string().optional().nullable(),
        credentials: z.record(z.any()).optional(),
        is_default: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // CORE DEFERRAL (2026-11-25, docs/core-deferrals.md): Stripe is parked,
    // and the platform-key park alone does not gate deposits — in BYO mode
    // the Stripe provider uses the tenant-supplied secret_key, so a pasted
    // key could execute a real checkout. Reject any Stripe BYO account and
    // any Stripe account carrying a secret key while parked. Other
    // providers are unaffected by the Stripe park.
    if (
      data.provider === "stripe" &&
      (data.mode === "byo" ||
        (data.credentials !== undefined &&
          data.credentials !== null &&
          typeof data.credentials === "object" &&
          "secret_key" in (data.credentials as Record<string, unknown>)))
    ) {
      throw new Error(STRIPE_BYO_REJECTED_MESSAGE);
    }
    if (data.is_default) {
      await (context.supabase as any)
        .from("payment_accounts")
        .update({ is_default: false })
        .eq("company_id", data.companyId);
    }
    const { data: row, error } = await (context.supabase as any)
      .from("payment_accounts")
      .upsert(
        {
          company_id: data.companyId,
          provider: data.provider,
          mode: data.mode,
          account_id: data.account_id ?? null,
          credentials: data.credentials ?? {},
          is_default: data.is_default ?? false,
        },
        { onConflict: "company_id,provider" },
      )
      .select()
      .single();
    if (error) throw error;
    if (data.is_default) {
      await (context.supabase as any)
        .from("companies")
        .update({ default_payment_provider: data.provider })
        .eq("id", data.companyId);
    }
    return row;
  });

export const deletePaymentAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any)
      .from("payment_accounts")
      .delete()
      .eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/** Start onboarding (Stripe Connect Express / PayPal Partner). */
export const startOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        provider: ProviderEnum,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { getProvider } = await import("./payments/registry");
    const provider = getProvider(data.provider as ProviderId);
    if (!provider.createOnboardingLink) {
      throw new Error(
        `${provider.label} doesn't support hosted onboarding. Enter credentials in BYO mode.`,
      );
    }
    const { data: existing } = await (context.supabase as any)
      .from("payment_accounts")
      .select("*")
      .eq("company_id", data.companyId)
      .eq("provider", data.provider)
      .maybeSingle();

    const host = getRequestHost();
    const proto = host.includes("localhost") ? "http" : "https";
    const origin = `${proto}://${host}`;

    const { url, account_id } = await provider.createOnboardingLink(existing, {
      companyId: data.companyId,
      returnUrl: `${origin}/dashboard/payments?return=1`,
      refreshUrl: `${origin}/dashboard/payments?refresh=1`,
      email: context.claims?.email,
    });

    await (context.supabase as any).from("payment_accounts").upsert(
      {
        company_id: data.companyId,
        provider: data.provider,
        mode: "platform",
        account_id,
      },
      { onConflict: "company_id,provider" },
    );

    return { url };
  });

/* ---------- Super admin: commission settings ---------- */

export const listCommissionSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await (context.supabase as any).rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    const { data, error } = await (context.supabase as any)
      .from("platform_payment_settings")
      .select("*")
      .order("provider");
    if (error) throw error;
    return data ?? [];
  });

export const updateCommissionSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        provider: ProviderEnum,
        commission_bps: z.number().int().min(0).max(5000),
        commission_flat_cents: z.number().int().min(0).max(10_000),
        min_fee_cents: z.number().int().min(0).max(10_000),
        enabled: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await (context.supabase as any).rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    const { data: row, error } = await (context.supabase as any)
      .from("platform_payment_settings")
      .upsert(data, { onConflict: "provider" })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

/* ---------- Payouts ---------- */

export const listPayouts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    let q = (context.supabase as any)
      .from("payouts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data.companyId) q = q.eq("company_id", data.companyId);
    const { data: rows, error } = await q;
    if (error) throw error;
    return rows ?? [];
  });

export const recordPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        provider: ProviderEnum,
        amountCents: z.number().int(),
        commissionCents: z.number().int(),
        status: z.enum(["pending", "processing", "paid", "failed", "reversed"]),
        notes: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await (context.supabase as any).rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    const net = data.amountCents - data.commissionCents;
    const { data: row, error } = await (context.supabase as any)
      .from("payouts")
      .insert({
        company_id: data.companyId,
        provider: data.provider,
        amount_cents: data.amountCents,
        commission_cents: data.commissionCents,
        net_cents: net,
        status: data.status,
        notes: data.notes,
        paid_at: data.status === "paid" ? new Date().toISOString() : null,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

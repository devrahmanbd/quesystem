import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAal2, requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import { requireCompanyOwner } from "./company-access";
import { mergeCredentialUpdate, redactPaymentCredentials } from "./payment-credentials.server";
import { getRequestHost } from "@tanstack/react-start/server";
import type { AccountMode, PaymentAccount, ProviderId } from "./payments/providers";
import type { Json } from "@/integrations/supabase/types";
import { STRIPE_BYO_REJECTED_MESSAGE } from "./payments.server";

const ProviderEnum = z.enum(["stripe", "paypal", "twocheckout", "authorizenet"]);

export const listPaymentAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // H-6: payment accounts are owner-only (was: any company member).
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await context.supabase
      .from("payment_accounts")
      .select("*")
      .eq("company_id", data.companyId)
      .order("provider");
    if (error) throw error;
    // H-3: credential values never leave the server. The dashboard gets
    // presence markers only (`{ secret_key: "••••" }`); sending a marker
    // back in an update means "unchanged" (see mergeCredentialUpdate).
    return (rows ?? []).map((row) => ({
      ...row,
      credentials: redactPaymentCredentials(row.credentials),
    }));
  });

export const upsertPaymentAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        provider: ProviderEnum,
        mode: z.enum(["platform", "byo"]),
        account_id: z.string().optional().nullable(),
        credentials: z.record(z.string(), z.any()).optional(),
        is_default: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // H-6: payment-account writes are owner-only (was: any member).
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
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
      await context.supabase
        .from("payment_accounts")
        .update({ is_default: false })
        .eq("company_id", data.companyId);
    }
    // H-3: merge the incoming credentials onto the stored row (a masked
    // value means "unchanged") and encrypt before writing. Raw secrets
    // are never stored and never written over with a display mask. When
    // the payload carries no credentials at all, the stored row is left
    // exactly as it is (a legacy plaintext row keeps working and is
    // re-encrypted on its next credential update).
    const { data: existing } = await context.supabase
      .from("payment_accounts")
      .select("credentials")
      .eq("company_id", data.companyId)
      .eq("provider", data.provider)
      .maybeSingle();
    const storedCredentials =
      data.credentials !== undefined
        ? mergeCredentialUpdate(existing?.credentials, data.credentials)
        : (existing?.credentials ?? {});
    const { data: row, error } = await context.supabase
      .from("payment_accounts")
      .upsert(
        {
          company_id: data.companyId,
          provider: data.provider,
          mode: data.mode,
          account_id: data.account_id ?? null,
          // Encrypted blob or legacy JSON object — JSON-safe by
          // construction (mergeCredentialUpdate always encrypts).
          credentials: storedCredentials as Json,
          is_default: data.is_default ?? false,
        },
        { onConflict: "company_id,provider" },
      )
      .select()
      .single();
    if (error) throw error;
    if (data.is_default) {
      await context.supabase
        .from("companies")
        .update({ default_payment_provider: data.provider })
        .eq("id", data.companyId);
    }
    return { ...row, credentials: redactPaymentCredentials(row.credentials) };
  });

export const deletePaymentAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // H-6: owner-only. Resolve the owning company from the row first;
    // a non-owner (or a missing row) gets the same "not found" outcome.
    const { data: row } = await context.supabase
      .from("payment_accounts")
      .select("company_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!row?.company_id) throw new Error("Payment account not found");
    await requireCompanyOwner(context.supabase, context.userId, row.company_id);
    const { error } = await context.supabase.from("payment_accounts").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

/** Start onboarding (Stripe Connect Express / PayPal Partner). */
export const startOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        provider: ProviderEnum,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // H-6: onboarding writes a payment_accounts row — owner-only.
    await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    const { getProvider } = await import("./payments/registry");
    const provider = getProvider(data.provider as ProviderId);
    if (!provider.createOnboardingLink) {
      throw new Error(
        `${provider.label} doesn't support hosted onboarding. Enter credentials in BYO mode.`,
      );
    }
    const { data: existing } = await context.supabase
      .from("payment_accounts")
      .select("*")
      .eq("company_id", data.companyId)
      .eq("provider", data.provider)
      .maybeSingle();

    const host = getRequestHost();
    const proto = host.includes("localhost") ? "http" : "https";
    const origin = `${proto}://${host}`;

    // The payment_accounts Row is the PaymentAccount shape except
    // for the provider/mode unions (stored as plain strings) —
    // narrow them here; the row is only ever written through
    // ProviderEnum-validated upserts, so the values are members.
    const existingAccount: PaymentAccount | null = existing
      ? {
          ...existing,
          provider: existing.provider as ProviderId,
          mode: existing.mode as AccountMode,
          credentials: existing.credentials as Record<string, unknown>,
        }
      : null;
    const { url, account_id } = await provider.createOnboardingLink(existingAccount, {
      companyId: data.companyId,
      returnUrl: `${origin}/dashboard/payments?return=1`,
      refreshUrl: `${origin}/dashboard/payments?refresh=1`,
      email: context.claims?.email,
    });

    await context.supabase.from("payment_accounts").upsert(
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
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { data, error } = await context.supabase
      .from("platform_payment_settings")
      .select("*")
      .order("provider");
    if (error) throw error;
    return data ?? [];
  });

export const updateCommissionSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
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
    await assertSuperAdmin(context);
    const { data: row, error } = await context.supabase
      .from("platform_payment_settings")
      .upsert(data, { onConflict: "provider" })
      .select()
      .single();
    if (error) throw error;
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "finance.commission_update",
      targetType: "platform_payment_settings",
      targetId: null, // provider name is in metadata (target_id is uuid)
      metadata: {
        provider: data.provider,
        commission_bps: data.commission_bps,
        commission_flat_cents: data.commission_flat_cents,
        min_fee_cents: data.min_fee_cents,
        enabled: data.enabled,
      },
    });
    return row;
  });

/* ---------- Payouts ---------- */

export const listPayouts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    // H-6: payouts are financial records. With a companyId, only that
    // company's owner (or a super admin) may read them. Without one —
    // the super-admin "all payouts" view — only a super admin may call.
    // (Previously any member could list every payout of every company.)
    if (data.companyId) {
      await requireCompanyOwner(context.supabase, context.userId, data.companyId);
    } else {
      // Super-admin (all-payouts) path requires AAL2; the owner path above does not.
      assertAal2(context as { claims?: { aal?: string } | null });
      await assertSuperAdmin(context);
    }
    let q = context.supabase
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
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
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
    await assertSuperAdmin(context);
    const net = data.amountCents - data.commissionCents;
    const { data: row, error } = await context.supabase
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
    // M-3: a payout is money leaving the wallet, so it gets a ledger
    // row of kind `payout` for -net (negative), linked back to this
    // payout row. Without it the wallet balance could never reflect
    // payouts, and `payout_status` on ledger rows could never reconcile
    // to anything. The ledger has no authenticated INSERT policy by
    // design (the Stripe webhook also writes it via the admin client),
    // so this insert goes through supabaseAdmin inside this already
    // super-admin-gated fn. Note: the two inserts are not in one
    // transaction — if this insert fails the payout row stands without
    // its ledger row and the error is surfaced; making this atomic
    // belongs in an RPC when the payouts workflow gains a UI/caller.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: ledgerError } = await supabaseAdmin.from("wallet_ledger").insert({
      company_id: data.companyId,
      booking_id: null,
      kind: "payout",
      amount_cents: -net,
      gross_cents: data.amountCents,
      platform_fee_cents: data.commissionCents,
      net_to_tenant_cents: -net,
      provider: data.provider,
      currency: "usd",
      description: `Payout ${row.id}`,
      external_ref: `payout:${row.id}`,
      payout_id: row.id,
      payout_status: data.status === "paid" ? "paid" : "unpaid",
    });
    if (ledgerError) throw ledgerError;
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "finance.payout_record",
      targetType: "payout",
      targetId: row.id,
      metadata: {
        company_id: data.companyId,
        provider: data.provider,
        amount_cents: data.amountCents,
        commission_cents: data.commissionCents,
        net_cents: net,
        status: data.status,
      },
    });
    return row;
  });

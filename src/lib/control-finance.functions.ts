/**
 * QUE Platform Control Plane — Wave 4 Finance & Reconciliation.
 *
 * Platform ledger (platform_financial_ledger) summarized strictly per
 * currency; tenant wallet/payout money shown separately and labelled
 * tenant funds ≠ platform cash. No MRR/ARR/balance is computed: there
 * is no settlement source (Stripe parked, provider Not connected).
 * Manual entries go through the atomic idempotent RPC; reconciliation
 * transitions are guarded forward-only. Until the Wave 2 migration is
 * applied the ledger sections are honestly unavailable.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import { pageRange, paginatedResult } from "@/lib/control-plane/pagination";
import {
  isMissingSchemaError,
  measureSection,
  sectionUnavailable,
  unavailableReason,
  unwrap,
} from "@/lib/control-plane/wave3-shared";
import {
  FINANCE_CATEGORIES,
  LEDGER_ENTRY_TYPES,
  manualLedgerEntryInput,
  reconciliationTransitionGuard,
  summarizeLedgerByCurrency,
} from "@/lib/control-plane/wave4-shared";

type AnyClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
};

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const getFinanceSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();

    const ledger = await measureSection("Platform financial ledger", async () => {
      const entries = unwrap(
        await db
          .from("platform_financial_ledger")
          .select("entry_type, amount_cents, currency, reconciliation_state")
          .limit(10000),
      );
      return {
        currencies: summarizeLedgerByCurrency(entries),
        categories: FINANCE_CATEGORIES,
        entryCount: entries.length,
        truncated: entries.length >= 10000,
      };
    });

    // Tenant funds: wallet ledger + payouts, per currency, labelled.
    const tenantFunds = await measureSection("Tenant wallet & payouts", async () => {
      const wallet = unwrap(
        await db
          .from("wallet_ledger")
          .select(
            "kind, amount_cents, currency, gross_cents, platform_fee_cents, net_to_tenant_cents, payout_status",
          )
          .limit(10000),
      );
      const payouts = unwrap(
        await db
          .from("payouts")
          .select("amount_cents, commission_cents, net_cents, currency, status")
          .limit(10000),
      );
      const byCurrency = new Map<
        string,
        {
          currency: string;
          grossBookingVolumeCents: number;
          platformFeeCents: number;
          netToTenantCents: number;
          owedToTenantsCents: number;
          payoutsNetCents: number;
          walletEntries: number;
        }
      >();
      const bucket = (currency: string) => {
        const key = currency.toUpperCase();
        let b = byCurrency.get(key);
        if (!b) {
          b = {
            currency: key,
            grossBookingVolumeCents: 0,
            platformFeeCents: 0,
            netToTenantCents: 0,
            owedToTenantsCents: 0,
            payoutsNetCents: 0,
            walletEntries: 0,
          };
          byCurrency.set(key, b);
        }
        return b;
      };
      for (const w of wallet) {
        const b = bucket(w.currency);
        b.walletEntries += 1;
        b.grossBookingVolumeCents += w.gross_cents ?? 0;
        b.platformFeeCents += w.platform_fee_cents ?? 0;
        b.netToTenantCents += w.net_to_tenant_cents ?? 0;
        if (w.payout_status !== "paid") b.owedToTenantsCents += w.net_to_tenant_cents ?? 0;
      }
      for (const p of payouts) {
        if (p.status === "paid") bucket(p.currency).payoutsNetCents += p.net_cents;
      }
      return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
    });

    return {
      ledger,
      tenantFunds,
      provider: sectionUnavailable<string>(
        "Not connected: no payment provider feed exists (Stripe parked). Provider ingestion is idempotent by contract (record_platform_ledger_entry idempotency_key + external_ref) once a provider is connected; nothing is ingested or estimated today.",
      ),
      recurringRevenue: sectionUnavailable<string>(
        "MRR/ARR unavailable: subscriptions are manual/beta with no provider-confirmed collections, so recurring revenue is not computed or estimated.",
      ),
    };
  });

export const listLedgerEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(25),
        entryType: z.enum(["all", ...LEDGER_ENTRY_TYPES]).default("all"),
        currency: z.string().length(3).optional(),
        reconciliationState: z
          .enum(["all", "unreconciled", "reconciled", "disputed", "written_off"])
          .default("all"),
        companyId: z.string().uuid().optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    return measureSection("Platform financial ledger", async () => {
      let q = db
        .from("platform_financial_ledger")
        .select("*, companies(name, slug)", { count: "exact" })
        .order("created_at", { ascending: false });
      if (data.entryType !== "all") q = q.eq("entry_type", data.entryType);
      if (data.currency) q = q.eq("currency", data.currency.toUpperCase());
      if (data.reconciliationState !== "all")
        q = q.eq("reconciliation_state", data.reconciliationState);
      if (data.companyId) q = q.eq("company_id", data.companyId);
      const { from, to } = pageRange(data);
      const r = await q.range(from, to);
      if (r.error) throw r.error;
      return paginatedResult(r.data ?? [], r.count ?? 0, data);
    });
  });

export const recordManualLedgerEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => manualLedgerEntryInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    if (data.entryType === "reversal" && !data.reversesEntryId)
      throw new Response("A reversal entry must reference the entry it reverses.", {
        status: 400,
      });
    const idempotencyKey = `manual-${context.userId}-${Date.now()}`;
    const rpc = await (context.supabase as unknown as AnyClient).rpc(
      "record_platform_ledger_entry",
      {
        _entry_type: data.entryType,
        _amount_cents: data.amountCents,
        _currency: data.currency.toUpperCase(),
        _company_id: data.companyId ?? null,
        _external_ref: data.externalRef ?? null,
        _idempotency_key: idempotencyKey,
        _reverses_entry_id: data.reversesEntryId ?? null,
        _metadata: { reason: data.reason, manual: true },
      },
    );
    if (rpc.error) {
      if (isMissingSchemaError(rpc.error))
        throw new Response(unavailableReason(rpc.error, "Platform financial ledger"), {
          status: 503,
        });
      throw new Response(rpc.error.message, { status: 500 });
    }
    // RPC already writes the audit row atomically; no second audit here.
    return {
      ok: true as const,
      result: rpc.data as { entry_id?: string; idempotent_replay?: boolean },
    };
  });

export const setLedgerReconciliation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        entryId: z.string().uuid(),
        state: z.enum(["reconciled", "disputed", "written_off"]),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const entry = await db
      .from("platform_financial_ledger")
      .select("id, reconciliation_state, entry_type, amount_cents, currency")
      .eq("id", data.entryId)
      .maybeSingle();
    if (entry.error) {
      if (isMissingSchemaError(entry.error))
        throw new Response(unavailableReason(entry.error, "Platform financial ledger"), {
          status: 503,
        });
      throw new Response(entry.error.message, { status: 500 });
    }
    if (!entry.data) throw new Response("Ledger entry not found", { status: 404 });
    const guard = reconciliationTransitionGuard(entry.data.reconciliation_state, data.state);
    if (guard) throw new Response(guard, { status: 400 });
    const { error } = await db
      .from("platform_financial_ledger")
      .update({
        reconciliation_state: data.state,
        reconciled_at: new Date().toISOString(),
        reconciled_by: context.userId,
      })
      .eq("id", data.entryId)
      .eq("reconciliation_state", "unreconciled");
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "finance.reconciliation_update",
      targetType: "platform_financial_ledger",
      targetId: data.entryId,
      metadata: {
        from: entry.data.reconciliation_state,
        to: data.state,
        reason: data.reason,
        entry_type: entry.data.entry_type,
        amount_cents: entry.data.amount_cents,
        currency: entry.data.currency,
      },
    });
    return { ok: true as const };
  });

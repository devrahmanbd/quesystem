/**
 * QUE Platform Control Plane — Wave 4 Promotions & Coupons.
 *
 * Platform promotions are QUE's own billing offers (plan discount /
 * trial extension) in platform_promotions + append-only redemptions.
 * They are NOT tenant booking coupons (public.coupons, company-scoped,
 * managed by tenants at /dashboard/coupons) — the two are shown side
 * by side but never conflated. Redemption uses the atomic idempotent
 * RPC redeem_platform_promotion; until the Wave 2 migration is applied
 * every promotion read/write is honestly unavailable (no fallback that
 * could double-redeem).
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
  unavailableReason,
  unwrap,
} from "@/lib/control-plane/wave3-shared";
import { promotionInputSchema, promotionState } from "@/lib/control-plane/wave4-shared";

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

export const listPromotionsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const promotions = await measureSection("Platform promotions", async () => {
      const rows = unwrap(
        await db.from("platform_promotions").select("*").order("created_at", { ascending: false }),
      );
      return rows.map((p) => ({ ...p, state: promotionState(p) }));
    });
    // Tenant booking coupons: separate system, summary only.
    const tenantCoupons = await measureSection("Tenant booking coupons", async () => {
      const r = await db.from("coupons").select("id", { count: "exact", head: true });
      if (r.error) throw r.error;
      const active = await db
        .from("coupons")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true);
      if (active.error) throw active.error;
      return { total: r.count ?? 0, active: active.count ?? 0 };
    });
    return { promotions, tenantCoupons };
  });

export const upsertPromotionAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => promotionInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const { reason, ...fields } = data;
    const payload = {
      code: fields.code,
      name: fields.name,
      description: fields.description ?? null,
      kind: fields.kind,
      discount_percent: fields.kind === "percent_discount" ? fields.discount_percent : null,
      discount_cents: fields.kind === "fixed_discount" ? fields.discount_cents : null,
      trial_days: fields.kind === "trial_extension" ? fields.trial_days : null,
      currency: fields.currency ? fields.currency.toUpperCase() : null,
      applies_to_plan_id: fields.applies_to_plan_id ?? null,
      max_redemptions: fields.max_redemptions ?? null,
      per_company_limit: fields.per_company_limit,
      starts_at: fields.starts_at ?? null,
      ends_at: fields.ends_at ?? null,
      is_active: fields.is_active,
      updated_at: new Date().toISOString(),
    };
    const q = data.id
      ? db.from("platform_promotions").update(payload).eq("id", data.id).select().single()
      : db
          .from("platform_promotions")
          .insert({ ...payload, created_by: context.userId })
          .select()
          .single();
    const { data: saved, error } = await q;
    if (error) {
      if (isMissingSchemaError(error))
        throw new Response(unavailableReason(error, "Platform promotions"), { status: 503 });
      throw new Response(error.message, { status: 500 });
    }
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: data.id ? "promotion.update" : "promotion.create",
      targetType: "platform_promotion",
      targetId: saved.id,
      metadata: { code: saved.code, kind: saved.kind, reason },
    });
    return { promotion: saved };
  });

export const revokePromotionAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({ promotionId: z.string().uuid(), reason: z.string().trim().min(3).max(500) })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const { data: saved, error } = await db
      .from("platform_promotions")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", data.promotionId)
      .select("id, code")
      .maybeSingle();
    if (error) {
      if (isMissingSchemaError(error))
        throw new Response(unavailableReason(error, "Platform promotions"), { status: 503 });
      throw new Response(error.message, { status: 500 });
    }
    if (!saved) throw new Response("Promotion not found", { status: 404 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "promotion.revoke",
      targetType: "platform_promotion",
      targetId: saved.id,
      metadata: { code: saved.code, reason: data.reason },
    });
    return { ok: true as const };
  });

export const listPromotionRedemptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        promotionId: z.string().uuid().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(25),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    return measureSection("Promotion redemptions", async () => {
      let q = db
        .from("platform_promotion_redemptions")
        .select(
          "id, promotion_id, company_id, subscription_id, redeemed_by, status, discount_cents_applied, trial_days_applied, created_at, companies(name, slug), platform_promotions(code)",
          { count: "exact" },
        )
        .order("created_at", { ascending: false });
      if (data.promotionId) q = q.eq("promotion_id", data.promotionId);
      const { from, to } = pageRange(data);
      const r = await q.range(from, to);
      if (r.error) throw r.error;
      return paginatedResult(r.data ?? [], r.count ?? 0, data);
    });
  });

/**
 * Admin test-redeem for a tenant: explicit confirmation required, goes
 * through the same atomic RPC a tenant owner redemption would use.
 */
export const adminTestRedeemPromotion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        code: z.string().trim().min(3).max(64),
        companyId: z.string().uuid(),
        reason: z.string().trim().min(3).max(500),
        confirmed: z.literal(true),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const company = unwrap(
      await db.from("companies").select("id, name").eq("id", data.companyId).maybeSingle(),
    );
    if (!company) throw new Response("Tenant not found", { status: 404 });
    const idempotencyKey = `admin-test-${data.companyId}-${data.code.toUpperCase()}-${Date.now()}`;
    const rpc = await (context.supabase as unknown as AnyClient).rpc("redeem_platform_promotion", {
      _code: data.code,
      _company_id: data.companyId,
      _idempotency_key: idempotencyKey,
    });
    if (rpc.error) {
      if (isMissingSchemaError(rpc.error))
        throw new Response(unavailableReason(rpc.error, "Promotion redemption"), { status: 503 });
      throw new Response(rpc.error.message, { status: 400 });
    }
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "promotion.admin_redeem",
      targetType: "company",
      targetId: data.companyId,
      metadata: {
        company_id: data.companyId,
        code: data.code.toUpperCase(),
        reason: data.reason,
        result: rpc.data as { [key: string]: string | number | boolean | null },
      },
    });
    return {
      ok: true as const,
      result: rpc.data as {
        redemption_id?: string;
        status?: string;
        discount_cents_applied?: number | null;
        trial_days_applied?: number | null;
        idempotent_replay?: boolean;
      },
    };
  });

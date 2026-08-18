/**
 * Phase 18: Admin DR dashboard server functions.
 *
 * Super-admin-only. Reads backup_runs, drill_results, wal_archive_state.
 * Follows the same pattern as admin.security.functions.ts.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  getBackupHealthSummary,
  getLastVerifiedRestore,
  listDrillResults,
  isDrCompliant,
  type WorkloadTier,
} from "@/lib/disaster-recovery.server";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

/** Get full DR health across all tiers */
export const getDrHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);

    const [tier1, tier2, tier3, compliance] = await Promise.all([
      getBackupHealthSummary(context.supabase, "tier_1"),
      getBackupHealthSummary(context.supabase, "tier_2"),
      getBackupHealthSummary(context.supabase, "tier_3"),
      isDrCompliant(context.supabase),
    ]);

    return {
      tiers: [tier1, tier2, tier3],
      compliant: compliance.compliant,
      breaches: compliance.breaches,
    };
  });

/** Get recent drill results */
export const getDrillResults = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        limit: z.number().min(1).max(100).optional().default(20),
        drillType: z.string().optional(),
        tier: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    return listDrillResults(context.supabase, {
      limit: data.limit,
      drillType: data.drillType,
      tier: data.tier,
    });
  });

/** Get last verified restore time */
export const getLastRestore = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        tier: z.string().optional().default("tier_1"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    return getLastVerifiedRestore(context.supabase, data.tier as WorkloadTier);
  });

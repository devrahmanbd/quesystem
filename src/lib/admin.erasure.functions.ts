/**
 * Admin erasure server functions — GDPR Article 17 erasure pipeline management.
 *
 * Provides super-admin-only server functions for the admin erasure dashboard:
 *   - getErasureOverview: consolidated erasure stats + recent requests
 *   - createAdminErasureRequest: create a new erasure request
 *   - confirmAdminErasureRequest: confirm with token
 *   - executeAdminErasure: execute a confirmed request
 *
 * All functions require super-admin access via assertSuperAdmin.
 * Phase 29 of TODO-HARDENING.md.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";
import {
  createErasureRequest,
  confirmErasureRequest,
  executeErasure,
  listErasureRequests,
  getErasureStats,
  type ErasureRequestRow,
} from "@/lib/erasure.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Erasure overview for the admin dashboard. */
export interface ErasureOverview {
  stats: {
    totalRequests: number;
    pendingRequests: number;
    completedRequests: number;
    failedRequests: number;
    averageProcessingDays: number;
  };
  recentRequests: ErasureRequestRow[];
}

async function assertSuperAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (!isAdmin) throw new Response("Forbidden", { status: 403 });
}

// ── Get erasure overview (stats + recent requests) ──

export const getErasureOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        tenantId: z.string().uuid().optional(),
        limit: z.number().int().min(1).max(200).default(50),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }): Promise<ErasureOverview> => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);

    const tenantId = data.tenantId ?? "";
    const [stats, recentRequests] = await Promise.all([
      getErasureStats(supabase, tenantId),
      listErasureRequests(supabase, tenantId, { limit: data.limit }),
    ]);

    return { stats, recentRequests };
  });

// ── Create a new erasure request ──

export const createAdminErasureRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        tenantId: z.string().uuid(),
        requestType: z.enum(["customer_erasure", "tenant_deletion", "retention_prune"]),
        subjectEmail: z.string().email().optional(),
        subjectId: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);

    const result = await createErasureRequest(supabase, {
      tenantId: data.tenantId,
      requestType: data.requestType,
      subjectEmail: data.subjectEmail,
      subjectId: data.subjectId,
      requestedBy: userId,
    });

    return {
      requestId: result.requestId,
      confirmToken: result.confirmToken,
    };
  });

// ── Confirm an erasure request ──

export const confirmAdminErasureRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        requestId: z.string().uuid(),
        confirmToken: z.string().min(1),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);

    await confirmErasureRequest(supabase, data.requestId, data.confirmToken);

    return { success: true };
  });

// ── Execute a confirmed erasure ──

export const executeAdminErasure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        requestId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);

    const result = await executeErasure(supabase, data.requestId);

    return result;
  });

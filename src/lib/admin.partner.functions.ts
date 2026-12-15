import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";
import {
  listPartners,
  listPartnerApps,
  type PartnerRow,
  type PartnerAppRow,
} from "@/lib/partners.server";
import {
  listOpenAbuseReviews,
  resolveAbuseReview,
  getAbuseStats,
  type AbuseReviewItem,
} from "@/lib/partner-abuse.server";
import {
  listAppDirectoryEntries,
  getAppDirectorySummary,
  type AppDirectoryEntry,
  type AppDirectorySummary,
} from "@/lib/app-directory.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function assertSuperAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (!isAdmin) throw new Response("Forbidden", { status: 403 });
}

// ── Partner list ───────────────────────────────────────────────────────────

export const listAllPartners = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const rows = await listPartners(context.supabase, { limit: data.limit });
    return rows as PartnerRow[];
  });

// ── Partner apps ───────────────────────────────────────────────────────────

export const listAllPartnerApps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const rows = await listPartnerApps(context.supabase, { limit: data.limit });
    return rows as PartnerAppRow[];
  });

// ── Abuse reviews ──────────────────────────────────────────────────────────

export const listAllAbuseReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const rows = await listOpenAbuseReviews(context.supabase, { limit: data.limit });
    return rows as AbuseReviewItem[];
  });

export const resolvePartnerAbuseReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        reviewId: z.string().min(1),
        action: z.enum(["suspend", "dismiss", "escalate"]),
        note: z.string().min(1),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const result = await resolveAbuseReview(
      context.supabase,
      data.reviewId,
      data.action,
      context.userId,
      data.note,
    );
    return result;
  });

export const getPartnerAbuseStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    return getAbuseStats(context.supabase);
  });

// ── App directory ──────────────────────────────────────────────────────────

export const getAppDirectory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const entries = await listAppDirectoryEntries(context.supabase);
    return entries as AppDirectoryEntry[];
  });

export const getAppDirectorySummaryFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    return (await getAppDirectorySummary(context.supabase)) as AppDirectorySummary;
  });

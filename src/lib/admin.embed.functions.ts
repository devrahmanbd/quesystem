import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCompanyAccess } from "./company-access";

/**
 * Admin functions for managing embed origin allowlist.
 * Only accessible to company members (admin/owner roles).
 *
 * SECURITY: All functions now use requireSupabaseAuth middleware to enforce
 * authentication at the server function level (not just the route level).
 */

export const listEmbedAllowlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ companyId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    // Verify company access (tenant isolation)
    await requireCompanyAccess(context.supabase, data.companyId, context.userId);

    const { data: entries, error } = await context.supabase
      .from("embed_allowlist")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return entries || [];
  });

export const addEmbedOrigin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      companyId: z.string().uuid(),
      origin: z.string().min(1).max(500),
      bookingSlug: z.string().optional().nullable(),
    }),
  )
  .handler(async ({ context, data }) => {
    // Verify company access (tenant isolation)
    await requireCompanyAccess(context.supabase, data.companyId, context.userId);

    // Validate origin format
    const origin = data.origin.trim();
    if (!/^https?:\/\/[a-zA-Z0-9][a-zA-Z0-9.-]*(?::\d+)?$/.test(origin) && origin !== "*") {
      throw new Error("Invalid origin format. Must be a valid URL origin (e.g., https://example.com) or * for all.");
    }

    const { error } = await context.supabase.from("embed_allowlist").insert({
      company_id: data.companyId,
      allowed_origin: origin,
      booking_slug: data.bookingSlug || null,
      is_active: true,
    });

    if (error) throw new Error(error.message);
    return { success: true };
  });

export const removeEmbedOrigin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      companyId: z.string().uuid(),
      entryId: z.string().uuid(),
    }),
  )
  .handler(async ({ context, data }) => {
    // Verify company access (tenant isolation)
    await requireCompanyAccess(context.supabase, data.companyId, context.userId);

    const { error } = await context.supabase
      .from("embed_allowlist")
      .delete()
      .eq("id", data.entryId)
      .eq("company_id", data.companyId);

    if (error) throw new Error(error.message);
    return { success: true };
  });

export const getEmbedAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      companyId: z.string().uuid(),
      bookingSlug: z.string().optional().nullable(),
      days: z.number().min(1).max(90).default(7),
    }),
  )
  .handler(async ({ context, data }) => {
    // Verify company access (tenant isolation)
    await requireCompanyAccess(context.supabase, data.companyId, context.userId);

    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();

    let query = context.supabase
      .from("embed_analytics")
      .select("embedder_origin, event_type, count", { count: "exact" })
      .eq("company_id", data.companyId)
      .gte("created_at", since);

    if (data.bookingSlug) {
      query = query.eq("booking_slug", data.bookingSlug);
    }

    const { data: rows, error } = await query;

    if (error) throw new Error(error.message);

    // Aggregate by origin and event type
    const aggregated: Record<string, { origin: string; view: number; start: number; complete: number }> = {};
    for (const row of (rows || [])) {
      const origin = row.embedder_origin || "(unknown)";
      if (!aggregated[origin]) {
        aggregated[origin] = { origin, view: 0, start: 0, complete: 0 };
      }
      if (row.event_type === "view") aggregated[origin].view++;
      else if (row.event_type === "start") aggregated[origin].start++;
      else if (row.event_type === "complete") aggregated[origin].complete++;
    }

    return Object.values(aggregated).sort((a, b) => b.view - a.view);
  });

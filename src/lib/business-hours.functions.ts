import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { assertTimeRange } from "./time-window";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Owner-side company business hours (G2): the weekly template the evaluator
 * reads as an OUTER BOUND on the occupied window. One row per weekday; a
 * weekday with no row is unconstrained, so existing companies keep current
 * behaviour until they set hours. Per-location rows (below) replace
 * this template for their location. Staff cannot edit business hours.
 * The UI that calls these fns is Codex's work; these are the server fns.
 */

async function myCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

const businessHoursInput = z.object({
  id: z.string().uuid().optional(),
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Start time must be HH:MM."),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "End time must be HH:MM."),
});

export const listBusinessHours = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("company_business_hours")
      .select("*")
      .eq("company_id", companyId)
      .order("weekday")
      .order("start_time");
    if (error) throw error;
    return data ?? [];
  });

export const upsertBusinessHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => businessHoursInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    // D3 pattern: a supplied id selects the update path ONLY when the row
    // exists for this company; otherwise fall through to the weekday
    // upsert (one row per weekday per company).
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("company_business_hours")
        .select("id")
        .eq("id", data.id)
        .eq("company_id", companyId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    assertTimeRange(data.start_time, data.end_time, "Business hours");
    const row = {
      company_id: companyId,
      weekday: data.weekday,
      start_time: data.start_time,
      end_time: data.end_time,
    };
    const { data: result, error } = existingId
      ? await context.supabase
          .from("company_business_hours")
          .update(row)
          .eq("id", existingId)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase
          .from("company_business_hours")
          .upsert(row, { onConflict: "company_id,weekday" })
          .select()
          .single();
    if (error) throw error;
    return result;
  });

export const deleteBusinessHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("company_business_hours")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });

/**
 * Per-location business hours (20261215120000): one row per location
 * + weekday; a row replaces the company template for that location,
 * is_closed marks the location closed that weekday, and deleting the
 * row restores the company fallback. Owner-only like company hours;
 * the location must belong to the owner's company. The UI that calls
 * these fns is Codex's work; these are the server fns.
 * location_business_hours is absent from the generated types (stale),
 * hence the `as never` table casts.
 */
const locationBusinessHoursInput = z.object({
  locationId: z.string().uuid(),
  weekday: z.number().int().min(0).max(6),
  is_closed: z.boolean().default(false),
  start_time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Start time must be HH:MM.")
    .nullable()
    .optional(),
  end_time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, "End time must be HH:MM.")
    .nullable()
    .optional(),
});

async function assertOwnedLocation(
  supabase: SupabaseClient<Database>,
  companyId: string,
  locationId: string,
): Promise<void> {
  const { data: location } = await supabase
    .from("locations")
    .select("id")
    .eq("id", locationId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!location) throw new Error("Choose a location from this workspace.");
}

export const listLocationBusinessHours = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ locationId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    await assertOwnedLocation(context.supabase, companyId, data.locationId);
    const { data: rows, error } = await context.supabase
      .from("location_business_hours" as never)
      .select("*")
      .eq("company_id" as never, companyId)
      .eq("location_id" as never, data.locationId)
      .order("weekday" as never);
    if (error) throw error;
    return rows ?? [];
  });

export const upsertLocationBusinessHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => locationBusinessHoursInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    await assertOwnedLocation(context.supabase, companyId, data.locationId);
    if (!data.is_closed) {
      if (!data.start_time || !data.end_time) {
        throw new Error("Open location hours need both a start time and an end time.");
      }
      assertTimeRange(data.start_time, data.end_time, "Location business hours");
    }
    const row = {
      company_id: companyId,
      location_id: data.locationId,
      weekday: data.weekday,
      is_closed: data.is_closed,
      start_time: data.is_closed ? null : data.start_time,
      end_time: data.is_closed ? null : data.end_time,
    };
    const { data: result, error } = await context.supabase
      .from("location_business_hours" as never)
      .upsert(row as never, { onConflict: "location_id,weekday" })
      .select()
      .single();
    if (error) throw error;
    return result;
  });

export const deleteLocationBusinessHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({ locationId: z.string().uuid(), weekday: z.number().int().min(0).max(6) })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    await assertOwnedLocation(context.supabase, companyId, data.locationId);
    const { error } = await context.supabase
      .from("location_business_hours" as never)
      .delete()
      .eq("company_id" as never, companyId)
      .eq("location_id" as never, data.locationId)
      .eq("weekday" as never, data.weekday);
    if (error) throw error;
    return { ok: true };
  });

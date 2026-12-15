import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { companyForStaff } from "./staff-overrides.functions";
import { assertTimeRange, windowsOverlap } from "./time-window";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Owner-side staff availability (audit F5). Self-service can only set
 * hours for a linked staff member (staff_members.user_id = caller), so
 * an unlinked staff member could never be given hours and was never
 * bookable through the slot evaluator. These fns reuse the owner +
 * staff-in-company check and make the "availability owner manage" RLS
 * policy reachable. The owner also has no read fn for another staff
 * member's hours; listStaffAvailabilityForOwner closes that gap.
 */
const availInput = z.object({
  id: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  // Location scope (20261215120000): null/absent = applies at every
  // location; set = these weekly hours govern only at that location
  // (replacing the unscoped rows for that weekday there).
  locationId: z.string().uuid().nullable().optional(),
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Start time must be HH:MM."),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "End time must be HH:MM."),
});

/**
 * Audit F15: reject a window overlapping an existing row for the same
 * staff/weekday (the evaluator UNION ALLs windows and would emit
 * duplicate slots). `excludeId` keeps an update of its own row legal.
 */
export async function assertNoAvailabilityOverlap(
  supabase: SupabaseClient<Database>,
  staffId: string,
  weekday: number,
  startTime: string,
  endTime: string,
  excludeId?: string | null,
  locationId?: string | null,
): Promise<void> {
  // Overlap is judged within one scope (20261215120000): a window at
  // location A may overlap a window at location B or an unscoped
  // window — the evaluator's precedence + booking overlap decide.
  const scoped = supabase
    .from("staff_availability")
    .select("id, start_time, end_time")
    .eq("staff_id", staffId)
    .eq("weekday", weekday);
  const { data: rows, error } = await (locationId
    ? scoped.eq("location_id" as never, locationId)
    : scoped.is("location_id" as never, null));
  if (error) throw error;
  for (const row of rows ?? []) {
    if (excludeId && row.id === excludeId) continue;
    if (windowsOverlap(startTime, endTime, row.start_time, row.end_time)) {
      throw new Error("That window overlaps existing hours for this staff member on this weekday.");
    }
  }
}

export const listStaffAvailabilityForOwner = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    const { data: rows, error } = await context.supabase
      .from("staff_availability")
      .select("*")
      .eq("staff_id", data.staffId)
      .order("weekday")
      .order("start_time");
    if (error) throw error;
    return rows ?? [];
  });

export const upsertStaffAvailabilityForOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => availInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await companyForStaff(context.supabase, context.userId, data.staffId);
    if (data.locationId) {
      const { data: location } = await context.supabase
        .from("locations")
        .select("id")
        .eq("id", data.locationId)
        .eq("company_id", companyId)
        .maybeSingle();
      if (!location) throw new Error("Choose a location from this workspace.");
    }
    // D3: update only when the row exists for this staff member; a
    // supplied id for a nonexistent row inserts (server-generated id)
    // instead of dying on .single() with an opaque PostgREST error.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("staff_availability")
        .select("id")
        .eq("id", data.id)
        .eq("staff_id", data.staffId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    assertTimeRange(data.start_time, data.end_time, "Availability");
    await assertNoAvailabilityOverlap(
      context.supabase,
      data.staffId,
      data.weekday,
      data.start_time,
      data.end_time,
      data.id ?? null,
      data.locationId ?? null,
    );
    const row = {
      staff_id: data.staffId,
      weekday: data.weekday,
      start_time: data.start_time,
      end_time: data.end_time,
      // location_id is absent from the generated Insert type (stale
      // types); the column lands in 20261215120000.
      location_id: data.locationId ?? null,
    } as never;
    const { data: result, error } = existingId
      ? await context.supabase
          .from("staff_availability")
          .update(row)
          .eq("id", existingId)
          .eq("staff_id", data.staffId)
          .select()
          .single()
      : await context.supabase.from("staff_availability").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteStaffAvailabilityForOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), staffId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    const { error } = await context.supabase
      .from("staff_availability")
      .delete()
      .eq("id", data.id)
      .eq("staff_id", data.staffId);
    if (error) throw error;
    return { ok: true };
  });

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
): Promise<void> {
  const { data: rows, error } = await supabase
    .from("staff_availability")
    .select("id, start_time, end_time")
    .eq("staff_id", staffId)
    .eq("weekday", weekday);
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
    await companyForStaff(context.supabase, context.userId, data.staffId);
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
    );
    const row = {
      staff_id: data.staffId,
      weekday: data.weekday,
      start_time: data.start_time,
      end_time: data.end_time,
    };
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

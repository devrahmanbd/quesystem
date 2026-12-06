import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { companyForStaff } from "./staff-overrides.functions";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Staff time-off CRUD (audit F6). The table and RLS existed and the
 * booking flow / Today composer already read it, but no server function
 * wrote it — time off was unmanageable through the product. Owners
 * manage any staff member's time off (companyForStaff gate); linked
 * staff manage their own (mirroring self-service availability).
 */
const timeOffInput = z.object({
  id: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  starts_at: z.string().min(1),
  ends_at: z.string().min(1),
  reason: z.string().max(500).nullable().optional(),
});

/** ISO datetimes, ends strictly after starts — a clear message, not a raw DB CHECK error. */
export function assertTimeOffRange(startsAt: string, endsAt: string): void {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    throw new Error("Time off needs a valid start and end date/time.");
  }
  if (end <= start) {
    throw new Error("Time off must end after it starts.");
  }
}

async function myStaffId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data: staff } = await supabase
    .from("staff_members")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!staff) throw new Error("Not linked to any staff profile.");
  return staff.id as string;
}

function timeOffRow(data: {
  staffId: string;
  starts_at: string;
  ends_at: string;
  reason?: string | null;
}) {
  return {
    staff_id: data.staffId,
    starts_at: data.starts_at,
    ends_at: data.ends_at,
    reason: data.reason ?? null,
  };
}

export const listStaffTimeOff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    const { data: rows, error } = await context.supabase
      .from("staff_time_off")
      .select("*")
      .eq("staff_id", data.staffId)
      .order("starts_at");
    if (error) throw error;
    return rows ?? [];
  });

export const upsertStaffTimeOff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => timeOffInput.parse(data))
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    // D3: update only when the row exists for this staff member; a
    // supplied id for a nonexistent row inserts (server-generated id).
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("staff_time_off")
        .select("id")
        .eq("id", data.id)
        .eq("staff_id", data.staffId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    assertTimeOffRange(data.starts_at, data.ends_at);
    const row = timeOffRow(data);
    const { data: result, error } = existingId
      ? await context.supabase
          .from("staff_time_off")
          .update(row)
          .eq("id", existingId)
          .eq("staff_id", data.staffId)
          .select()
          .single()
      : await context.supabase.from("staff_time_off").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteStaffTimeOff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), staffId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    const { error } = await context.supabase
      .from("staff_time_off")
      .delete()
      .eq("id", data.id)
      .eq("staff_id", data.staffId);
    if (error) throw error;
    return { ok: true };
  });

export const listMyTimeOff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const staffId = await myStaffId(context.supabase, context.userId);
    const { data: rows, error } = await context.supabase
      .from("staff_time_off")
      .select("*")
      .eq("staff_id", staffId)
      .order("starts_at");
    if (error) throw error;
    return rows ?? [];
  });

const myTimeOffInput = z.object({
  id: z.string().uuid().optional(),
  starts_at: z.string().min(1),
  ends_at: z.string().min(1),
  reason: z.string().max(500).nullable().optional(),
});

export const upsertMyTimeOff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => myTimeOffInput.parse(data))
  .handler(async ({ data, context }) => {
    const staffId = await myStaffId(context.supabase, context.userId);
    // D3: update only when the row exists for this staff member; a
    // supplied id for a nonexistent row inserts (server-generated id).
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("staff_time_off")
        .select("id")
        .eq("id", data.id)
        .eq("staff_id", staffId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    assertTimeOffRange(data.starts_at, data.ends_at);
    const row = timeOffRow({ ...data, staffId });
    const { data: result, error } = existingId
      ? await context.supabase
          .from("staff_time_off")
          .update(row)
          .eq("id", existingId)
          .eq("staff_id", staffId)
          .select()
          .single()
      : await context.supabase.from("staff_time_off").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyTimeOff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const staffId = await myStaffId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("staff_time_off")
      .delete()
      .eq("id", data.id)
      .eq("staff_id", staffId);
    if (error) throw error;
    return { ok: true };
  });

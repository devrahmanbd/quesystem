import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { assertTimeRange, TIME_RE } from "./time-window";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function companyForStaff(
  supabase: SupabaseClient<Database>,
  userId: string,
  staffId: string,
) {
  const { data: comp } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (!comp) throw new Error("No company");
  const { data: s } = await supabase
    .from("staff_members")
    .select("id")
    .eq("id", staffId)
    .eq("company_id", comp.id)
    .maybeSingle();
  if (!s) throw new Error("Staff not found");
  return comp.id as string;
}

/**
 * Override time rules (audit F15): a closed override needs no times, but
 * an open override with null/malformed/inverted times must be rejected
 * here — not silently treated as a closed day by the evaluator.
 */
export function validateOverrideTimes(input: {
  is_closed: boolean;
  start_time?: string | null;
  end_time?: string | null;
}): void {
  if (input.is_closed) return;
  const { start_time, end_time } = input;
  if (!start_time || !end_time) {
    throw new Error("An open override needs both a start time and an end time.");
  }
  assertTimeRange(start_time, end_time, "Override");
}

export const listStaffOverrides = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    const { data: rows, error } = await context.supabase
      .from("staff_hour_overrides")
      .select("*")
      .eq("staff_id", data.staffId)
      .order("override_date");
    if (error) throw error;
    return rows ?? [];
  });

export const upsertStaffOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        staffId: z.string().uuid(),
        override_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        is_closed: z.boolean().default(false),
        start_time: z.string().regex(TIME_RE, "Start time must be HH:MM.").nullable().optional(),
        end_time: z.string().regex(TIME_RE, "End time must be HH:MM.").nullable().optional(),
        note: z.string().max(300).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const companyId = await companyForStaff(context.supabase, context.userId, data.staffId);
    // D3: update only when the row exists for this staff member; a
    // supplied id for a nonexistent row falls through to the
    // onConflict upsert instead of dying on .single() with an opaque
    // PostgREST error.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("staff_hour_overrides")
        .select("id")
        .eq("id", data.id)
        .eq("staff_id", data.staffId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    validateOverrideTimes(data);
    const row = {
      staff_id: data.staffId,
      company_id: companyId,
      override_date: data.override_date,
      is_closed: data.is_closed,
      start_time: data.is_closed ? null : data.start_time || null,
      end_time: data.is_closed ? null : data.end_time || null,
      note: data.note ?? null,
    };
    const { data: result, error } = existingId
      ? await context.supabase
          .from("staff_hour_overrides")
          .update(row)
          .eq("id", existingId)
          .eq("staff_id", data.staffId)
          .select()
          .single()
      : await context.supabase
          .from("staff_hour_overrides")
          .upsert(row, { onConflict: "staff_id,override_date" })
          .select()
          .single();
    if (error) throw error;
    return result;
  });

export const deleteStaffOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // Audit F2: the override's staff member resolves the owner check —
    // a bare id must never authorize a delete on its own.
    const { data: row } = await context.supabase
      .from("staff_hour_overrides")
      .select("staff_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!row) throw new Error("Override not found.");
    await companyForStaff(context.supabase, context.userId, row.staff_id);
    const { error } = await context.supabase
      .from("staff_hour_overrides")
      .delete()
      .eq("id", data.id)
      .eq("staff_id", row.staff_id);
    if (error) throw error;
    return { ok: true };
  });

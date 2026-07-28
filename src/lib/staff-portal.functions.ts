import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Get the staff_members row tied to the signed-in user (any company they're staff at)
export const getMyStaffProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("staff_members")
      .select("*, company:companies(id, name, slug, accent_color)")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  });

export const updateMyStaffProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        display_name: z.string().min(1).max(120),
        title: z.string().max(120).nullable().optional(),
        bio: z.string().max(1000).nullable().optional(),
        avatar_url: z.string().max(500).nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: updated, error } = await context.supabase
      .from("staff_members")
      .update(data)
      .eq("user_id", context.userId)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

export const listMyAssignedBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) return [];
    const { data, error } = await context.supabase
      .from("bookings")
      .select("*, service:services(name, duration_minutes)")
      .eq("staff_id", staff.id)
      .order("scheduled_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data ?? [];
  });

export const updateMyAssignedBookingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) throw new Error("Not linked to any staff profile.");
    const { data: updated, error } = await context.supabase
      .from("bookings")
      .update({ status: data.status })
      .eq("id", data.id)
      .eq("staff_id", staff.id)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

// Availability
export const listMyAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) return [];
    const { data, error } = await context.supabase
      .from("staff_availability")
      .select("*")
      .eq("staff_id", staff.id)
      .order("weekday")
      .order("start_time");
    if (error) throw error;
    return data ?? [];
  });

const availInput = z.object({
  id: z.string().uuid().optional(),
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
});

export const upsertMyAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => availInput.parse(data))
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) throw new Error("Not linked to any staff profile.");
    const row = { ...data, staff_id: staff.id };
    const { data: result, error } = data.id
      ? await context.supabase
          .from("staff_availability")
          .update(row)
          .eq("id", data.id)
          .eq("staff_id", staff.id)
          .select()
          .single()
      : await context.supabase.from("staff_availability").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) throw new Error("Not linked to any staff profile.");
    const { error } = await context.supabase
      .from("staff_availability")
      .delete()
      .eq("id", data.id)
      .eq("staff_id", staff.id);
    if (error) throw error;
    return { ok: true };
  });

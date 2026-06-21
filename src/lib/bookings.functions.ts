import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function myCompanyId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies").select("id").eq("owner_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("bookings")
      .select("*, service:services(name, duration_minutes), staff:staff_members(display_name)")
      .eq("company_id", companyId)
      .order("scheduled_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data ?? [];
  });

const statusSchema = z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]);

export const updateBookingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), status: statusSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: updated, error } = await context.supabase
      .from("bookings").update({ status: data.status })
      .eq("id", data.id).eq("company_id", companyId).select().single();
    if (error) throw error;
    return updated;
  });

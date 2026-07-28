import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCallerCompanyId } from "./company-access";

// Owner OR member — matches the `is_company_member` rule used by RLS everywhere
// else. The previous owner-only lookup silently locked staff out of bookings.
const myCompanyId = resolveCallerCompanyId;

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
      .from("bookings")
      .update({ status: data.status })
      .eq("id", data.id)
      .eq("company_id", companyId)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

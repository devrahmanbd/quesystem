import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Customer-facing: list bookings made with the authenticated user's email
// (regardless of which company they were placed at).
export const listMyCustomerBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims as { email?: string } | null)?.email;
    if (!email) return [];
    const { data, error } = await context.supabase
      .from("bookings")
      .select("id, scheduled_at, duration_minutes, status, notes, customer_name, customer_email, company:companies(name, slug), service:services(name, duration_minutes), staff:staff_members(display_name)")
      .eq("customer_email", email)
      .order("scheduled_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return data ?? [];
  });

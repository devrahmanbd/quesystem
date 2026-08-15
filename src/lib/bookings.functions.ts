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

    // Phase 15: status transitions feed the follow-up queue.
    //   no_show     → noshow_recovery (plus rebook offer if the customer
    //                 declined earlier)
    //   completed   → first_visit_welcome when this is the customer's first
    //                 completed booking (idempotent via the uniq key)
    // These are fire-and-forget best-effort steps; the dashboard surface
    // (ops-briefing route) can also trigger the same generation manually.
    if (data.status === "no_show") {
      try {
        const { generateFollowUpsForBooking } = await import("./followup-tasks");
        await generateFollowUpsForBooking({
          bookingId: updated.id,
          events: [{ type: "no_show" }],
        });
      } catch {
        // Non-fatal — the reactToNoShow operator endpoint can be used to
        // regenerate the recovery task if it failed here.
      }
    } else if (data.status === "completed") {
      try {
        const { generateFollowUpsForBooking } = await import("./followup-tasks");
        const { data: companyBookings } = await context.supabase
          .from("bookings")
          .select("id, customer_email, customer_name")
          .eq("company_id", companyId)
          .eq("status", "completed")
          .neq("id", updated.id)
          .order("scheduled_at", { ascending: true });
        const hasEarlierCompleted = (companyBookings ?? []).some(
          (b: any) =>
            b.customer_email &&
            b.customer_email === (updated as any)?.customer_email &&
            new Date(b.scheduled_at) < new Date((updated as any)?.scheduled_at),
        );
        if (!hasEarlierCompleted) {
          await generateFollowUpsForBooking({
            bookingId: updated.id,
            events: [{ type: "first_completed_visit" }],
          });
        }
      } catch {
        // Non-fatal — the welcome task can be filed manually later.
      }
    }
    return updated;
  });

import { createFileRoute } from "@tanstack/react-router";
import { checkOrigin, forbidden } from "@/lib/csrf.server";
import {
  planReminderWaves,
  dispatchDueReminders,
} from "@/lib/reminder-orchestration";

/** Cron-triggered reminder dispatcher.
 *  Authentication: Bearer token from NOTIFICATIONS_CRON_SECRET env.
 *  Finds bookings whose scheduled_at is within (now + reminder_hours_before)
 *  ± 30min window and have no booking_reminder log yet, then dispatches. */
export const Route = createFileRoute("/api/public/cron/reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (secret) {
          const auth = request.headers.get("authorization") ?? "";
          if (auth !== `Bearer ${secret}`) {
            return new Response("Unauthorized", { status: 401 });
          }
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { dispatchBookingNotification } = await import("@/lib/notifications.functions");

        // Promote any scheduled pages whose time has come.
        const { data: promoted } = await supabaseAdmin.rpc("promote_scheduled_pages");

        const { data: companies } = await supabaseAdmin
          .from("companies")
          .select("id, reminder_hours_before");

        const results: Array<{ id: string; status: string }> = [];

        for (const c of companies ?? []) {
          const hrs = (c as any).reminder_hours_before ?? 24;
          const target = Date.now() + hrs * 3_600_000;
          const lo = new Date(target - 15 * 60_000).toISOString();
          const hi = new Date(target + 15 * 60_000).toISOString();
          const { data: bookings } = await supabaseAdmin
            .from("bookings")
            .select("id")
            .eq("company_id", c.id)
            .neq("status", "cancelled")
            .gte("scheduled_at", lo)
            .lte("scheduled_at", hi);
          for (const b of bookings ?? []) {
            const { data: existing } = await supabaseAdmin
              .from("notification_log")
              .select("id")
              .eq("booking_id", b.id)
              .eq("event_key", "booking_reminder")
              .limit(1)
              .maybeSingle();
            if (existing) continue;
            await dispatchBookingNotification(b.id, "booking_reminder");
            results.push({ id: b.id, status: "dispatched" });
          }
          // Phase 15 orchestration: plan the explicit wave rows (booking_created
          // fires at booking time; day_before / two_hours fire at their
          // offsets) then dispatch whatever is due this minute. Planning is
          // idempotent — already-planned bookings are untouched.
          for (const b of bookings ?? []) {
            try {
              await planReminderWaves(b.id);
            } catch (e) {
              // A single booking must never break the company sweep.
              results.push({
                id: b.id,
                status: `wave_plan_failed: ${e instanceof Error ? e.message : String(e)}`,
              });
            }
          }
        }
        let dispatchOutcome = { dispatched: 0, failed: 0, suppressed: 0, rateLimited: 0 };
        try {
          dispatchOutcome = await dispatchDueReminders();
        } catch (e) {
          results.push({
            id: "dispatch",
            status: `failed: ${e instanceof Error ? e.message : String(e)}`,
          });
        }
        return Response.json({
          ok: true,
          count: results.length,
          promotedPages: promoted ?? 0,
          results,
          orchestration: dispatchOutcome,
        });
      },
      GET: async () => Response.json({ ok: true, hint: "POST with Bearer secret to trigger" }),
    },
  },
});

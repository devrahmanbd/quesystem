import { createFileRoute } from "@tanstack/react-router";

/** Cron-triggered reminder dispatcher.
 *  Authentication: Bearer token from NOTIFICATIONS_CRON_SECRET env.
 *  Finds bookings whose scheduled_at is within (now + reminder_hours_before)
 *  ± 30min window and have no booking_reminder log yet, then dispatches. */
export const Route = createFileRoute("/api/public/cron/reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (secret) {
          const auth = request.headers.get("authorization") ?? "";
          if (auth !== `Bearer ${secret}`) {
            return new Response("Unauthorized", { status: 401 });
          }
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const useQueue = process.env.USE_QUEUE === "true";
        const { dispatchBookingNotification } = useQueue
          ? { dispatchBookingNotification: null as never }
          : await import("@/lib/notifications.functions");
        const { enqueue } = useQueue
          ? await import("@/lib/queue.server")
          : { enqueue: null as never };

        // Promote any scheduled pages whose time has come.
        const { data: promoted } = await supabaseAdmin.rpc("promote_scheduled_pages");

        const { data: companies } = await supabaseAdmin
          .from("companies").select("id, reminder_hours_before");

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
              .select("id").eq("booking_id", b.id).eq("event_key", "booking_reminder").limit(1).maybeSingle();
            if (existing) continue;
            if (useQueue) {
              await enqueue("que.notifications", "email.booking_reminder", {
                booking_id: b.id, event_key: "booking_reminder",
              });
              results.push({ id: b.id, status: "enqueued" });
            } else {
              await dispatchBookingNotification(b.id, "booking_reminder");
              results.push({ id: b.id, status: "dispatched" });
            }
          }
        }
        return Response.json({ ok: true, count: results.length, promotedPages: promoted ?? 0, results, mode: useQueue ? "queue" : "inline" });
      },
      GET: async () => Response.json({ ok: true, hint: "POST with Bearer secret to trigger" }),
    },
  },
});

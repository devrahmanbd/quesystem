// src/routes/api/public/notifications.dispatch.ts
// Internal endpoint the RabbitMQ notifications worker calls to dispatch a
// booking notification. Bearer-auth'd with NOTIFICATIONS_CRON_SECRET.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({
  booking_id: z.string().uuid(),
  event_key: z.enum(["booking_confirmed", "booking_reminder", "booking_cancelled", "staff_notify"]),
});

export const Route = createFileRoute("/api/public/notifications/dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
          return new Response("Unauthorized", { status: 401 });
        }
        let parsed;
        try { parsed = Body.parse(await request.json()); }
        catch { return new Response("bad request", { status: 400 }); }
        const { dispatchBookingNotification } = await import("@/lib/notifications.functions");
        await dispatchBookingNotification(parsed.booking_id, parsed.event_key);
        return Response.json({ ok: true });
      },
    },
  },
});

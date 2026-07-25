// src/routes/api/public/calendar.sync.ts
// Internal endpoint the RabbitMQ calendar worker calls to run a single
// external_calendar_feeds sync. Bearer-auth'd.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ feed_id: z.string().uuid() });

export const Route = createFileRoute("/api/public/calendar.sync")({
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

        try {
          const { syncFeed } = await import(/* @vite-ignore */ "@/lib/calendar.server");
          const result = await (syncFeed as (id: string) => Promise<unknown>)(parsed.feed_id);
          return Response.json({ ok: true, result });
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
        }
      },
    },
  },
});

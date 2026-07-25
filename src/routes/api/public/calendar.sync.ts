// src/routes/api/public/calendar.sync.ts
// Internal endpoint the RabbitMQ calendar worker calls to run a single
// external_calendar_feeds sync. Bearer-auth'd.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ feed_id: z.string().uuid() });

export const Route = createFileRoute("/api/public/calendar/sync")({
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

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { fetchIcalFeed, parseIcal } = await import("@/lib/ical-parser.server");
        const { data: feed } = await supabaseAdmin
          .from("external_calendar_feeds").select("*").eq("id", parsed.feed_id).maybeSingle();
        if (!feed) return new Response("not found", { status: 404 });
        await supabaseAdmin.from("external_calendar_feeds")
          .update({ sync_status: "syncing", last_sync_error: null }).eq("id", feed.id);
        try {
          const { body } = await fetchIcalFeed(feed.url, {
            username: feed.username ?? undefined, password: feed.password ?? undefined,
          });
          const events = parseIcal(body);
          const busy = events.map((e) => ({ start: e.startUtc, end: e.endUtc, title: e.summary ?? null }));
          await supabaseAdmin.from("external_calendar_feeds").update({
            busy_blocks: busy, sync_status: "ok",
            last_sync_at: new Date().toISOString(),
            last_event_count: events.length, last_sync_error: null,
          }).eq("id", feed.id);
          return Response.json({ ok: true, count: events.length });
        } catch (e) {
          await supabaseAdmin.from("external_calendar_feeds").update({
            sync_status: "error", last_sync_at: new Date().toISOString(),
            last_sync_error: String((e as Error).message).slice(0, 500),
          }).eq("id", feed.id);
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
        }
      },
    },
  },
});

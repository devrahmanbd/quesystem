// src/routes/api/public/webhooks.deliver.ts
// Internal endpoint the RabbitMQ webhooks worker calls to deliver a single
// pending webhook_deliveries row. Bearer-auth'd with NOTIFICATIONS_CRON_SECRET.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ delivery_id: z.string().uuid() });

export const Route = createFileRoute("/api/public/webhooks.deliver")({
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
        const { deliverWebhook } = await import(/* @vite-ignore */ "@/lib/webhooks.server");

        const { data: d } = await supabaseAdmin
          .from("webhook_deliveries")
          .select("*, webhook:outbound_webhooks(*)")
          .eq("id", parsed.delivery_id).maybeSingle();
        if (!d) return new Response("not found", { status: 404 });
        const wh = (d as { webhook?: Record<string, unknown> }).webhook;
        if (!wh) {
          await supabaseAdmin.from("webhook_deliveries").update({
            delivered_at: new Date().toISOString(), error: "webhook deleted",
          }).eq("id", d.id);
          return Response.json({ ok: true, skipped: true });
        }
        const result = await deliverWebhook({
          webhook: {
            id: wh.id as string, url: wh.url as string, secret: wh.secret as string | null,
            headers: (wh.headers as Record<string, string>) ?? {},
            kind: (wh.kind as never) ?? "generic",
            events: (wh.events as string[]) ?? [],
          },
          event: (d as { event: string }).event,
          payload: ((d as { payload?: Record<string, unknown> }).payload) ?? {},
        });
        const attempts = ((d as { attempts?: number }).attempts ?? 0) + 1;
        await supabaseAdmin.from("webhook_deliveries").update({
          attempts,
          status_code: result.status ?? null,
          response_body: result.body ?? null,
          error: result.error ?? null,
          delivered_at: result.ok ? new Date().toISOString() : null,
          next_retry_at: result.ok ? null : new Date(Date.now() + Math.pow(2, attempts) * 60_000).toISOString(),
        }).eq("id", d.id);
        return Response.json({ ok: result.ok, attempts });
      },
    },
  },
});

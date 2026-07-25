import { createFileRoute } from "@tanstack/react-router";

// Retries pending webhook_deliveries with exponential backoff (max 5 attempts).
export const Route = createFileRoute("/api/public/cron/webhooks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (!secret) return new Response("Cron not configured", { status: 503 });
        if (request.headers.get("authorization") !== `Bearer ${secret}`) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const useQueue = process.env.USE_QUEUE === "true";
        const { data: due } = await supabaseAdmin
          .from("webhook_deliveries")
          .select("*, webhook:outbound_webhooks(*)")
          .is("delivered_at", null)
          .lte("next_retry_at", new Date().toISOString())
          .lt("attempts", 5)
          .limit(50);

        if (useQueue) {
          const { enqueue } = await import("@/lib/queue.server");
          for (const d of due ?? []) {
            await enqueue("que.webhooks", "outbound.deliver", { delivery_id: d.id });
          }
          return Response.json({ ok: 0, fail: 0, enqueued: (due ?? []).length, mode: "queue" });
        }

        const { deliverWebhook } = await import(/* @vite-ignore */ "@/lib/webhooks.server");

        let ok = 0, fail = 0;
        for (const d of due ?? []) {
          const wh = (d as { webhook?: Record<string, unknown> }).webhook;
          if (!wh) {
            await supabaseAdmin.from("webhook_deliveries").update({ delivered_at: new Date().toISOString(), error: "webhook deleted" }).eq("id", d.id);
            continue;
          }
          const result = await deliverWebhook({
            webhook: {
              id: wh.id as string, url: wh.url as string, secret: wh.secret as string | null,
              headers: (wh.headers as Record<string, string>) ?? {},
              kind: (wh.kind as never) ?? "generic",
              events: (wh.events as string[]) ?? [],
            },
            event: d.event,
            payload: (d.payload as Record<string, unknown>) ?? {},
          });
          const attempts = (d.attempts ?? 0) + 1;
          await supabaseAdmin.from("webhook_deliveries").update({
            attempts,
            status_code: result.status ?? null,
            response_body: result.body ?? null,
            error: result.error ?? null,
            delivered_at: result.ok ? new Date().toISOString() : null,
            next_retry_at: result.ok ? null : new Date(Date.now() + Math.pow(2, attempts) * 60_000).toISOString(),
          }).eq("id", d.id);
          if (result.ok) ok++; else fail++;
        }
        return Response.json({ ok, fail });
      },
    },
  },
});

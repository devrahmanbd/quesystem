import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { rateLimit, clientIp } from "@/lib/rate-limit.server";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

const EventSchema = z.object({
  session_id: z.string().min(8).max(64),
  event_type: z.string().min(1).max(64),
  path: z.string().max(2048).optional(),
  referrer: z.string().max(2048).optional(),
  utm_source: z.string().max(120).optional(),
  utm_medium: z.string().max(120).optional(),
  utm_campaign: z.string().max(120).optional(),
  tenant_slug: z.string().max(64).optional(),
  props: z.record(z.string(), z.unknown()).optional(),
});

export const Route = createFileRoute("/api/public/track")({
  server: {
    handlers: {
      OPTIONS: async () =>
        new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "content-type",
          },
        }),
      POST: async ({ request }) => {
        // Deliberate exception: tenant pages may embed telemetry cross-origin.
        // This endpoint records bounded anonymous events only; it cannot mutate
        // account, booking, payment, or subscriber state.
        const origin = checkOrigin(request, { allowAny: true });
        if (!origin.ok) return forbidden(origin.reason, { "Access-Control-Allow-Origin": "*" });
        try {
          const rl = await rateLimit({
            bucket: "track",
            key: clientIp(request),
            limit: 120,
            windowSec: 60,
            failureMode: "open",
          });
          if (!rl.ok) {
            return new Response(null, {
              status: 204,
              headers: { "Access-Control-Allow-Origin": "*" },
            });
          }
          const raw = await request.json();
          const evt = EventSchema.parse(raw);
          const sb = createClient<Database>(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            {
              global: request.headers.get("authorization")
                ? { headers: { Authorization: request.headers.get("authorization")! } }
                : undefined,
              auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
            },
          );
          let tenant_id: string | null = null;
          if (evt.tenant_slug) {
            const { data } = await sb
              .from("companies")
              .select("id")
              .eq("slug", evt.tenant_slug)
              .eq("is_published", true)
              .maybeSingle();
            tenant_id = data?.id ?? null;
          }
          const country =
            request.headers.get("cf-ipcountry") ??
            request.headers.get("x-vercel-ip-country") ??
            null;
          await sb.from("analytics_events").insert({
            session_id: evt.session_id,
            event_type: evt.event_type,
            path: evt.path ?? null,
            referrer: evt.referrer ?? null,
            utm_source: evt.utm_source ?? null,
            utm_medium: evt.utm_medium ?? null,
            utm_campaign: evt.utm_campaign ?? null,
            tenant_id,
            country,
            user_agent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
            props: (evt.props ?? {}) as never,
          });
          return new Response(null, {
            status: 204,
            headers: { "Access-Control-Allow-Origin": "*" },
          });
        } catch (e) {
          return new Response(JSON.stringify({ error: (e as Error).message }), {
            status: 400,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
          });
        }
      },
    },
  },
});

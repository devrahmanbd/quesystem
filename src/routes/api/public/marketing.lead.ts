import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/rate-limit.server";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  name: z.string().trim().max(120).optional(),
  source: z.string().trim().max(60).optional(),
  page: z.string().trim().max(200).optional(),
  utm_source: z.string().trim().max(120).optional(),
  utm_medium: z.string().trim().max(120).optional(),
  utm_campaign: z.string().trim().max(120).optional(),
  utm_term: z.string().trim().max(120).optional(),
  utm_content: z.string().trim().max(120).optional(),
  referrer: z.string().trim().max(500).optional(),
  consent_marketing: z.boolean().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

const CORS = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  Vary: "Origin",
};

export const Route = createFileRoute("/api/public/marketing/lead")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const origin = checkOrigin(request);
        if (!origin.ok) return forbidden(origin.reason, CORS);
        try {
          const ip = clientIp(request);
          const rl = await rateLimit({
            bucket: "marketing.lead",
            key: ip,
            limit: 10,
            windowSec: 60,
          });
          if (!rl.ok) return tooManyRequests(CORS);
          const data = Body.parse(await request.json());
          const ua = request.headers.get("user-agent") ?? null;
          const sb = createClient<Database>(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );
          const { error } = await sb.from("marketing_leads").insert({
            email: data.email,
            name: data.name ?? null,
            source: data.source ?? "landing",
            page: data.page ?? null,
            utm_source: data.utm_source ?? null,
            utm_medium: data.utm_medium ?? null,
            utm_campaign: data.utm_campaign ?? null,
            utm_term: data.utm_term ?? null,
            utm_content: data.utm_content ?? null,
            referrer: data.referrer ?? null,
            user_agent: ua,
            ip,
            consent_marketing: data.consent_marketing ?? false,
            metadata: data.metadata ?? {},
          });
          if (error) {
            return Response.json({ error: "Could not save" }, { status: 500, headers: CORS });
          }
          return Response.json({ ok: true }, { headers: CORS });
        } catch {
          return Response.json({ error: "Invalid request" }, { status: 400, headers: CORS });
        }
      },
    },
  },
});

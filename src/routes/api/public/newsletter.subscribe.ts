import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createPublicClient } from "@/integrations/supabase/shared-client";

import { rateLimit, clientIp, tooManyRequests } from "@/lib/rate-limit.server";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

const Body = z.object({
  companyId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email().max(255),
  name: z.string().trim().max(120).optional(),
  source: z.string().trim().max(60).optional(),
});

const CORS = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  Vary: "Origin",
};

export const Route = createFileRoute("/api/public/newsletter/subscribe")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const origin = checkOrigin(request);
        if (!origin.ok) return forbidden(origin.reason, CORS);
        try {
          const json = await request.json();
          const data = Body.parse(json);
          
          const rl = await rateLimit({
            bucket: "newsletter.subscribe",
            key: await clientIp(request),
            limit: 8,
            windowSec: 60,
            tier: "ANONYMOUS",
            tenantId: data.companyId,
          });
          if (!rl.ok) return tooManyRequests(CORS, rl.retryAfterSec);

          // Per-email layer (hardening round, 2026-11-27): one address
          // cannot be list-bombed from rotating IPs — 3 subscribes per
          // email+tenant per hour.
          const emailRl = await rateLimit({
            bucket: "newsletter.subscribe.email",
            key: `${data.companyId}|${data.email}`,
            limit: 3,
            windowSec: 3600,
            tier: "ANONYMOUS",
            tenantId: data.companyId,
            failureMode: "closed",
          });
          if (!emailRl.ok) return tooManyRequests(CORS, emailRl.retryAfterSec);

          const sb = createPublicClient();
          const { error } = await sb.from("newsletter_subscribers").insert({
            company_id: data.companyId,
            email: data.email,
            name: data.name ?? null,
            source: data.source ?? "website",
            status: "subscribed",
            confirmed_at: new Date().toISOString(),
          });
          if (error && !/duplicate key|unique/i.test(error.message)) {
            return Response.json({ error: "Could not subscribe" }, { status: 500, headers: CORS });
          }
          return Response.json({ ok: true }, { headers: CORS });
        } catch (e: any) {
          if (e instanceof z.ZodError) {
            return Response.json({ error: "Invalid input" }, { status: 422, headers: CORS });
          }
          return Response.json({ error: "Invalid request" }, { status: 400, headers: CORS });
        }
      },
    },
  },
});

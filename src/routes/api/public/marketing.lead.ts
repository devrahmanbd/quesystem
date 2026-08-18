import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/rate-limit.server";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

const MAX_BODY_BYTES = 32_000;
const CORS = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Request-ID",
  "Access-Control-Max-Age": "600",
  Vary: "Origin",
};

const Body = z
  .object({
    route: z.enum(["sales", "support", "security", "partnership"]),
    name: z.string().trim().min(2).max(120),
    replyAddress: z.string().trim().toLowerCase().email().max(255),
    organization: z.string().trim().max(160).optional().default(""),
    question: z.string().trim().min(20).max(4_000),
    optionalUpdates: z.boolean().default(false),
    website: z.string().trim().max(120).optional().default(""),
    page: z.string().trim().max(200).optional().default("/contact"),
    referrer: z.string().trim().max(500).optional().default(""),
    businessType: z.string().trim().max(60).optional().default(""),
    teamSize: z.string().trim().max(40).optional().default(""),
    timeline: z.string().trim().max(60).optional().default(""),
    utm_source: z.string().trim().max(120).optional(),
    utm_medium: z.string().trim().max(120).optional(),
    utm_campaign: z.string().trim().max(120).optional(),
    utm_term: z.string().trim().max(120).optional(),
    utm_content: z.string().trim().max(120).optional(),
  })
  .strict();

type LeadPayload = z.infer<typeof Body>;

function headers(extra: Record<string, string> = {}) {
  return { ...CORS, ...extra };
}

function requestId(request: Request): string {
  const supplied = request.headers.get("x-request-id")?.trim();
  return supplied && /^[a-zA-Z0-9._:-]{8,100}$/.test(supplied) ? supplied : crypto.randomUUID();
}

function logLead(
  level: "info" | "warn" | "error",
  event: string,
  details: Record<string, unknown>,
) {
  const safe = Object.fromEntries(
    Object.entries(details).filter(([key]) => !/(email|address|name|question|body|ip)/i.test(key)),
  );
  console[level](JSON.stringify({ service: "public-marketing-lead", event, ...safe }));
}

function jsonError(message: string, status: number, id: string, retryAfter?: number) {
  return Response.json(
    { error: message, requestId: id, ...(retryAfter ? { retryAfter } : {}) },
    {
      status,
      headers: headers({
        "Content-Type": "application/json",
        "X-Request-ID": id,
        ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
      }),
    },
  );
}

export const Route = createFileRoute("/api/public/marketing/lead")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: headers() }),
      POST: async ({ request }) => {
        const id = requestId(request);
        const origin = checkOrigin(request);
        if (!origin.ok) {
          logLead("warn", "origin_rejected", { requestId: id, reason: origin.reason });
          return forbidden(origin.reason, headers({ "X-Request-ID": id }));
        }

        const declaredLength = Number(request.headers.get("content-length") ?? "0");
        if (declaredLength > MAX_BODY_BYTES) return jsonError("Request is too large", 413, id);

        try {
          const ip = clientIp(request);
          const rl = await rateLimit({
            bucket: "marketing.lead",
            key: ip,
            limit: 10,
            windowSec: 3600, // 10 leads per IP per hour
            tier: "ANONYMOUS",
            tenantId: "system",
          });
          if (!rl.ok) {
            logLead("warn", "rate_limited", { requestId: id });
            return tooManyRequests(headers({ "X-Request-ID": id }));
          }

          const raw = await request.text();
          if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
            return jsonError("Request is too large", 413, id);
          }
          const data = Body.parse(JSON.parse(raw)) as LeadPayload;

          if (data.website) {
            logLead("info", "honeypot_accepted", { requestId: id, route: data.route });
            return Response.json(
              { ok: true, requestId: id },
              { headers: headers({ "X-Request-ID": id }) },
            );
          }

          const supabaseUrl = process.env.SUPABASE_URL;
          const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
          if (!supabaseUrl || !supabaseKey) {
            logLead("error", "storage_configuration_missing", { requestId: id });
            return jsonError("Lead capture is temporarily unavailable", 503, id);
          }

          const sb = createClient<Database>(supabaseUrl, supabaseKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { error } = await sb.from("marketing_leads").insert({
            email: data.replyAddress,
            name: data.name,
            source: data.route,
            page: data.page,
            utm_source: data.utm_source ?? null,
            utm_medium: data.utm_medium ?? null,
            utm_campaign: data.utm_campaign ?? null,
            utm_term: data.utm_term ?? null,
            utm_content: data.utm_content ?? null,
            referrer: data.referrer || null,
            user_agent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
            ip,
            consent_marketing: data.optionalUpdates,
            metadata: {
              requestId: id,
              organization: data.organization || null,
              question: data.question,
              route: data.route,
              businessType: data.businessType || null,
              teamSize: data.teamSize || null,
              timeline: data.timeline || null,
            },
          });

          if (error) {
            logLead("error", "storage_insert_failed", {
              requestId: id,
              route: data.route,
              code: error.code,
            });
            return jsonError("Lead capture is temporarily unavailable", 503, id);
          }

          logLead("info", "lead_received", { requestId: id, route: data.route });
          return Response.json(
            { ok: true, requestId: id },
            { status: 201, headers: headers({ "X-Request-ID": id }) },
          );
        } catch (error) {
          if (error instanceof z.ZodError) {
            logLead("info", "validation_failed", {
              requestId: id,
              issueCount: error.issues.length,
            });
            return jsonError("Please check the highlighted fields and try again", 422, id);
          }
          logLead("error", "request_failed", { requestId: id });
          return jsonError("Invalid request", 400, id);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";
import { resolveApiV1RateLimit, rateLimit } from "@/lib/rate-limit.server";

const WEBHOOK_KINDS = [
  "generic",
  "zapier",
  "make",
  "n8n",
  "hubspot",
  "salesforce",
  "slack",
] as const;

const BOOKING_EVENTS = [
  "booking.created",
  "booking.confirmed",
  "booking.cancelled",
  "booking.rescheduled",
  "booking.completed",
  "booking.no_show",
  "payment.received",
  "payment.refunded",
  "payment.disputed",
  "customer.created",
  "customer.updated",
] as const;

export const Route = createFileRoute("/api/v1/webhooks")({
  server: {
    handlers: {
      /**
       * GET /api/v1/webhooks
       * Scopes: webhooks:manage
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/webhooks",
          method: "GET",
          requiredScopes: ["webhooks:manage"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/webhooks", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.webhooks.read",
          key: auth.context.keyId,
          limit: rlConfig.limit,
          windowSec: rlConfig.windowSec,
          tier: "API",
          tenantId: auth.context.companyId,
          failureMode: "closed",
        });
        if (!rl.ok) {
          return apiError(429, "Rate limit exceeded", "RATE_LIMITED");
        }

        const { data, error } = await supabaseAdmin
          .from("outbound_webhooks" as never)
          .select("id, url, secret, headers, kind, events, enabled, created_at")
          .eq("company_id" as never, auth.context.companyId)
          .order("created_at" as never, { ascending: false });

        if (error) return apiError(500, "Internal server error");

        // Mask secrets in response
        const masked = ((data ?? []) as unknown as {
          id: string;
          url: string;
          secret: string | null;
          headers: Record<string, string> | null;
          kind: string;
          events: string[];
          enabled: boolean;
          created_at: string;
        }[]).map((w) => ({
          id: w.id,
          url: w.url,
          secret: w.secret ? `${w.secret.slice(0, 8)}…${w.secret.slice(-4)}` : null,
          headers: w.headers ?? {},
          kind: w.kind,
          events: w.events,
          enabled: w.enabled,
          created_at: w.created_at,
        }));

        return apiSuccess({ data: masked });
      },

      /**
       * POST /api/v1/webhooks
       * Scopes: webhooks:manage
       * Body: { url, secret?, kind, events[] }
       */
      POST: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/webhooks",
          method: "POST",
          requiredScopes: ["webhooks:manage"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (stricter for writes)
        const rlConfig = resolveApiV1RateLimit("/api/v1/webhooks", 30, 60);
        const rl = await rateLimit({
          bucket: "api.v1.webhooks.write",
          key: auth.context.keyId,
          limit: rlConfig.limit,
          windowSec: rlConfig.windowSec,
          tier: "API",
          tenantId: auth.context.companyId,
          failureMode: "closed",
        });
        if (!rl.ok) {
          return apiError(429, "Rate limit exceeded", "RATE_LIMITED");
        }

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          url: z.string().url().max(500),
          secret: z.string().min(16).max(256).optional(),
          kind: z.enum(WEBHOOK_KINDS).default("generic"),
          events: z.array(z.string()).min(1).max(50),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        // Validate URL is HTTPS
        const urlObj = new URL(parsed.data.url);
        if (urlObj.protocol !== "https:") {
          return apiError(400, "Webhook URL must use HTTPS", "INVALID_URL");
        }

        // Validate URL is not loopback or private
        const hostname = urlObj.hostname;
        if (
          hostname === "localhost" ||
          hostname.startsWith("127.") ||
          hostname.startsWith("10.") ||
          hostname.startsWith("172.16.") ||
          hostname.startsWith("172.17.") ||
          hostname.startsWith("172.18.") ||
          hostname.startsWith("172.19.") ||
          hostname.startsWith("172.2") ||
          hostname.startsWith("172.3") ||
          hostname.startsWith("192.168.")
        ) {
          return apiError(400, "Webhook URL cannot point to private/loopback addresses", "SSRF_BLOCKED");
        }

        // Generate secret if not provided
        const secret = parsed.data.secret ?? crypto.randomBytes(32).toString("hex");

        // Validate events
        const validEvents = parsed.data.events.filter((e) => BOOKING_EVENTS.includes(e as typeof BOOKING_EVENTS[number]));
        if (validEvents.length === 0) {
          return apiError(400, `Invalid events. Must include at least one of: ${BOOKING_EVENTS.join(", ")}`, "INVALID_EVENTS");
        }

        const { data, error } = await supabaseAdmin
          .from("outbound_webhooks" as never)
          .insert({
            company_id: auth.context.companyId,
            url: parsed.data.url,
            secret,
            headers: {},
            kind: parsed.data.kind,
            events: validEvents,
            enabled: true,
            created_at: new Date().toISOString(),
          } as never)
          .select("id")
          .single();

        if (error) {
          if (error.code === "23505") {
            return apiError(409, "Webhook already exists for this URL", "CONFLICT");
          }
          return apiError(500, "Internal server error");
        }

        return apiSuccess(
          {
            id: (data as unknown as { id: string }).id,
            url: parsed.data.url,
            secret,
            kind: parsed.data.kind,
            events: validEvents,
            enabled: true,
          },
          201,
        );
      },
    },
  },
});

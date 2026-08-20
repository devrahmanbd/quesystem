import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit.server";
import { checkOrigin, corsHeaders, forbidden } from "@/lib/csrf.server";

const MAX_BODY_BYTES = 32 * 1024;
export const trackEventSchema = z
  .object({
    session_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
    event_type: z.enum([
      "page_view",
      "cta_view",
      "cta_click",
      "cta_impression",
      "cta_activation",
      "form_start",
      "form_submit",
      "form_submit_attempt",
      "form_validation_error",
      "form_success",
      "form_error",
      "form_failure",
      "document_discovery",
      // Workspace UX diagnostics emitted by the dashboard shell (hydration
      // motion/contrast/transparency observers and rail-preference helpers).
      // These are non-identifying capability signals, never marketing events.
      "workspace_foundation_ready",
      "workspace_capability_sync",
      "workspace_capability_fallback",
      "workspace_preference_read_failed",
      "workspace_preference_write_failed",
      "workspace_invalid_preference",
      "workspace_preference_changed",
    ]),
    path: z.string().max(512).regex(/^\//).optional(),
    referrer: z.string().max(512).optional(),
    utm_source: z.string().max(120).optional(),
    utm_medium: z.string().max(120).optional(),
    utm_campaign: z.string().max(120).optional(),
  })
  // The client-side analytics emitter sometimes attaches an internal
  // `props` key (component metadata used by the emitter, not telemetry).
  // Strip it rather than rejecting the whole event — a noisy console 400
  // on every page view helps nobody, and the payload otherwise validates.
  .transform((input, ctx) => {
    const { props: _props, ...rest } = input as Record<string, unknown>;
    try {
      return rest;
    } finally {
      void ctx; // keep type inference intact
    }
  })
  .pipe(
    z.object({
      session_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
      event_type: z.enum([
        "page_view",
        "cta_view",
        "cta_click",
        "cta_impression",
        "cta_activation",
        "form_start",
        "form_submit",
        "form_submit_attempt",
        "form_validation_error",
        "form_success",
        "form_error",
        "form_failure",
        "document_discovery",
        "workspace_foundation_ready",
        "workspace_capability_sync",
        "workspace_capability_fallback",
        "workspace_preference_read_failed",
        "workspace_preference_write_failed",
        "workspace_invalid_preference",
        "workspace_preference_changed",
      ]),
      path: z.string().max(512).regex(/^\//).optional(),
      referrer: z.string().max(512).optional(),
      utm_source: z.string().max(120).optional(),
      utm_medium: z.string().max(120).optional(),
      utm_campaign: z.string().max(120).optional(),
    }),
  );

export type SafeTrackEvent = z.infer<typeof trackEventSchema>;

function jsonError(status: number, code: string, headers: Record<string, string>) {
  return new Response(JSON.stringify({ error: code }), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export async function readBoundedJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new Error("body-too-large");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BODY_BYTES) throw new Error("body-too-large");
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function processEvent(request: Request, event: SafeTrackEvent) {
  const sb = createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await sb.from("analytics_events").insert({
    session_id: event.session_id,
    event_type: event.event_type,
    path: event.path ?? null,
    referrer: event.referrer ?? null,
    utm_source: event.utm_source ?? null,
    utm_medium: event.utm_medium ?? null,
    utm_campaign: event.utm_campaign ?? null,
    tenant_id: null,
    country: null,
    user_agent: request.headers.get("user-agent")?.slice(0, 160) ?? null,
    props: {},
  });
  if (error) throw new Error("analytics-write-failed");
}

export const Route = createFileRoute("/api/public/track")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) =>
        new Response(null, { status: 204, headers: corsHeaders(request) }),
      POST: async ({ request }) => {
        const headers = corsHeaders(request);
        const origin = checkOrigin(request);
        if (!origin.ok) return forbidden(origin.reason, headers);

        const rl = await rateLimit({
          bucket: "track",
          key: clientIp(request),
          limit: 120,
          windowSec: 60,
          tier: "ANONYMOUS",
          tenantId: "system",
        });
        if (!rl.ok) return tooManyRequests(headers);

        try {
          const event = trackEventSchema.parse(await readBoundedJson(request));
          await processEvent(request, event);
          return new Response(null, { status: 204, headers });
        } catch (error) {
          const reason = error instanceof Error ? error.message : "unknown";
          const status = reason === "body-too-large" ? 413 : 400;
          console.warn("[public-track] rejected", { status, reason });
          return jsonError(status, status === 413 ? "payload-too-large" : "invalid-event", headers);
        }
      },
    },
  },
});

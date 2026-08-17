// Server-only outbound webhook dispatcher.
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  assertNoRedirect,
  createTimeoutSignal,
  publicOutboundError,
  readResponseTextBounded,
  validateOutboundUrl,
} from "@/lib/server-url-policy";

export type WebhookKind =
  "generic" | "zapier" | "make" | "n8n" | "hubspot" | "salesforce" | "slack";

type WebhookConfig = {
  id: string;
  companyId?: string;
  url: string;
  secret: string | null;
  headers: Record<string, string> | null;
  kind: WebhookKind;
  events: string[];
};

const MAX_REQUEST_BYTES = 256 * 1024;
const MAX_RESPONSE_BYTES = 256 * 1024;
const TIMEOUT_MS = 10_000;
const PROTECTED_HEADERS = new Set([
  "authorization",
  "content-length",
  "content-type",
  "host",
  "user-agent",
  "x-que-delivery",
  "x-que-event",
  "x-que-signature",
  "x-que-timestamp",
]);

function sign(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}

function safeHeaderMap(input: Record<string, string> | null): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    if (!/^[A-Za-z0-9-]{1,64}$/.test(key) || PROTECTED_HEADERS.has(key.toLowerCase())) continue;
    if (typeof value !== "string" || value.length > 2048) continue;
    result[key] = value;
  }
  return result;
}

function shapePayload(kind: WebhookKind, event: string, payload: Record<string, unknown>) {
  switch (kind) {
    case "slack":
      return { text: `*${event}* — ${JSON.stringify(payload).slice(0, 1500)}` };
    case "hubspot":
      return {
        properties: {
          email: payload.customer_email,
          firstname: payload.customer_name,
          phone: payload.customer_phone,
          lifecyclestage: "lead",
          last_booking_event: event,
        },
      };
    case "salesforce":
      return {
        LastName: payload.customer_name ?? "Unknown",
        Email: payload.customer_email,
        Phone: payload.customer_phone,
        LeadSource: "Booking",
        Description: `${event}: ${JSON.stringify(payload).slice(0, 4000)}`,
      };
    default:
      return { event, data: payload, timestamp: new Date().toISOString() };
  }
}

function responseError(error: unknown): string {
  return publicOutboundError(error).message;
}

export async function deliverWebhook(opts: {
  webhook: WebhookConfig;
  event: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; status?: number; body?: string; error?: string; deliveryId?: string }> {
  const { webhook, event, payload } = opts;
  if (!webhook.events.includes(event) && !webhook.events.includes("*")) {
    return { ok: true, status: 0, body: "skipped" };
  }

  const deliveryId = randomUUID();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  try {
    const url = await validateOutboundUrl(webhook.url, "webhook");
    const body = JSON.stringify(shapePayload(webhook.kind, event, payload));
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
      return { ok: false, error: "Outbound integration request exceeds size limit", deliveryId };
    }

    const headers: Record<string, string> = {
      "content-type": "application/json",
      "user-agent": "QUE-Webhook/1.0",
      "x-que-event": event,
      "x-que-delivery": deliveryId,
      "x-que-timestamp": timestamp,
      ...safeHeaderMap(webhook.headers),
    };
    if (webhook.secret) {
      headers["x-que-signature"] =
        `t=${timestamp},v1=${sign(webhook.secret, `${timestamp}.${body}`)}`;
    }

    const response = await fetch(url, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: createTimeoutSignal(TIMEOUT_MS),
    });
    assertNoRedirect(response, "webhook");
    const responseBody = await readResponseTextBounded(response, "webhook", MAX_RESPONSE_BYTES);
    return {
      ok: response.ok,
      status: response.status,
      body: responseBody.slice(0, 4000),
      deliveryId,
    };
  } catch (error) {
    console.warn("[webhook] delivery failed", {
      webhookId: webhook.id,
      companyId: webhook.companyId,
      event,
      deliveryId,
      error: responseError(error),
    });
    return { ok: false, error: responseError(error), deliveryId };
  }
}

/** Find all enabled webhooks for one company and dispatch only that tenant's events. */
export async function fanoutBookingEvent(
  companyId: string,
  event: string,
  payload: Record<string, unknown>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: hooks, error } = await supabaseAdmin
    .from("outbound_webhooks")
    .select("id, company_id, url, secret, headers, kind, events")
    .eq("company_id", companyId)
    .eq("enabled", true);
  if (error) {
    console.error("[webhook] unable to load tenant destinations", {
      companyId,
      error: error.message,
    });
    return { delivered: 0, failed: 0 };
  }

  let delivered = 0;
  let failed = 0;
  for (const h of hooks ?? []) {
    const result = await deliverWebhook({
      webhook: {
        id: h.id,
        companyId: h.company_id,
        url: h.url,
        secret: h.secret,
        headers: (h.headers as Record<string, string>) ?? {},
        kind: (h.kind as WebhookKind) ?? "generic",
        events: h.events as string[],
      },
      event,
      payload,
    });
    if (result.body === "skipped") continue;
    if (result.ok) delivered += 1;
    else failed += 1;
    await supabaseAdmin.from("webhook_deliveries").insert({
      webhook_id: h.id,
      event,
      payload: payload as never,
      status_code: result.status ?? null,
      response_body: result.body ?? null,
      error: result.error ?? null,
      attempts: 1,
      delivered_at: result.ok ? new Date().toISOString() : null,
      next_retry_at: result.ok ? null : new Date(Date.now() + 60_000).toISOString(),
    });
  }
  return { delivered, failed };
}

export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  body: string,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): boolean {
  const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
  if (!parsed) return false;
  const age = Math.abs(nowSeconds - Number(parsed[1]));
  if (!Number.isFinite(age) || age > toleranceSeconds) return false;
  const expected = sign(secret, `${parsed[1]}.${body}`);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(parsed[2]));
}

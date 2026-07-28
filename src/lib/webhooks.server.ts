// Outbound webhook dispatcher (server-only). Supports generic, Zapier/Make/n8n,
// Slack incoming-webhook, HubSpot CRM, Salesforce REST. HMAC-SHA256 signed.
import { createHmac } from "node:crypto";

export type WebhookKind =
  | "generic"
  | "zapier"
  | "make"
  | "n8n"
  | "hubspot"
  | "salesforce"
  | "slack";

function sign(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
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
        Description: `${event}: ${JSON.stringify(payload)}`,
      };
    default:
      return { event, data: payload, timestamp: new Date().toISOString() };
  }
}

export async function deliverWebhook(opts: {
  webhook: {
    id: string;
    url: string;
    secret: string | null;
    headers: Record<string, string> | null;
    kind: WebhookKind;
    events: string[];
  };
  event: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; status?: number; body?: string; error?: string }> {
  const { webhook, event, payload } = opts;
  if (!webhook.events.includes(event) && !webhook.events.includes("*")) {
    return { ok: true, status: 0, body: "skipped" };
  }
  const shaped = shapePayload(webhook.kind, event, payload);
  const body = JSON.stringify(shaped);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": "QueBooking/1.0",
    "x-que-event": event,
    "x-que-delivery": crypto.randomUUID(),
    ...(webhook.headers ?? {}),
  };
  if (webhook.secret) headers["x-que-signature"] = `sha256=${sign(webhook.secret, body)}`;

  try {
    const r = await fetch(webhook.url, { method: "POST", headers, body });
    const text = await r.text().catch(() => "");
    return { ok: r.ok, status: r.status, body: text.slice(0, 4000) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Find all enabled webhooks for a company subscribed to `event` and dispatch. */
export async function fanoutBookingEvent(
  companyId: string,
  event: string,
  payload: Record<string, unknown>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: hooks } = await supabaseAdmin
    .from("outbound_webhooks")
    .select("*")
    .eq("company_id", companyId)
    .eq("enabled", true);
  for (const h of hooks ?? []) {
    if (!(h.events as string[]).includes(event) && !(h.events as string[]).includes("*")) continue;
    const result = await deliverWebhook({
      webhook: {
        id: h.id,
        url: h.url,
        secret: h.secret,
        headers: (h.headers as Record<string, string>) ?? {},
        kind: (h.kind as WebhookKind) ?? "generic",
        events: h.events as string[],
      },
      event,
      payload,
    });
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
}

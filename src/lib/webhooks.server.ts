/**
 * Phase 8 containment boundary. Legacy generic webhooks are retained only as
 * inert compatibility exports; they do not inspect destinations, sign payloads,
 * make network requests, persist delivery data, or schedule retries.
 */

export type WebhookKind =
  | "generic"
  | "zapier"
  | "make"
  | "n8n"
  | "hubspot"
  | "salesforce"
  | "slack";

const RETIRED = "Outbound webhook delivery is not enabled.";

export async function deliverWebhook(): Promise<{
  ok: false;
  status?: number;
  body?: string;
  error: string;
  deliveryId?: string;
}> {
  return { ok: false, error: RETIRED };
}

export async function fanoutBookingEvent(): Promise<{ delivered: 0; failed: 0 }> {
  return { delivered: 0, failed: 0 };
}

export function verifyWebhookSignature(): false {
  return false;
}

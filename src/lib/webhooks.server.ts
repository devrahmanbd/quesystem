/**
 * Phase 8 containment boundary. Legacy generic webhooks are retained only as
 * inert compatibility exports; they do not inspect destinations, sign payloads,
 * make network requests, persist delivery data, or schedule retries.
 */
import { createHmac } from "crypto";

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

export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  body: string,
  sigHeader: string,
): boolean {
  try {
    const expectedSig = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
    const match = sigHeader.match(/v1=([^,]+)/);
    if (!match) return false;
    const age = Math.floor(Date.now() / 1000) - parseInt(timestamp, 10);
    if (age > 300) return false;
    return expectedSig === match[1];
  } catch {
    return false;
  }
}

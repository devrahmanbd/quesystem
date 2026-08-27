/**
 * Phase 8 containment boundary. These legacy customer-webhook compatibility
 * exports never read credentials, construct payloads, contact receivers, write
 * delivery records, queue work, retry, reactivate, test, or replay delivery.
 */

export const WEBHOOK_DELIVERY_CONFIG = {
  MAX_ATTEMPTS: 0,
  BACKOFF_SCHEDULE: [],
  AUTO_DISABLE_THRESHOLD: 0,
  DELIVERY_TIMEOUT_MS: 0,
} as const;

export interface DeliverResult {
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  error: string | null;
}

const RETIRED_RESULT: DeliverResult = {
  ok: false,
  statusCode: null,
  latencyMs: 0,
  error: "Outbound webhook delivery is not enabled.",
};

export function signWebhookPayload(): string {
  return "retired";
}

export async function deliverCustomerWebhook(): Promise<DeliverResult> {
  return RETIRED_RESULT;
}

export async function queueCustomerWebhookDelivery(): Promise<{ deliveryId: "" }> {
  return { deliveryId: "" };
}

export async function reactivateCustomerWebhook(): Promise<void> {
  throw new Error("Outbound webhook delivery is not enabled.");
}

export async function sendTestWebhook(): Promise<DeliverResult> {
  return RETIRED_RESULT;
}

export async function redeliverLastEvent(): Promise<null> {
  return null;
}

export async function getWebhookDeliveryLogs(): Promise<never[]> {
  return [];
}

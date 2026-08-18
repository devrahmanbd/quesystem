/**
 * Phase 23: Outbound Customer Webhooks as a Product.
 *
 * Delivery engine for customer-facing webhook subscriptions:
 * - Signed payloads (t=,v1=)
 * - Exponential backoff retry (5 attempts)
 * - Dead-letter queue
 * - Per-endpoint auto-disable on sustained 5xx
 * - Per-endpoint delivery logs with status codes and latency
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import crypto from "node:crypto";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";

// --- Config ---

export const WEBHOOK_DELIVERY_CONFIG = {
  MAX_ATTEMPTS: 5,
  /** Backoff schedule in seconds: 5min, 10min, 20min, 40min, 80min */
  BACKOFF_SCHEDULE: [300, 600, 1200, 2400, 4800],
  /** Consecutive 5xx failures before auto-disable */
  AUTO_DISABLE_THRESHOLD: 10,
  /** Timeout per delivery in ms */
  DELIVERY_TIMEOUT_MS: 10000,
};

// --- Types ---

export interface DeliverResult {
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  error: string | null;
}

// --- Signing ---

export function signWebhookPayload(secret: string, body: string): string {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const hmac = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return `t=${timestamp},v1=${hmac}`;
}

// --- Delivery ---

export async function deliverCustomerWebhook(params: {
  subscriptionId: string;
  companyId: string;
  url: string;
  secret: string | null;
  event: string;
  payload: Record<string, unknown>;
}): Promise<DeliverResult> {
  const { subscriptionId, companyId, url, secret, event, payload } = params;
  const body = JSON.stringify({
    event,
    data: payload,
    timestamp: new Date().toISOString(),
  });

  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), WEBHOOK_DELIVERY_CONFIG.DELIVERY_TIMEOUT_MS);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "QUE-Webhooks/1.0",
      "X-QUE-Delivery-Attempt": "1",
    };

    if (secret) {
      headers["x-que-signature"] = signWebhookPayload(secret, body);
    }

    const response = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });

    clearTimeout(timeout);
    const latencyMs = Date.now() - startTime;

    const isOk = response.status >= 200 && response.status < 300;

    if (!isOk) {
      void logSecurityEvent(supabaseAdmin, {
        tenantId: companyId,
        event: SECURITY_EVENTS.CUSTOMER_WEBHOOK_DELIVERY_FAILED,
        severity: SECURITY_SEVERITY.WARNING,
        actor: { webhook_id: subscriptionId },
        payload: { url, status: response.status, latencyMs, event },
      });
    }

    return {
      ok: isOk,
      statusCode: response.status,
      latencyMs,
      error: isOk ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    const latencyMs = Date.now() - startTime;
    const errorMsg = error instanceof Error ? error.message : "Unknown error";

    void logSecurityEvent(supabaseAdmin, {
      tenantId: companyId,
      event: SECURITY_EVENTS.CUSTOMER_WEBHOOK_DELIVERY_FAILED,
      severity: SECURITY_SEVERITY.WARNING,
      actor: { webhook_id: subscriptionId },
      payload: { url, error: errorMsg, latencyMs, event },
    });

    return { ok: false, statusCode: null, latencyMs, error: errorMsg };
  }
}

/**
 * Queue a webhook delivery for a customer subscription.
 * Creates the delivery record and schedules retry if needed.
 */
export async function queueCustomerWebhookDelivery(params: {
  subscriptionId: string;
  companyId: string;
  event: string;
  payload: Record<string, unknown>;
}): Promise<{ deliveryId: string }> {
  const { data: subscriptionRows } = await supabaseAdmin
    .from("customer_webhook_subscriptions" as never)
    .select("id, url, secret, kind, events, enabled, consecutive_failures")
    .eq("id" as never, params.subscriptionId)
    .eq("company_id" as never, params.companyId)
    .limit(1);

  if (!subscriptionRows || subscriptionRows.length === 0) {
    throw new Error("Webhook subscription not found");
  }

  const sub = subscriptionRows[0] as {
    id: string;
    url: string;
    secret: string | null;
    kind: string;
    events: string[];
    enabled: boolean;
    consecutive_failures: number;
  };

  // Check if enabled
  if (!sub.enabled || sub.consecutive_failures >= WEBHOOK_DELIVERY_CONFIG.AUTO_DISABLE_THRESHOLD) {
    return { deliveryId: "" };
  }

  // Check if this event is subscribed
  if (!sub.events.includes(params.event)) {
    return { deliveryId: "" };
  }

  // Create delivery record
  const { data: deliveryRows, error } = await supabaseAdmin
    .from("customer_webhook_deliveries" as never)
    .insert({
      subscription_id: params.subscriptionId,
      company_id: params.companyId,
      event: params.event,
      payload: params.payload,
      status: "pending",
      attempts: 0,
      created_at: new Date().toISOString(),
    } as never)
    .select("id");

  if (error) throw error;
  if (!deliveryRows || deliveryRows.length === 0) {
    throw new Error("Failed to create delivery record");
  }

  const deliveryId = (deliveryRows[0] as { id: string }).id;

  // Immediately attempt delivery (async, fire-and-forget from route perspective)
  void performDeliveryWithRetry({
    deliveryId,
    subscriptionId: params.subscriptionId,
    companyId: params.companyId,
    url: sub.url,
    secret: sub.secret,
    event: params.event,
    payload: params.payload,
  });

  return { deliveryId };
}

/**
 * Perform delivery with exponential backoff retry.
 */
async function performDeliveryWithRetry(params: {
  deliveryId: string;
  subscriptionId: string;
  companyId: string;
  url: string;
  secret: string | null;
  event: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  const { deliveryId, subscriptionId, companyId, url, secret, event, payload } = params;

  for (let attempt = 1; attempt <= WEBHOOK_DELIVERY_CONFIG.MAX_ATTEMPTS; attempt++) {
    const result = await deliverCustomerWebhook({
      subscriptionId,
      companyId,
      url,
      secret,
      event,
      payload,
    });

    const updateData: Record<string, unknown> = {
      attempts: attempt,
      status_code: result.statusCode,
      latency_ms: result.latencyMs,
      error: result.error,
    };

    if (result.ok) {
      // Success
      await supabaseAdmin
        .from("customer_webhook_deliveries" as never)
        .update({
          ...updateData,
          status: "delivered",
          delivered_at: new Date().toISOString(),
        } as never)
        .eq("id" as never, deliveryId);

      // Reset consecutive failures on subscription
      await supabaseAdmin
        .from("customer_webhook_subscriptions" as never)
        .update({
          consecutive_failures: 0,
          auto_disabled: false,
          last_delivery_status: "delivered",
          last_delivery_at: new Date().toISOString(),
        } as never)
        .eq("id" as never, subscriptionId);

      return;
    }

    // Failed — check if 5xx
    const is5xx = result.statusCode !== null && result.statusCode >= 500;

    if (is5xx) {
      // Increment consecutive failures
      const { data: subRows } = await supabaseAdmin
        .from("customer_webhook_subscriptions" as never)
        .select("consecutive_failures")
        .eq("id" as never, subscriptionId)
        .limit(1);

      const failures =
        (subRows && subRows.length > 0
          ? ((subRows[0] as { consecutive_failures: number }).consecutive_failures ?? 0)
          : 0) + 1;

      // Auto-disable if threshold reached
      const autoDisabled = failures >= WEBHOOK_DELIVERY_CONFIG.AUTO_DISABLE_THRESHOLD;

      await supabaseAdmin
        .from("customer_webhook_subscriptions" as never)
        .update({
          consecutive_failures: failures,
          auto_disabled: autoDisabled,
          last_delivery_status: "failed",
          last_delivery_at: new Date().toISOString(),
        } as never)
        .eq("id" as never, subscriptionId);

      if (autoDisabled) {
        void logSecurityEvent(supabaseAdmin, {
          tenantId: companyId,
          event: SECURITY_EVENTS.CUSTOMER_WEBHOOK_AUTO_DISABLED,
          severity: SECURITY_SEVERITY.HIGH,
          actor: { webhook_id: subscriptionId },
          payload: { url, consecutiveFailures: failures },
        });
      }
    }

    if (attempt < WEBHOOK_DELIVERY_CONFIG.MAX_ATTEMPTS) {
      // Schedule retry
      const backoffSec = WEBHOOK_DELIVERY_CONFIG.BACKOFF_SCHEDULE[attempt - 1] ?? 4800;
      const nextRetryAt = new Date(Date.now() + backoffSec * 1000).toISOString();

      await supabaseAdmin
        .from("customer_webhook_deliveries" as never)
        .update({
          ...updateData,
          status: "pending",
          next_retry_at: nextRetryAt,
        } as never)
        .eq("id" as never, deliveryId);

      // Wait for backoff (capped at 5s for in-process retry)
      await new Promise((resolve) => setTimeout(resolve, Math.min(backoffSec * 1000, 5000)));
    } else {
      // Exhausted retries — dead letter
      await supabaseAdmin
        .from("customer_webhook_deliveries" as never)
        .update({
          ...updateData,
          status: "dead_lettered",
          dead_lettered_at: new Date().toISOString(),
        } as never)
        .eq("id" as never, deliveryId);

      void logSecurityEvent(supabaseAdmin, {
        tenantId: companyId,
        event: SECURITY_EVENTS.CUSTOMER_WEBHOOK_DEAD_LETTERED,
        severity: SECURITY_SEVERITY.HIGH,
        actor: { webhook_id: subscriptionId },
        payload: { url, event, attempts: attempt },
      });
    }
  }
}

/**
 * Re-enable an auto-disabled webhook subscription (manual reactivation).
 */
export async function reactivateCustomerWebhook(
  subscriptionId: string,
  companyId: string,
): Promise<void> {
  await supabaseAdmin
    .from("customer_webhook_subscriptions" as never)
    .update({
      enabled: true,
      auto_disabled: false,
      consecutive_failures: 0,
      last_delivery_status: null,
    } as never)
    .eq("id" as never, subscriptionId)
    .eq("company_id" as never, companyId);

  void logSecurityEvent(supabaseAdmin, {
    tenantId: companyId,
    event: SECURITY_EVENTS.CUSTOMER_WEBHOOK_REACTIVATED,
    severity: SECURITY_SEVERITY.INFO,
    actor: { webhook_id: subscriptionId },
    payload: { action: "reactivated" },
  });
}

/**
 * Send a test event to a webhook endpoint (simulator).
 */
export async function sendTestWebhook(params: {
  subscriptionId: string;
  companyId: string;
}): Promise<DeliverResult> {
  const { data: subRows } = await supabaseAdmin
    .from("customer_webhook_subscriptions" as never)
    .select("url, secret")
    .eq("id" as never, params.subscriptionId)
    .eq("company_id" as never, params.companyId)
    .limit(1);

  if (!subRows || subRows.length === 0) throw new Error("Webhook subscription not found");

  const sub = subRows[0] as { url: string; secret: string | null };

  const testPayload = {
    event: "test.ping",
    data: { message: "This is a test event from QUE webhook simulator" },
    timestamp: new Date().toISOString(),
  };

  return deliverCustomerWebhook({
    subscriptionId: params.subscriptionId,
    companyId: params.companyId,
    url: sub.url,
    secret: sub.secret,
    event: "test.ping",
    payload: testPayload,
  });
}

/**
 * Re-deliver the last event for a subscription (simulator).
 */
export async function redeliverLastEvent(params: {
  subscriptionId: string;
  companyId: string;
}): Promise<DeliverResult | null> {
  const { data: lastDeliveryRows } = await supabaseAdmin
    .from("customer_webhook_deliveries" as never)
    .select("event, payload")
    .eq("subscription_id" as never, params.subscriptionId)
    .order("created_at" as never, { ascending: false })
    .limit(1);

  if (!lastDeliveryRows || lastDeliveryRows.length === 0) return null;

  const { data: subRows } = await supabaseAdmin
    .from("customer_webhook_subscriptions" as never)
    .select("url, secret")
    .eq("id" as never, params.subscriptionId)
    .eq("company_id" as never, params.companyId)
    .limit(1);

  if (!subRows || subRows.length === 0) return null;

  const sub = subRows[0] as { url: string; secret: string | null };
  const lastDelivery = lastDeliveryRows[0] as { event: string; payload: Record<string, unknown> };

  return deliverCustomerWebhook({
    subscriptionId: params.subscriptionId,
    companyId: params.companyId,
    url: sub.url,
    secret: sub.secret,
    event: lastDelivery.event,
    payload: lastDelivery.payload,
  });
}

/**
 * Get delivery logs for a subscription (for dashboard).
 */
export async function getWebhookDeliveryLogs(params: {
  subscriptionId: string;
  companyId: string;
  limit?: number;
}): Promise<unknown[]> {
  const { data } = await supabaseAdmin
    .from("customer_webhook_deliveries" as never)
    .select("id, event, status, status_code, latency_ms, attempts, error, created_at, delivered_at, dead_lettered_at")
    .eq("subscription_id" as never, params.subscriptionId)
    .order("created_at" as never, { ascending: false })
    .limit(params.limit ?? 50);

  return (data ?? []) as unknown[];
}

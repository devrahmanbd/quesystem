/**
 * @que/sdk — Webhook Signature Verifier
 *
 * Server-side helper to verify inbound webhooks from QUE using
 * the x-que-signature header (t=,v1= scheme).
 *
 * Compatible with Node.js and Deno/Bun.
 */
import crypto from "node:crypto";

export interface WebhookVerifyOptions {
  /** The signing secret for this webhook endpoint */
  secret: string;
  /** Raw request body (string) */
  body: string;
  /** The x-que-signature header value */
  signature: string;
  /** Tolerance in seconds for the timestamp (default: 300 = 5 min) */
  toleranceSec?: number;
}

export interface WebhookVerifyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verify an inbound webhook signature.
 *
 * The signature format is: t=<timestamp>,v1=<hmac-sha256-hex>
 * The HMAC is computed over: `${timestamp}.${body}`
 *
 * @returns { ok: true } if valid, { ok: false, reason } otherwise
 */
export function verifyWebhookSignature(options: WebhookVerifyOptions): WebhookVerifyResult {
  const { secret, body, signature, toleranceSec = 300 } = options;

  // Parse signature format: t=<digits>,v1=<64 hex chars>
  const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
  if (!parsed) {
    return { ok: false, reason: "Invalid signature format. Expected t=<timestamp>,v1=<hmac-hex>" };
  }

  const timestamp = parsed[1];
  const receivedSig = parsed[2];

  // Check timestamp freshness (replay protection)
  const nowSec = Math.floor(Date.now() / 1000);
  const age = Math.abs(nowSec - Number(timestamp));
  if (age > toleranceSec) {
    return {
      ok: false,
      reason: `Signature timestamp is stale (age: ${age}s, tolerance: ${toleranceSec}s)`,
    };
  }

  // Compute expected HMAC
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  // Constant-time comparison
  if (expectedSig.length !== receivedSig.length) {
    return { ok: false, reason: "Signature length mismatch" };
  }

  const isValid = crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(receivedSig));

  if (!isValid) {
    return { ok: false, reason: "Signature mismatch" };
  }

  return { ok: true };
}

/**
 * Convenience wrapper that throws on invalid signature.
 */
export function assertWebhookSignature(options: WebhookVerifyOptions): void {
  const result = verifyWebhookSignature(options);
  if (!result.ok) {
    throw new Error(`Webhook signature verification failed: ${result.reason}`);
  }
}

/**
 * Parse the webhook event from a request (Express-style).
 */
export function parseWebhookEvent(body: string): { event: string; data: unknown } | null {
  try {
    const parsed = JSON.parse(body) as { event?: string; data?: unknown };
    if (parsed.event && typeof parsed.event === "string") {
      return { event: parsed.event, data: parsed.data ?? null };
    }
    return null;
  } catch {
    return null;
  }
}

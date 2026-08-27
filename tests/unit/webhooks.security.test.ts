import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/webhooks.server";

describe("webhook signature contract", () => {
  const secret = "test-secret";
  const timestamp = "1720000000";
  const body = '{"event":"booking.created"}';
  const signature = `t=${timestamp},v1=${createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex")}`;

  it("fails closed even for an otherwise valid signature because webhook delivery is retired", () => {
    expect(verifyWebhookSignature(secret, timestamp, body, signature, 1720000100)).toBe(false);
  });

  it("rejects a replayed signature outside the replay window", () => {
    expect(verifyWebhookSignature(secret, timestamp, body, signature, 1720000401)).toBe(false);
  });

  it("rejects signatures for a different body or secret", () => {
    expect(verifyWebhookSignature(secret, timestamp, "{}", signature, 1720000100)).toBe(false);
    expect(verifyWebhookSignature("wrong-secret", timestamp, body, signature, 1720000100)).toBe(
      false,
    );
  });

  it("rejects malformed, non-hex, and missing signatures", () => {
    expect(verifyWebhookSignature(secret, timestamp, body, "")).toBe(false);
    expect(verifyWebhookSignature(secret, timestamp, body, "sha256=abc")).toBe(false);
    expect(verifyWebhookSignature(secret, timestamp, body, "t=abc,v1=abc")).toBe(false);
  });
});

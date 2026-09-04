import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  WEBHOOK_DELIVERY_CONFIG,
  signWebhookPayload,
  deliverCustomerWebhook,
  queueCustomerWebhookDelivery,
  reactivateCustomerWebhook,
  sendTestWebhook,
  redeliverLastEvent,
  getWebhookDeliveryLogs,
} from "@/lib/customer-webhooks.server";

// Setting up crypto dependencies and mocking payload/secret as requested,
// even though the underlying functionality is now retired.
vi.mock("node:crypto", () => {
  return {
    createHmac: vi.fn(() => ({
      update: vi.fn().mockReturnThis(),
      digest: vi.fn().mockReturnValue("mocked-hash-value"),
    })),
    randomBytes: vi.fn((size) => Buffer.alloc(size, 0)),
  };
});

describe("customer webhooks server", () => {
  const RETIRED_RESULT = {
    ok: false,
    statusCode: null,
    latencyMs: 0,
    error: "Outbound webhook delivery is not enabled.",
  };

  const MOCK_PAYLOAD = { event: "test.event", data: { id: 123 } };
  const MOCK_SECRET = "test_wh_secret_123";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("WEBHOOK_DELIVERY_CONFIG is retired", () => {
    expect(WEBHOOK_DELIVERY_CONFIG).toEqual({
      MAX_ATTEMPTS: 0,
      BACKOFF_SCHEDULE: [],
      AUTO_DISABLE_THRESHOLD: 0,
      DELIVERY_TIMEOUT_MS: 0,
    });
  });

  it("signWebhookPayload returns 'retired' regardless of payload or secret", () => {
    // Calling with arguments to simulate the intended usage before retirement
    // @ts-expect-error - function takes no arguments now, but we are testing it can't be used as before
    expect(signWebhookPayload(MOCK_PAYLOAD, MOCK_SECRET)).toBe("retired");
  });

  it("deliverCustomerWebhook returns RETIRED_RESULT", async () => {
    expect(await deliverCustomerWebhook()).toEqual(RETIRED_RESULT);
  });

  it("queueCustomerWebhookDelivery returns { deliveryId: '' }", async () => {
    expect(await queueCustomerWebhookDelivery()).toEqual({ deliveryId: "" });
  });

  it("reactivateCustomerWebhook rejects with error", async () => {
    await expect(reactivateCustomerWebhook()).rejects.toThrowError(
      "Outbound webhook delivery is not enabled.",
    );
  });

  it("sendTestWebhook returns RETIRED_RESULT", async () => {
    expect(await sendTestWebhook()).toEqual(RETIRED_RESULT);
  });

  it("redeliverLastEvent returns null", async () => {
    expect(await redeliverLastEvent()).toBeNull();
  });

  it("getWebhookDeliveryLogs returns empty array", async () => {
    expect(await getWebhookDeliveryLogs()).toEqual([]);
  });
});

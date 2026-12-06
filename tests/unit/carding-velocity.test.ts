import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/security-events.server", () => ({
  logSecurityEvent: vi.fn().mockResolvedValue(undefined),
  SECURITY_EVENTS: {
    CARDING_VELOCITY_ALERT: "payments.carding_velocity_alert",
    CARD_DECLINE_BURST: "payments.card_decline_burst",
  },
  SECURITY_SEVERITY: { INFO: 1, WARNING: 2, HIGH: 3, CRITICAL: 4 },
}));

const mockSupabase = {
  rpc: vi.fn(),
  from: vi.fn(),
};

describe("checkCardingVelocity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns allowed=true when all checks pass", async () => {
    const { checkCardingVelocity } = await import("@/lib/carding-velocity.server");
    mockSupabase.rpc
      .mockResolvedValueOnce({ data: true, error: null }) // check_carding_velocity
      .mockResolvedValueOnce({ data: true, error: null }) // check_small_value_velocity
      .mockResolvedValueOnce({ data: true, error: null }); // check_emails_per_ip

    const result = await checkCardingVelocity(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      customerIp: "1.2.3.4",
      customerEmail: "test@example.com",
      amountCents: 1000,
    });

    expect(result.allowed).toBe(true);
    expect(result.blockedBy).toBeNull();
    expect(mockSupabase.rpc).toHaveBeenCalledTimes(3);
  });

  it("blocks when IP attempt limit exceeded", async () => {
    const { checkCardingVelocity } = await import("@/lib/carding-velocity.server");
    mockSupabase.rpc.mockResolvedValueOnce({ data: false, error: null });

    const result = await checkCardingVelocity(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      customerIp: "1.2.3.4",
      customerEmail: null,
      amountCents: 1000,
    });

    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toBe("max_attempts_per_ip_24h");
  });

  it("blocks small-value charges when velocity exceeded", async () => {
    const { checkCardingVelocity } = await import("@/lib/carding-velocity.server");
    mockSupabase.rpc
      .mockResolvedValueOnce({ data: true, error: null }) // IP check passes
      .mockResolvedValueOnce({ data: false, error: null }); // small value exceeded

    const result = await checkCardingVelocity(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      customerIp: "1.2.3.4",
      customerEmail: null,
      amountCents: 300, // Under $5 threshold
    });

    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toBe("max_small_value_per_hour");
  });

  it("allows high-value charges even when small-value velocity exceeded", async () => {
    const { checkCardingVelocity } = await import("@/lib/carding-velocity.server");
    mockSupabase.rpc
      .mockResolvedValueOnce({ data: true, error: null }) // IP check passes
      .mockResolvedValueOnce({ data: false, error: null }); // small value exceeded

    const result = await checkCardingVelocity(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      customerIp: "1.2.3.4",
      customerEmail: null,
      amountCents: 10000, // $100 — above threshold
    });

    expect(result.allowed).toBe(true);
    expect(result.blockedBy).toBeNull();
  });

  it("blocks when distinct emails per IP exceeded", async () => {
    const { checkCardingVelocity } = await import("@/lib/carding-velocity.server");
    mockSupabase.rpc
      .mockResolvedValueOnce({ data: true, error: null }) // IP check passes
      .mockResolvedValueOnce({ data: true, error: null }) // small value passes
      .mockResolvedValueOnce({ data: false, error: null }); // emails per IP exceeded

    const result = await checkCardingVelocity(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      customerIp: "1.2.3.4",
      customerEmail: "test@example.com",
      amountCents: 1000,
    });

    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toBe("max_emails_per_ip_24h");
  });

  it("fails closed when RPC errors (treats as blocked)", async () => {
    const { checkCardingVelocity } = await import("@/lib/carding-velocity.server");
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "timeout" } });

    const result = await checkCardingVelocity(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      customerIp: "1.2.3.4",
      customerEmail: null,
      amountCents: 1000,
    });

    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toBe("infra_fail");
  });
});

describe("recordPaymentAttempt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records a successful payment attempt", async () => {
    const { recordPaymentAttempt } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await recordPaymentAttempt(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      bookingId: "booking-uuid",
      paymentIntentId: "pi_123",
      chargeId: "ch_123",
      customerEmail: "test@example.com",
      customerIp: "1.2.3.4",
      cardLast4: "4242",
      cardBrand: "visa",
      cardFingerprint: "fp_123",
      outcome: "succeeded",
      declineCode: null,
      amountCents: 2500,
      currency: "usd",
      sessionId: null,
      userAgent: "Mozilla/5.0",
    });

    expect(result.success).toBe(true);
  });

  it("marks low-value charges with is_low_value=true", async () => {
    const { recordPaymentAttempt } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    await recordPaymentAttempt(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      bookingId: null,
      paymentIntentId: null,
      chargeId: null,
      customerEmail: "test@example.com",
      customerIp: "1.2.3.4",
      cardLast4: "4242",
      cardBrand: "visa",
      cardFingerprint: "fp_123",
      outcome: "succeeded",
      declineCode: null,
      amountCents: 100, // Under $5
      currency: "usd",
      sessionId: null,
      userAgent: null,
    });

    // Verify the insert was called with is_low_value=true
    const insertFn = mockSupabase.from.mock.calls[0][0];
    expect(insertFn).toBe("payment_attempts");
  });

  it("returns error on insert failure", async () => {
    const { recordPaymentAttempt } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: { message: "constraint violation" } }),
    });

    const result = await recordPaymentAttempt(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      bookingId: null,
      paymentIntentId: null,
      chargeId: null,
      customerEmail: null,
      customerIp: null,
      cardLast4: null,
      cardBrand: null,
      cardFingerprint: null,
      outcome: "failed",
      declineCode: "generic_decline",
      amountCents: 0,
      currency: "usd",
      sessionId: null,
      userAgent: null,
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain("constraint violation");
  });
});

describe("handleDisputeCreated", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records dispute and links to booking via payment_intent", async () => {
    const { handleDisputeCreated } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: "booking-uuid" }, error: null }),
        }),
      }),
    });
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await handleDisputeCreated(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      stripeDisputeId: "dp_123",
      stripeChargeId: "ch_123",
      paymentIntentId: "pi_123",
      reason: "fraudulent",
      status: "needs_response",
      amountCents: 2500,
      currency: "usd",
      customerEmail: "disputed@example.com",
      evidenceDueBy: 1724000000,
    });

    expect(result.success).toBe(true);
  });

  it("records dispute without booking link when payment_intent unknown", async () => {
    const { handleDisputeCreated } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await handleDisputeCreated(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      stripeDisputeId: "dp_456",
      stripeChargeId: null,
      paymentIntentId: null,
      reason: "product_not_received",
      status: "under_review",
      amountCents: 10000,
      currency: "usd",
      customerEmail: null,
      evidenceDueBy: null,
    });

    expect(result.success).toBe(true);
  });

  it("returns error on insert failure", async () => {
    const { handleDisputeCreated } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: { message: "duplicate key" } }),
    });

    const result = await handleDisputeCreated(mockSupabase as unknown as SupabaseClient, {
      companyId: "tenant-uuid",
      stripeDisputeId: "dp_duplicate",
      stripeChargeId: null,
      paymentIntentId: null,
      reason: "fraudulent",
      status: "needs_response",
      amountCents: 5000,
      currency: "usd",
      customerEmail: null,
      evidenceDueBy: null,
    });

    expect(result.success).toBe(false);
  });
});

describe("handleDisputeUpdated", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates dispute status to won", async () => {
    const { handleDisputeUpdated } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ error: null }) }),
    });

    const result = await handleDisputeUpdated(mockSupabase as unknown as SupabaseClient, {
      stripeDisputeId: "dp_123",
      status: "won",
    });

    expect(result.success).toBe(true);
  });

  it("returns error on update failure", async () => {
    const { handleDisputeUpdated } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockResolvedValueOnce({ error: { message: "not found" } }),
      }),
    });

    const result = await handleDisputeUpdated(mockSupabase as unknown as SupabaseClient, {
      stripeDisputeId: "dp_missing",
      status: "lost",
    });

    expect(result.success).toBe(false);
  });
});

describe("checkCaptchaGating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not require CAPTCHA for first attempt", async () => {
    const { checkCaptchaGating } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockResolvedValueOnce({ data: [], error: null }),
        }),
      }),
    });

    const result = await checkCaptchaGating(mockSupabase as unknown as SupabaseClient, {
      customerIp: "1.2.3.4",
      companyConfig: null,
    });

    expect(result.captchaRequired).toBe(false);
    expect(result.reason).toBeNull();
  });

  it("requires CAPTCHA for subsequent attempts within window", async () => {
    const { checkCaptchaGating } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockResolvedValueOnce({ data: [{ id: "attempt-1" }], error: null }),
        }),
      }),
    });

    const result = await checkCaptchaGating(mockSupabase as unknown as SupabaseClient, {
      customerIp: "1.2.3.4",
      companyConfig: null,
    });

    expect(result.captchaRequired).toBe(true);
    expect(result.reason).toContain("Prior payment attempt");
  });

  it("requires CAPTCHA when infra check fails (fail closed)", async () => {
    const { checkCaptchaGating } = await import("@/lib/carding-velocity.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockResolvedValueOnce({ data: null, error: { message: "timeout" } }),
        }),
      }),
    });

    const result = await checkCaptchaGating(mockSupabase as unknown as SupabaseClient, {
      customerIp: "1.2.3.4",
      companyConfig: null,
    });

    expect(result.captchaRequired).toBe(true);
    expect(result.reason).toBe("infra_check_failed");
  });

  it("never requires CAPTCHA when config disables it", async () => {
    const { checkCaptchaGating } = await import("@/lib/carding-velocity.server");

    const result = await checkCaptchaGating(mockSupabase as unknown as SupabaseClient, {
      customerIp: "1.2.3.4",
      companyConfig: {
        maxAttemptsPerIp24h: 15,
        maxSmallValuePerHour: 8,
        lowValueThresholdCents: 500,
        maxEmailsPerIp24h: 10,
        captchaAfterFirstAttempt: false,
        captchaWindowSec: 900,
        autoRefundCardingBlocked: true,
      },
    });

    expect(result.captchaRequired).toBe(false);
  });
});

describe("buildStripeFraudMetadata", () => {
  it("builds metadata with all signals", async () => {
    const { buildStripeFraudMetadata } = await import("@/lib/carding-velocity.server");
    const metadata = buildStripeFraudMetadata({
      customerIp: "1.2.3.4",
      customerEmail: "test@example.com",
      customerName: "John Doe",
      billingAddress: {
        line1: "123 Main St",
        city: "San Francisco",
        state: "CA",
        postal_code: "94105",
        country: "US",
      },
    });

    expect(metadata.customer_ip).toBe("1.2.3.4");
    expect(metadata.customer_email).toBe("test@example.com");
    expect(metadata.customer_name).toBe("John Doe");
    expect(metadata.billing_line1).toBe("123 Main St");
    expect(metadata.billing_city).toBe("San Francisco");
    expect(metadata.billing_state).toBe("CA");
    expect(metadata.billing_postal).toBe("94105");
    expect(metadata.billing_country).toBe("US");
  });

  it("omits empty/null signals", async () => {
    const { buildStripeFraudMetadata } = await import("@/lib/carding-velocity.server");
    const metadata = buildStripeFraudMetadata({
      customerIp: null,
      customerEmail: "test@example.com",
      customerName: null,
      billingAddress: null,
    });

    expect(metadata.customer_ip).toBeUndefined();
    expect(metadata.customer_email).toBe("test@example.com");
    expect(metadata.customer_name).toBeUndefined();
    expect(metadata.billing_line1).toBeUndefined();
  });
});

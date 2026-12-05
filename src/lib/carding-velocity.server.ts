/**
 * Phase 16: Carding and Payment Fraud Defense
 *
 * Server-side velocity rules to detect and block card-testing attacks:
 *   1. Max N card charge attempts per IP per 24h (default 15)
 *   2. Max M small-value charges per tenant per hour (default 8, threshold <$5.00)
 *   3. Max K distinct customer emails per IP per 24h (default 10)
 *   4. CAPTCHA gating: first attempt unrestricted, subsequent within rolling
 *      window require a passed challenge (verified server-side)
 *   5. Auto-refund flagging for blocked carding attempts
 *   6. Dispute webhook handlers: charge.dispute.created / .updated / .closed
 *
 * All writes go to `payment_attempts` and `payment_disputes` tables (RLS:
 * service_role only). No RLS for anon/authenticated.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "@/lib/security-events.server";

export interface PaymentAttemptRecord {
  id: string;
  company_id: string;
  booking_id: string | null;
  payment_intent_id: string | null;
  charge_id: string | null;
  customer_email: string | null;
  customer_ip: string | null;
  card_last4: string | null;
  card_brand: string | null;
  card_fingerprint: string | null;
  outcome:
    | "succeeded"
    | "failed"
    | "declined"
    | "generic_decline"
    | "expired_card"
    | "carding_velocity_blocked";
  decline_code: string | null;
  amount_cents: number;
  currency: string;
  is_low_value: boolean;
  session_id: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface DisputeRecord {
  id: string;
  company_id: string;
  booking_id: string | null;
  stripe_dispute_id: string;
  stripe_charge_id: string | null;
  payment_intent_id: string | null;
  reason: string | null;
  status: string;
  amount_cents: number;
  currency: string;
  customer_email: string | null;
  evidence_due_by: string | null;
  created_at: string;
}

export interface CardingVelocityCheckResult {
  allowed: boolean;
  blockedBy: string | null;
  details: Record<string, unknown>;
}

export interface CardingConfig {
  maxAttemptsPerIp24h: number;
  maxSmallValuePerHour: number;
  lowValueThresholdCents: number;
  maxEmailsPerIp24h: number;
  captchaAfterFirstAttempt: boolean;
  captchaWindowSec: number;
  autoRefundCardingBlocked: boolean;
}

const DEFAULT_CONFIG: CardingConfig = {
  maxAttemptsPerIp24h: 15,
  maxSmallValuePerHour: 8,
  lowValueThresholdCents: 500,
  maxEmailsPerIp24h: 10,
  captchaAfterFirstAttempt: true,
  captchaWindowSec: 900,
  autoRefundCardingBlocked: true,
};

// ── Velocity checks ──

/**
 * Check all carding velocity rules for a payment attempt.
 * Fails closed: if infra is unavailable, block the attempt.
 */
export async function checkCardingVelocity(
  supabase: SupabaseClient,
  opts: {
    companyId: string;
    customerIp: string | null;
    customerEmail: string | null;
    amountCents: number;
  },
): Promise<CardingVelocityCheckResult> {
  const { companyId, customerIp, customerEmail, amountCents } = opts;
  const ip = customerIp ?? "unknown";

  // 1. Max attempts per IP per 24h
  const { data: ipAllowed, error: ipErr } = await (supabase as any).rpc("check_carding_velocity", {
    _customer_ip: ip,
    _window_24h: 86400,
  });
  if (ipErr) {
    // Fail closed
    await logSecurityEvent(supabase, {
      tenantId: companyId,
      event: SECURITY_EVENTS.CARDING_VELOCITY_ALERT,
      severity: SECURITY_SEVERITY.HIGH,
      ip,
      payload: { error: ipErr.message, failClosed: true },
    }).catch(() => {});
    return { allowed: false, blockedBy: "infra_fail", details: { error: ipErr.message } };
  }
  if (!ipAllowed) {
    return {
      allowed: false,
      blockedBy: "max_attempts_per_ip_24h",
      details: { ip, rule: "max_attempts_per_ip_24h" },
    };
  }

  // 2. Low-value charge velocity per tenant per hour
  const { data: smallValueAllowed, error: svErr } = await (supabase as any).rpc(
    "check_small_value_velocity",
    { _company_id: companyId, _window_hours: 1 },
  );
  if (svErr) {
    return { allowed: false, blockedBy: "infra_fail", details: { error: svErr.message } };
  }
  if (!smallValueAllowed && amountCents <= DEFAULT_CONFIG.lowValueThresholdCents) {
    return {
      allowed: false,
      blockedBy: "max_small_value_per_hour",
      details: { companyId, amountCents, rule: "max_small_value_per_hour" },
    };
  }

  // 3. Distinct emails per IP per 24h
  if (customerEmail) {
    const { data: emailAllowed, error: emErr } = await (supabase as any).rpc(
      "check_emails_per_ip",
      { _customer_ip: ip, _window_24h: 86400 },
    );
    if (emErr) {
      return { allowed: false, blockedBy: "infra_fail", details: { error: emErr.message } };
    }
    if (!emailAllowed) {
      return {
        allowed: false,
        blockedBy: "max_emails_per_ip_24h",
        details: { ip, email: customerEmail, rule: "max_emails_per_ip_24h" },
      };
    }
  }

  return { allowed: true, blockedBy: null, details: {} };
}

// ── Record payment attempt ──

export async function recordPaymentAttempt(
  supabase: SupabaseClient,
  opts: {
    companyId: string;
    bookingId: string | null;
    paymentIntentId: string | null;
    chargeId: string | null;
    customerEmail: string | null;
    customerIp: string | null;
    cardLast4: string | null;
    cardBrand: string | null;
    cardFingerprint: string | null;
    outcome: PaymentAttemptRecord["outcome"];
    declineCode: string | null;
    amountCents: number;
    currency?: string;
    sessionId: string | null;
    userAgent: string | null;
  },
): Promise<{ success: boolean; error?: string }> {
  const {
    companyId,
    bookingId,
    paymentIntentId,
    chargeId,
    customerEmail,
    customerIp,
    cardLast4,
    cardBrand,
    cardFingerprint,
    outcome,
    declineCode,
    amountCents,
    currency = "usd",
    sessionId,
    userAgent,
  } = opts;

  const isLowValue = amountCents <= DEFAULT_CONFIG.lowValueThresholdCents;

  const { error } = await (supabase as any).from("payment_attempts").insert({
    company_id: companyId,
    booking_id: bookingId,
    payment_intent_id: paymentIntentId,
    charge_id: chargeId,
    customer_email: customerEmail ?? null,
    customer_ip: customerIp ?? null,
    card_last4: cardLast4 ?? null,
    card_brand: cardBrand ?? null,
    card_fingerprint: cardFingerprint ?? null,
    outcome,
    decline_code: declineCode ?? null,
    amount_cents: amountCents,
    currency,
    is_low_value: isLowValue,
    session_id: sessionId ?? null,
    user_agent: userAgent ?? null,
  });

  if (error) {
    console.error("[carding-velocity] recordPaymentAttempt failed:", error.message);
    return { success: false, error: error.message };
  }

  // Log security events for notable outcomes
  if (outcome === "carding_velocity_blocked") {
    logSecurityEvent(supabase, {
      tenantId: companyId,
      event: SECURITY_EVENTS.CARDING_VELOCITY_ALERT,
      severity: SECURITY_SEVERITY.HIGH,
      ip: customerIp ?? null,
      payload: { amountCents, email: customerEmail, cardLast4, declineCode },
    }).catch(() => {});
  }

  if (isLowValue && outcome === "succeeded") {
    logSecurityEvent(supabase, {
      tenantId: companyId,
      event: SECURITY_EVENTS.CARDING_VELOCITY_ALERT,
      severity: SECURITY_SEVERITY.WARNING,
      ip: customerIp ?? null,
      payload: { amountCents, email: customerEmail, note: "low_value_succeeded" },
    }).catch(() => {});
  }

  if (outcome === "generic_decline") {
    logSecurityEvent(supabase, {
      tenantId: companyId,
      event: SECURITY_EVENTS.CARD_DECLINE_BURST,
      severity: SECURITY_SEVERITY.WARNING,
      ip: customerIp ?? null,
      payload: { amountCents, email: customerEmail, declineCode },
    }).catch(() => {});
  }

  return { success: true };
}

// ── Dispute webhook handlers ──

export interface StripeDisputeWebhookPayload {
  id: string;
  charge?: string;
  payment_intent?: string;
  reason: string;
  status: string;
  amount: number;
  currency: string;
  payment_intent_details?: {
    charge?: { billing_details?: { email?: string } };
  };
  created: number;
}

/**
 * Handle charge.dispute.created webhook.
 * Records the dispute against the booking (if linked via payment_intent).
 */
export async function handleDisputeCreated(
  supabase: SupabaseClient,
  opts: {
    companyId: string;
    stripeDisputeId: string;
    stripeChargeId: string | null;
    paymentIntentId: string | null;
    reason: string;
    status: string;
    amountCents: number;
    currency: string;
    customerEmail: string | null;
    evidenceDueBy: number | null;
  },
): Promise<{ success: boolean; error?: string }> {
  const {
    companyId,
    stripeDisputeId,
    stripeChargeId,
    paymentIntentId,
    reason,
    status,
    amountCents,
    currency,
    customerEmail,
    evidenceDueBy,
  } = opts;

  // Find booking by payment_intent_id
  let bookingId: string | null = null;
  if (paymentIntentId) {
    const { data: booking } = await (supabase as any)
      .from("bookings")
      .select("id")
      .eq("stripe_payment_intent", paymentIntentId)
      .maybeSingle();
    bookingId = booking?.id ?? null;
  }

  const { error } = await (supabase as any).from("payment_disputes").insert({
    company_id: companyId,
    booking_id: bookingId,
    stripe_dispute_id: stripeDisputeId,
    stripe_charge_id: stripeChargeId ?? null,
    payment_intent_id: paymentIntentId ?? null,
    reason,
    status,
    amount_cents: amountCents,
    currency,
    customer_email: customerEmail ?? null,
    evidence_due_by: evidenceDueBy ? new Date(evidenceDueBy * 1000).toISOString() : null,
  });

  if (error) {
    console.error("[carding-velocity] dispute created failed:", error.message);
    return { success: false, error: error.message };
  }

  // Log security event
  logSecurityEvent(supabase, {
    tenantId: companyId,
    event: SECURITY_EVENTS.CARDING_VELOCITY_ALERT,
    severity: SECURITY_SEVERITY.HIGH,
    payload: { disputeId: stripeDisputeId, reason, amountCents, bookingId },
  }).catch(() => {});

  return { success: true };
}

/**
 * Handle charge.dispute.updated or charge.dispute.closed webhook.
 */
export async function handleDisputeUpdated(
  supabase: SupabaseClient,
  opts: {
    stripeDisputeId: string;
    status: string;
  },
): Promise<{ success: boolean; error?: string }> {
  const { stripeDisputeId, status } = opts;

  const { error } = await (supabase as any)
    .from("payment_disputes")
    .update({
      status,
      resolved_at:
        status === "won" || status === "lost" || status === "warning_closed"
          ? new Date().toISOString()
          : null,
      resolution: status === "won" ? "merchant_won" : status === "lost" ? "customer_won" : null,
    })
    .eq("stripe_dispute_id", stripeDisputeId);

  if (error) {
    console.error("[carding-velocity] dispute update failed:", error.message);
    return { success: false, error: error.message };
  }

  return { success: true };
}

// ── Fraud signal helpers for Stripe PaymentIntent creation ──

/**
 * Build the fraud signal metadata object for Stripe PaymentIntent creation.
 * Stripe's ML models use these signals for automatic card-testing controls.
 */
export function buildStripeFraudMetadata(opts: {
  customerIp?: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
  billingAddress?: {
    line1?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
  } | null;
}): Record<string, string> {
  const metadata: Record<string, string> = {};
  if (opts.customerIp) metadata.customer_ip = opts.customerIp;
  if (opts.customerEmail) metadata.customer_email = opts.customerEmail;
  if (opts.customerName) metadata.customer_name = opts.customerName;
  if (opts.billingAddress?.line1) metadata.billing_line1 = opts.billingAddress.line1;
  if (opts.billingAddress?.city) metadata.billing_city = opts.billingAddress.city;
  if (opts.billingAddress?.state) metadata.billing_state = opts.billingAddress.state;
  if (opts.billingAddress?.postal_code) metadata.billing_postal = opts.billingAddress.postal_code;
  if (opts.billingAddress?.country) metadata.billing_country = opts.billingAddress.country;
  return metadata;
}

// ── CAPTCHA gating ──

export interface CaptchaGatingResult {
  captchaRequired: boolean;
  reason: string | null;
}

/**
 * Determine if a CAPTCHA challenge is required for this payment attempt.
 * First attempt from an IP is unrestricted. Subsequent attempts within
 * the rolling window require a passed challenge.
 */
export async function checkCaptchaGating(
  supabase: SupabaseClient,
  opts: {
    customerIp: string;
    companyConfig?: CardingConfig | null;
  },
): Promise<CaptchaGatingResult> {
  const { customerIp, companyConfig } = opts;
  const config = companyConfig ?? DEFAULT_CONFIG;

  if (!config.captchaAfterFirstAttempt) {
    return { captchaRequired: false, reason: null };
  }

  // Count recent payment attempts from this IP
  const { data: recentAttempts, error } = await (supabase as any)
    .from("payment_attempts")
    .select("id")
    .eq("customer_ip", customerIp)
    .gte("created_at", new Date(Date.now() - config.captchaWindowSec * 1000).toISOString());

  if (error) {
    // Fail closed: require CAPTCHA if we can't verify
    return { captchaRequired: true, reason: "infra_check_failed" };
  }

  const count = (recentAttempts ?? []).length;
  if (count === 0) {
    return { captchaRequired: false, reason: null };
  }

  return {
    captchaRequired: true,
    reason: `Prior payment attempt from this IP within ${config.captchaWindowSec}s window`,
  };
}

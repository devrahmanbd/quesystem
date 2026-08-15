/**
 * QUE Phase 15 — SMS gateway slot contract.
 *
 * SMS_GATEWAY_CONTRACT_VERSION 1.0.0 — single source of truth for the SMS
 * vocabulary. SMS travels through the same carrier-slot pattern as voice:
 * every sender is an adapter behind one interface, so the existing Twilio
 * and Ultramsg adapters keep working unchanged while a future self-hosted
 * SMSC adapter (Kannel/Jasmin class) can be registered with zero product
 * code changes.
 *
 * Honest posture on lock-in: A2P messaging fundamentally requires a
 * registered sender, whether that registry lives at Twilio, a local
 * carrier, or the operator's own SMSC. QUE never embeds a vendor import
 * path in product code — it imports THIS module, which resolves the
 * configured adapter. Unconfigured, SMS degrades to the in-app and email
 * channels; nothing queues up and nothing fails open.
 */

export const SMS_GATEWAY_CONTRACT_VERSION = "1.0.0" as const;

export type SmsChannelId = "sms" | "whatsapp";

export type SmsSendStatus = "sent" | "failed" | "suppressed" | "unsupported";

export type SmsErrorReason =
  | "no_gateway_configured"
  | "invalid_e164"
  | "gateway_unreachable"
  | "carrier_rejected"
  | "rate_limited"
  | "consent_missing"
  | "duplicate_idempotency";

export class SmsGatewayError extends Error {
  readonly reason: SmsErrorReason;
  readonly isRetryable: boolean;
  constructor(reason: SmsErrorReason, message: string, opts?: { cause?: unknown }) {
    super(message, opts);
    this.name = "SmsGatewayError";
    this.reason = reason;
    this.isRetryable =
      reason === "gateway_unreachable" ||
      reason === "carrier_rejected" ||
      reason === "rate_limited";
  }
}

export interface SmsRecipient {
  /** Canonical E.164 string (validated by normalizeE164 upstream). */
  e164: string;
  channel: SmsChannelId;
}

export interface SmsDeliveryReport {
  status: SmsSendStatus;
  /** Provider-assigned external message id, when the gateway returns one. */
  externalId?: string;
  error?: string;
}

/**
 * One SMS gateway adapter. The Twilio/Ultramsg senders already in
 * `notifications.server.ts` are wrapped as adapters at the orchestration
 * boundary (`resolveSmsGateway`), not inlined here, keeping this contract
 * vendor-free.
 */
export interface SmsGatewayAdapter {
  readonly id: string;
  readonly name: string;
  readonly channel: SmsChannelId;
  /** True when credentials are configured for this adapter. */
  isAvailable(companyId: string): boolean;
  /** Send one message. MUST not throw for deliverable payloads — it reports
   *  failures through the returned report so orchestration can log, retry,
   *  and fan out honestly. */
  send(params: {
    to: SmsRecipient;
    from?: string;
    body: string;
    idempotencyKey: string;
  }): Promise<SmsDeliveryReport>;
}

/**
 * Resolve which gateway adapter serves a channel for a company. Returns
 * `null` when nothing is configured — the orchestration layer then falls
 * through to email/in-app rather than erroring.
 *
 * Resolution order (configurable per company via company settings in a
 * later row; today provider-first, then fallback):
 *   1. sms    → twilio if company_secrets.twilio_account_sid present
 *   2. whatsapp → ultramsg if company_secrets.ultramsg_instance_id present
 *   3. sms    → ultramsg (whatsapp numbers can receive sms on some carriers)
 */
export function selectSmsAdapter(params: {
  channel: SmsChannelId;
  secrets: {
    twilio_account_sid?: string | null;
    ultramsg_instance_id?: string | null;
  };
}): "twilio" | "ultramsg" | null {
  const s = params.secrets ?? {};
  if (params.channel === "sms") {
    if (s.twilio_account_sid) return "twilio";
    if (s.ultramsg_instance_id) return "ultramsg";
    return null;
  }
  if (s.ultramsg_instance_id) return "ultramsg";
  return null;
}

/** Inbound-consent check: a reminder SMS only goes out when the company
 *  has SMS enabled AND the contact has consent. Consent is the only honest
 *  answer to A2P 10DLC compliance. */
export function checkSmsConsent(params: {
  companySmsEnabled: boolean | null | undefined;
  contactConsent: boolean | null | undefined;
}): { allowed: boolean; reason?: SmsErrorReason } {
  if (!params.companySmsEnabled) return { allowed: false, reason: "no_gateway_configured" };
  if (!params.contactConsent) return { allowed: false, reason: "consent_missing" };
  return { allowed: true };
}

/** Template variable set shared with the existing notification_templates
 *  column grammar (`{{variable}}`). Kept closed and explicit so a template
 *  can never reference undefined data at render time. */
export const SMS_TEMPLATE_VARIABLES = [
  "customer_name",
  "company_name",
  "service_name",
  "staff_name",
  "scheduled_at_local",
  "scheduled_at_iso",
  "cancel_url",
  "notes",
] as const;

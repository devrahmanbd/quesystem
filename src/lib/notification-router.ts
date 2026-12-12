/**
 * QUE notification router — provider-independent channel adapters.
 *
 * NOTIFICATION_ROUTER_CONTRACT_VERSION 1.0.0.
 *
 * Every outbound notification (customer reminder/confirmation, business
 * alert) goes through ONE adapter interface, so connecting a new provider
 * is a small, isolated change:
 *
 *   1. Write one adapter object implementing `NotificationAdapter`
 *      (id, channel, isConfigured(ctx), send(message, ctx)) — raw fetch,
 *      no vendor SDK in product code. `send` reports through its return
 *      value; it may throw for provider/transport failures, which the
 *      router maps to a retryable `failed` report.
 *   2. Register it: `registerNotificationAdapter(adapter)` (built-ins are
 *      registered in `notification-adapters.server.ts`).
 *   3. Put its credentials in the adapter context (`NotificationContext`)
 *      at the call site / secret loader. Nothing else changes: planner,
 *      dispatch retry/audit, templates and consent are provider-blind.
 *
 * Off switch (owner decision 2026-12-12): every channel is OFF by default.
 * Credential presence alone NEVER enables a send. The platform operator
 * must explicitly set the channel's enable key (platform_settings, env
 * fallback) to "true"/"1"/"yes"/"on":
 *
 *   email    -> NOTIFY_EMAIL_PROVIDER_ENABLED
 *   sms      -> NOTIFY_SMS_PROVIDER_ENABLED
 *   whatsapp -> NOTIFY_WHATSAPP_PROVIDER_ENABLED
 *   telegram -> NOTIFY_TELEGRAM_PROVIDER_ENABLED
 *   discord  -> NOTIFY_DISCORD_PROVIDER_ENABLED
 *
 * This is independent of (and in addition to) the per-company
 * `companies.notify_*_enabled` preference: both layers must allow a send.
 * A disabled or unconfigured channel makes ZERO network calls and reports
 * `suppressed` (terminal — dispatch must not retry it), with a clear
 * reason: `provider_disabled:<channel>` or
 * `provider_not_configured:<channel>`. Only `failed` reports (provider /
 * transport errors) drive the dispatch retry/backoff loop.
 *
 * This module is pure (no I/O, no env reads) so the contract is unit
 * testable; the server-side registry + enable check live in
 * `notification-adapters.server.ts`.
 */

export const NOTIFICATION_ROUTER_CONTRACT_VERSION = "1.0.0" as const;

export type NotificationChannel = "email" | "sms" | "whatsapp" | "telegram" | "discord";

export const NOTIFICATION_CHANNELS: readonly NotificationChannel[] = [
  "email",
  "sms",
  "whatsapp",
  "telegram",
  "discord",
] as const;

/** Platform enable key per channel. Absent/unrecognised value = OFF. */
export const PROVIDER_ENABLE_KEYS: Record<NotificationChannel, string> = {
  email: "NOTIFY_EMAIL_PROVIDER_ENABLED",
  sms: "NOTIFY_SMS_PROVIDER_ENABLED",
  whatsapp: "NOTIFY_WHATSAPP_PROVIDER_ENABLED",
  telegram: "NOTIFY_TELEGRAM_PROVIDER_ENABLED",
  discord: "NOTIFY_DISCORD_PROVIDER_ENABLED",
};

/** Only an explicit affirmative enables a channel. Everything else is off. */
export function isProviderEnabledValue(value: string | null | undefined): boolean {
  if (!value) return false;
  return ["true", "1", "yes", "on"].includes(value.trim().toLowerCase());
}

export type DeliveryStatus = "sent" | "failed" | "suppressed" | "unsupported";

export interface DeliveryReport {
  status: DeliveryStatus;
  /** Adapter/provider id that handled (or would have handled) the send. */
  providerId: string;
  channel: NotificationChannel;
  /** Provider-assigned external message id, when returned. */
  externalId?: string | null;
  /** Human/machine readable reason, e.g. `provider_disabled:sms`. */
  error?: string;
}

/**
 * One outbound message. Channel-specific fields are optional; adapters
 * validate what they need and report `unsupported`/`suppressed` rather
 * than guessing (e.g. WhatsApp reminders are template-only: a message
 * without `template` is never sent as free-form text).
 */
export interface NotificationMessage {
  channel: NotificationChannel;
  /** Recipient: email address, E.164 phone, or configured chat/channel id. */
  to: string;
  from?: string;
  subject?: string;
  body: string;
  /** WhatsApp template send (Meta Cloud API): name + language + named params. */
  template?: {
    name: string;
    language: string;
    parameters?: Record<string, string>;
  };
  idempotencyKey?: string;
}

/**
 * Credentials/config an adapter may need, resolved by the caller from
 * company secrets / platform settings. Token VALUES live only here, in
 * server memory — never in status responses (presence booleans only).
 */
export interface NotificationContext {
  companyId?: string;
  /** Twilio SMS (per-company, or platform for legacy workflows). */
  twilio?: { accountSid?: string | null; authToken?: string | null; fromNumber?: string | null };
  /** Meta WhatsApp Cloud API (per-company). */
  metaWhatsapp?: {
    accessToken?: string | null;
    phoneNumberId?: string | null;
    templateName?: string | null;
    templateLanguage?: string | null;
  };
  /** Telegram business alerts: bot token + configured chat. */
  telegram?: { botToken?: string | null; chatId?: string | null };
  /** Discord business alerts: bot token + configured channel. */
  discord?: { botToken?: string | null; channelId?: string | null };
  /** SMTP is platform-configured; presence is checked by the adapter. */
  smtpConfigured?: boolean;
}

export interface NotificationAdapter {
  readonly id: string;
  readonly name: string;
  readonly channel: NotificationChannel;
  /** True when this adapter has the credentials/config it needs. Pure. */
  isConfigured(ctx: NotificationContext): boolean;
  /**
   * Send one message. Report via the return value; throwing is reserved
   * for provider/transport failures and is mapped to `failed` (retryable)
   * by the router.
   */
  send(message: NotificationMessage, ctx: NotificationContext): Promise<DeliveryReport>;
}

export function suppressedReport(
  channel: NotificationChannel,
  providerId: string,
  reason: string,
): DeliveryReport {
  return { status: "suppressed", channel, providerId, error: reason };
}

export function providerDisabledReport(channel: NotificationChannel): DeliveryReport {
  return suppressedReport(channel, "none", `provider_disabled:${channel}`);
}

export function providerNotConfiguredReport(channel: NotificationChannel): DeliveryReport {
  return suppressedReport(channel, "none", `provider_not_configured:${channel}`);
}

/**
 * Adapter registry. Resolution = first registered adapter for the channel
 * that isConfigured(ctx). Registration order is therefore precedence order.
 */
export class NotificationAdapterRegistry {
  private adapters: NotificationAdapter[] = [];

  register(adapter: NotificationAdapter): this {
    if (this.adapters.some((a) => a.id === adapter.id)) {
      throw new Error(`Notification adapter already registered: ${adapter.id}`);
    }
    this.adapters.push(adapter);
    return this;
  }

  list(channel?: NotificationChannel): NotificationAdapter[] {
    return channel ? this.adapters.filter((a) => a.channel === channel) : [...this.adapters];
  }

  resolve(channel: NotificationChannel, ctx: NotificationContext): NotificationAdapter | null {
    return this.adapters.find((a) => a.channel === channel && a.isConfigured(ctx)) ?? null;
  }
}

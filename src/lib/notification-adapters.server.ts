/**
 * QUE notification adapters (server) — built-in providers + router dispatch.
 *
 * Adding a provider = one adapter object below (or in its own file) +
 * one `registerNotificationAdapter(...)` line + credentials in
 * `NotificationContext`. See notification-router.ts for the contract.
 *
 * Built-ins:
 *   email    -> smtp          (nodemailer; SMTP-only, Resend removed)
 *   sms      -> twilio        (raw fetch)
 *   whatsapp -> meta_whatsapp (Meta Cloud API, template-only)
 *   telegram -> telegram      (official Bot API, business/owner alerts)
 *   discord  -> discord       (official bot API, business/owner alerts)
 *
 * UltraMsg is deliberately absent and can never be selected (owner
 * decision 2026-11-20). Telegram/Discord are business-alert channels with
 * a configured destination — they are never customer reminder rows and
 * have separate audit semantics (the returned DeliveryReport; callers
 * log it, no `reminders` row is written for them).
 *
 * Every channel is OFF by default: `dispatchNotification` checks the
 * platform enable key (platform_settings, env fallback) BEFORE resolving
 * an adapter, so a disabled channel makes zero network calls even when
 * fully credentialed, and reports terminal `suppressed`.
 */
import {
  isSmtpConfigured,
  sendDiscordMessage,
  sendEmailSmtp,
  sendSmsTwilio,
  sendTelegramMessage,
  sendWhatsAppMetaTemplate,
} from "./notifications.server";
import {
  NotificationAdapterRegistry,
  PROVIDER_ENABLE_KEYS,
  isProviderEnabledValue,
  providerDisabledReport,
  providerNotConfiguredReport,
  suppressedReport,
  type DeliveryReport,
  type NotificationAdapter,
  type NotificationChannel,
  type NotificationContext,
  type NotificationMessage,
} from "./notification-router";
import { getPlatformSetting } from "./platform-settings.server";

function present(v: string | null | undefined): boolean {
  return typeof v === "string" && v.trim().length > 0;
}

export const smtpEmailAdapter: NotificationAdapter = {
  id: "smtp",
  name: "SMTP email",
  channel: "email",
  isConfigured: (ctx) => ctx.smtpConfigured === true,
  async send(message) {
    await sendEmailSmtp({
      from: message.from,
      to: message.to,
      subject: message.subject ?? "",
      text: message.body,
    });
    return { status: "sent", channel: "email", providerId: "smtp", externalId: null };
  },
};

export const twilioSmsAdapter: NotificationAdapter = {
  id: "twilio",
  name: "Twilio SMS",
  channel: "sms",
  isConfigured: (ctx) =>
    present(ctx.twilio?.accountSid) &&
    present(ctx.twilio?.authToken) &&
    present(ctx.twilio?.fromNumber),
  async send(message, ctx) {
    const externalId = await sendSmsTwilio({
      sid: ctx.twilio!.accountSid!,
      token: ctx.twilio!.authToken!,
      from: ctx.twilio!.fromNumber!,
      to: message.to,
      body: message.body,
    });
    return { status: "sent", channel: "sms", providerId: "twilio", externalId };
  },
};

export const metaWhatsappAdapter: NotificationAdapter = {
  id: "meta_whatsapp",
  name: "Meta WhatsApp Cloud API",
  channel: "whatsapp",
  isConfigured: (ctx) =>
    present(ctx.metaWhatsapp?.accessToken) && present(ctx.metaWhatsapp?.phoneNumberId),
  async send(message, ctx) {
    // Template-only: free-form text is never the reminder path (it fails
    // outside Meta's 24-hour window). No template = unsupported, terminal.
    const templateName = message.template?.name || ctx.metaWhatsapp?.templateName || "";
    if (!templateName) {
      return {
        status: "unsupported",
        channel: "whatsapp",
        providerId: "meta_whatsapp",
        error: "whatsapp_template_not_configured",
      };
    }
    const externalId = await sendWhatsAppMetaTemplate({
      accessToken: ctx.metaWhatsapp!.accessToken!,
      phoneNumberId: ctx.metaWhatsapp!.phoneNumberId!,
      to: message.to,
      templateName,
      language: message.template?.language || ctx.metaWhatsapp?.templateLanguage || "en_US",
      parameters: message.template?.parameters,
    });
    return { status: "sent", channel: "whatsapp", providerId: "meta_whatsapp", externalId };
  },
};

export const telegramAlertAdapter: NotificationAdapter = {
  id: "telegram",
  name: "Telegram Bot API (business alerts)",
  channel: "telegram",
  isConfigured: (ctx) => present(ctx.telegram?.botToken) && present(ctx.telegram?.chatId),
  async send(message, ctx) {
    const externalId = await sendTelegramMessage({
      botToken: ctx.telegram!.botToken!,
      chatId: message.to || ctx.telegram!.chatId!,
      text: message.body,
    });
    return { status: "sent", channel: "telegram", providerId: "telegram", externalId };
  },
};

export const discordAlertAdapter: NotificationAdapter = {
  id: "discord",
  name: "Discord bot API (business alerts)",
  channel: "discord",
  isConfigured: (ctx) => present(ctx.discord?.botToken) && present(ctx.discord?.channelId),
  async send(message, ctx) {
    const externalId = await sendDiscordMessage({
      botToken: ctx.discord!.botToken!,
      channelId: message.to || ctx.discord!.channelId!,
      text: message.body,
    });
    return { status: "sent", channel: "discord", providerId: "discord", externalId };
  },
};

/** The built-in registry. Registration order = resolution precedence. */
export const notificationRegistry = new NotificationAdapterRegistry()
  .register(smtpEmailAdapter)
  .register(twilioSmsAdapter)
  .register(metaWhatsappAdapter)
  .register(telegramAlertAdapter)
  .register(discordAlertAdapter);

/** Register an additional provider adapter (one-file provider addition). */
export function registerNotificationAdapter(adapter: NotificationAdapter): void {
  notificationRegistry.register(adapter);
}

export function resolveNotificationAdapter(
  channel: NotificationChannel,
  ctx: NotificationContext,
  registry: NotificationAdapterRegistry = notificationRegistry,
): NotificationAdapter | null {
  return registry.resolve(channel, ctx);
}

/**
 * The SMS gateway resolver the sms-gateway contract always claimed
 * existed. Returns the configured SMS/WhatsApp adapter or null.
 */
export function resolveSmsGateway(
  channel: "sms" | "whatsapp",
  ctx: NotificationContext,
): NotificationAdapter | null {
  return resolveNotificationAdapter(channel, ctx);
}

/** Platform enable check for a channel. Default OFF. */
export async function isChannelProviderEnabled(channel: NotificationChannel): Promise<boolean> {
  return isProviderEnabledValue(await getPlatformSetting(PROVIDER_ENABLE_KEYS[channel]));
}

/**
 * Route one message to its channel adapter.
 *
 * Order of checks (fail-closed, zero network until an adapter sends):
 *   1. platform enable switch (default off) -> suppressed/provider_disabled
 *   2. adapter configured for the context   -> suppressed/provider_not_configured
 *   3. adapter send; a throw becomes `failed` (retryable by dispatch),
 *      a returned report passes through (sent / suppressed / unsupported
 *      are terminal).
 */
export async function dispatchNotification(
  message: NotificationMessage,
  ctx: NotificationContext,
  opts?: { registry?: NotificationAdapterRegistry; enabled?: boolean },
): Promise<DeliveryReport> {
  const enabled = opts?.enabled ?? (await isChannelProviderEnabled(message.channel));
  if (!enabled) return providerDisabledReport(message.channel);

  const effectiveCtx: NotificationContext =
    message.channel === "email" && ctx.smtpConfigured === undefined
      ? { ...ctx, smtpConfigured: await isSmtpConfigured() }
      : ctx;

  const adapter = resolveNotificationAdapter(
    message.channel,
    effectiveCtx,
    opts?.registry ?? notificationRegistry,
  );
  if (!adapter) return providerNotConfiguredReport(message.channel);

  try {
    return await adapter.send(message, effectiveCtx);
  } catch (e) {
    return {
      status: "failed",
      channel: message.channel,
      providerId: adapter.id,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

/**
 * Business/owner alert via Telegram or Discord. Separate audit semantics
 * from customer reminders: no `reminders` row; the caller records the
 * returned report. Destination is the configured chat/channel id.
 */
export async function sendBusinessAlert(
  channel: "telegram" | "discord",
  text: string,
  ctx: NotificationContext,
): Promise<DeliveryReport> {
  const to = channel === "telegram" ? (ctx.telegram?.chatId ?? "") : (ctx.discord?.channelId ?? "");
  if (!to) return suppressedReport(channel, "none", `provider_not_configured:${channel}`);
  return dispatchNotification({ channel, to, body: text }, ctx);
}

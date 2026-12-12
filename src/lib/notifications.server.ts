// Server-only low-level notification senders (raw fetch / nodemailer, no
// vendor SDKs). Product code must NOT call these directly for lifecycle
// sends — go through the router in notification-adapters.server.ts, which
// enforces the per-channel provider enable switch (default OFF) and
// resolves the adapter. These functions are the adapters' transports.
//
// Email is SMTP-ONLY (owner decision 2026-11-28, enforced 2026-12-12):
// the Resend transport was removed; a stored Resend key sends nothing.
// WhatsApp is Meta Cloud API only (2026-11-20): the rejected UltraMsg
// sender was removed and is never selected.
import { createTransport } from "nodemailer";
import { getPlatformSetting } from "./platform-settings.server";

export type Channel = "email" | "sms" | "whatsapp";

export interface RenderContext {
  customer_name: string;
  company_name: string;
  service_name: string;
  staff_name: string;
  scheduled_at_local: string;
  scheduled_at_iso: string;
  cancel_url?: string;
  /** Phase 2.2: link-based confirmation (manage-booking page). */
  confirm_url?: string;
  /** Phase 2.2: waitlist offer accept link. */
  accept_url?: string;
  notes?: string;
}

export function renderTemplate(tpl: string, ctx: Record<string, string | undefined>): string {
  return tpl.replace(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/gi, (_, k) => ctx[k] ?? "");
}

async function smtpConfig() {
  const [host, user, pass, portStr, fromDefault] = await Promise.all([
    getPlatformSetting("SMTP_HOST"),
    getPlatformSetting("SMTP_USER"),
    getPlatformSetting("SMTP_PASS"),
    getPlatformSetting("SMTP_PORT"),
    getPlatformSetting("SMTP_FROM"),
  ]);
  return { host, user, pass, port: Number(portStr ?? "465"), from: fromDefault };
}

/** Presence-only SMTP configured check (never returns credential values). */
export async function isSmtpConfigured(): Promise<boolean> {
  const cfg = await smtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

/**
 * Send an email via SMTP using nodemailer (Node-native). Reads SMTP creds
 * from platform_settings with env fallback (see smtpConfig). Throws if not
 * configured.
 *
 * WS18: this replaces the former worker-mailer implementation.
 * worker-mailer is a Cloudflare-Workers-only SMTP client — it imports
 * cloudflare:sockets, which cannot resolve in the Node (nitro) build, so
 * the old transport could never send from the deployed app. nodemailer
 * speaks SMTP over node:net / node:tls and runs in this runtime.
 */
export async function sendEmailSmtp(opts: {
  from?: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const cfg = await smtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) throw new Error("SMTP not configured");
  const from = opts.from ?? cfg.from ?? cfg.user;
  const transport = createTransport({
    host: cfg.host,
    port: cfg.port,
    // Same config shape as before: implicit TLS on port 465; on any other
    // port the connection starts in plaintext and nodemailer upgrades via
    // STARTTLS when the server advertises it.
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  try {
    await transport.sendMail({
      from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
  } finally {
    transport.close();
  }
}

/**
 * Send an email. SMTP is the ONLY email transport (see header): there is
 * no Resend fallback, and a per-company Resend key is never consulted.
 * Throws visibly when SMTP is unconfigured or the send fails — it never
 * reports success for an email that was not sent. Callers that need the
 * provider enable switch / audit report use the router instead.
 */
export async function sendEmail(opts: {
  from: string;
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const cfg = await smtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error("No email transport configured (set SMTP_HOST/SMTP_USER/SMTP_PASS).");
  }
  try {
    await sendEmailSmtp({ from: opts.from, to: opts.to, subject: opts.subject, text: opts.text });
  } catch (e) {
    throw new Error(
      `All configured email transports failed (smtp: ${e instanceof Error ? e.message : String(e)}).`,
    );
  }
}

/**
 * Send an SMS via Twilio. Returns the Twilio message SID on success (or
 * null when Twilio does not return one) so callers can store it for
 * delivery measurement. Existing callers ignore the return value, so this
 * is backward compatible. Throws on a non-2xx response, as before.
 */
export async function sendSmsTwilio(opts: {
  sid: string;
  token: string;
  from: string;
  to: string;
  body: string;
}): Promise<string | null> {
  const auth = btoa(`${opts.sid}:${opts.token}`);
  const params = new URLSearchParams({ From: opts.from, To: opts.to, Body: opts.body });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${opts.sid}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: `Basic ${auth}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  if (!r.ok) throw new Error(`Twilio ${r.status}: ${await r.text()}`);
  try {
    const data = (await r.json()) as { sid?: unknown };
    return typeof data.sid === "string" && data.sid.length > 0 ? data.sid : null;
  } catch {
    return null;
  }
}

/**
 * Send a WhatsApp TEMPLATE message via Meta's official WhatsApp Business
 * Platform Cloud API. Template-only by design: reminders land outside the
 * 24-hour customer-service window, where free-form text is rejected by
 * Meta, so this sender has no free-form path at all. Parameters are named
 * (parameter_name + text) to match templates defined with named variables.
 * Returns Meta's message id (wamid) when present. Throws on non-2xx.
 */
export async function sendWhatsAppMetaTemplate(opts: {
  accessToken: string;
  phoneNumberId: string;
  to: string;
  templateName: string;
  language: string;
  parameters?: Record<string, string>;
}): Promise<string | null> {
  const params = Object.entries(opts.parameters ?? {}).map(([name, text]) => ({
    type: "text",
    parameter_name: name,
    text,
  }));
  const r = await fetch(`https://graph.facebook.com/v21.0/${opts.phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${opts.accessToken}`,
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: opts.to.replace(/^\+/, ""),
      type: "template",
      template: {
        name: opts.templateName,
        language: { code: opts.language },
        ...(params.length ? { components: [{ type: "body", parameters: params }] } : {}),
      },
    }),
  });
  if (!r.ok) throw new Error(`Meta WhatsApp ${r.status}: ${await r.text()}`);
  try {
    const data = (await r.json()) as { messages?: Array<{ id?: unknown }> };
    const id = data.messages?.[0]?.id;
    return typeof id === "string" && id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

/**
 * Send a Telegram business/owner alert via the official Bot API to a
 * configured chat (the business must have started the bot / added it to
 * the group — customers are never messaged this way). Returns the
 * Telegram message id when present. Throws on non-2xx / ok:false.
 */
export async function sendTelegramMessage(opts: {
  botToken: string;
  chatId: string;
  text: string;
}): Promise<string | null> {
  const r = await fetch(`https://api.telegram.org/bot${opts.botToken}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: opts.chatId, text: opts.text }),
  });
  if (!r.ok) throw new Error(`Telegram ${r.status}: ${await r.text()}`);
  try {
    const data = (await r.json()) as {
      ok?: unknown;
      result?: { message_id?: unknown };
    };
    if (data.ok !== true) throw new Error("Telegram send was not acknowledged (ok:false)");
    const id = data.result?.message_id;
    return typeof id === "number" ? String(id) : null;
  } catch (e) {
    if (e instanceof Error && e.message.includes("not acknowledged")) throw e;
    return null;
  }
}

/**
 * Send a Discord business/owner alert via the official bot API to a
 * configured channel. Returns the Discord message id when present.
 * Throws on non-2xx.
 */
export async function sendDiscordMessage(opts: {
  botToken: string;
  channelId: string;
  text: string;
}): Promise<string | null> {
  const r = await fetch(`https://discord.com/api/v10/channels/${opts.channelId}/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bot ${opts.botToken}`,
    },
    body: JSON.stringify({ content: opts.text }),
  });
  if (!r.ok) throw new Error(`Discord ${r.status}: ${await r.text()}`);
  try {
    const data = (await r.json()) as { id?: unknown };
    return typeof data.id === "string" && data.id.length > 0 ? data.id : null;
  } catch {
    return null;
  }
}

export const DEFAULT_TEMPLATES = {
  booking_confirmed: {
    email: {
      subject: "Booking confirmed — {{company_name}}",
      body: "Hi {{customer_name}},\n\nYour booking for {{service_name}} with {{staff_name}} is confirmed for {{scheduled_at_local}}.\n\nThanks,\n{{company_name}}",
    },
    sms: {
      body: "Hi {{customer_name}}, your {{service_name}} on {{scheduled_at_local}} is confirmed. — {{company_name}}",
    },
    whatsapp: {
      body: "Hi {{customer_name}}, your *{{service_name}}* on {{scheduled_at_local}} is confirmed. — {{company_name}}",
    },
  },
  booking_reminder: {
    email: {
      subject: "Reminder: {{service_name}} on {{scheduled_at_local}}",
      body: "Hi {{customer_name}},\n\nThis is a reminder for {{service_name}} with {{staff_name}} on {{scheduled_at_local}}.\n\n— {{company_name}}",
    },
    sms: { body: "Reminder: {{service_name}} on {{scheduled_at_local}} — {{company_name}}" },
    whatsapp: { body: "Reminder: *{{service_name}}* on {{scheduled_at_local}} — {{company_name}}" },
  },
  booking_cancelled: {
    email: {
      subject: "Booking cancelled — {{company_name}}",
      body: "Hi {{customer_name}},\n\nYour booking for {{service_name}} on {{scheduled_at_local}} has been cancelled.\n\n— {{company_name}}",
    },
    sms: {
      body: "Your {{service_name}} on {{scheduled_at_local}} was cancelled. — {{company_name}}",
    },
    whatsapp: {
      body: "Your *{{service_name}}* on {{scheduled_at_local}} was cancelled. — {{company_name}}",
    },
  },
  staff_notify: {
    email: {
      subject: "New booking: {{customer_name}} — {{scheduled_at_local}}",
      body: "{{customer_name}} booked {{service_name}} with {{staff_name}} on {{scheduled_at_local}}.\nNotes: {{notes}}",
    },
    sms: { body: "New booking: {{customer_name}} — {{service_name}} {{scheduled_at_local}}" },
    whatsapp: {
      body: "New booking: {{customer_name}} — *{{service_name}}* {{scheduled_at_local}}",
    },
  },
  // Phase 2.2 — two-step confirmation (Twilio SMS interim; the templates
  // are channel-agnostic, so a later adapter swap changes no copy).
  booking_confirm_request: {
    email: {
      subject: "Please confirm your booking — {{company_name}}",
      body: "Hi {{customer_name}},\n\nYour booking for {{service_name}} with {{staff_name}} is scheduled for {{scheduled_at_local}}.\n\nPlease confirm it here: {{confirm_url}}\n\nIf you don't confirm in time, the slot will be released.\n\n— {{company_name}}",
    },
    sms: {
      body: "Hi {{customer_name}}, please confirm your {{service_name}} on {{scheduled_at_local}}: {{confirm_url}} — {{company_name}}",
    },
    whatsapp: {
      body: "Hi {{customer_name}}, please confirm your *{{service_name}}* on {{scheduled_at_local}}: {{confirm_url}} — {{company_name}}",
    },
  },
  booking_confirm_nudge: {
    email: {
      subject: "Reminder: confirm your booking — {{company_name}}",
      body: "Hi {{customer_name}},\n\nThis is a reminder to confirm your booking for {{service_name}} on {{scheduled_at_local}}. Your confirmation window is closing.\n\nConfirm here: {{confirm_url}}\n\n— {{company_name}}",
    },
    sms: {
      body: "Reminder: please confirm your {{service_name}} on {{scheduled_at_local}}: {{confirm_url}} — {{company_name}}",
    },
    whatsapp: {
      body: "Reminder: please confirm your *{{service_name}}* on {{scheduled_at_local}}: {{confirm_url}} — {{company_name}}",
    },
  },
  booking_release_notice: {
    email: {
      subject: "Your booking was released — {{company_name}}",
      body: "Hi {{customer_name}},\n\nYour booking for {{service_name}} on {{scheduled_at_local}} was released because it wasn't confirmed in time. You can book again any time.\n\n— {{company_name}}",
    },
    sms: {
      body: "Your {{service_name}} on {{scheduled_at_local}} was released because it wasn't confirmed in time. You can book again any time. — {{company_name}}",
    },
    whatsapp: {
      body: "Your *{{service_name}}* on {{scheduled_at_local}} was released because it wasn't confirmed in time. You can book again any time. — {{company_name}}",
    },
  },
  waitlist_offer: {
    email: {
      subject: "A spot opened up — {{company_name}}",
      body: "Hi {{customer_name}},\n\nA spot opened for {{service_name}} on {{scheduled_at_local}}. You can claim it here: {{accept_url}}\n\nThe offer expires in 15 minutes.\n\n— {{company_name}}",
    },
    sms: {
      body: "A spot opened for {{service_name}} on {{scheduled_at_local}} at {{company_name}}. Claim it here: {{accept_url}} (expires in 15 min)",
    },
    whatsapp: {
      body: "A spot opened for *{{service_name}}* on {{scheduled_at_local}} at {{company_name}}. Claim it here: {{accept_url}} (expires in 15 min)",
    },
  },
} as const;

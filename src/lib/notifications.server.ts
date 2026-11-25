// Server-only notification senders. Imported lazily from handlers.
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

export async function sendEmailResend(opts: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${opts.apiKey}` },
    body: JSON.stringify({ from: opts.from, to: opts.to, subject: opts.subject, text: opts.text }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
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

/**
 * Send an email via SMTP using worker-mailer. Reads SMTP creds from
 * platform_settings with env fallback. Throws if not configured.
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
  // 2.2: worker-mailer is a Cloudflare-Workers-only SMTP client — it
  // imports cloudflare:sockets, which Rolldown cannot resolve in the
  // Node (nitro) build. The import stays dynamic AND bundler-ignored so
  // the build never tries to bundle it; it is only loaded at runtime when
  // SMTP is actually used, and in a Node runtime that load fails with a
  // clear module error (SMTP via worker-mailer cannot work under Node —
  // use Resend for email in this runtime). The bundler-ignored import
  // here is load-bearing for the build; do not remove it.
  const { WorkerMailer } = await import(/* @vite-ignore */ "worker-mailer");
  const mailer = await WorkerMailer.connect({
    credentials: { username: cfg.user, password: cfg.pass },
    authType: "plain",
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
  });
  try {
    await mailer.send({
      from,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
  } finally {
    await mailer.close().catch(() => {});
  }
}

/**
 * Send an email using the best available transport.
 *
 * Transports are tried in precedence order — SMTP first (when fully
 * configured), then Resend (when an apiKey is present) — and a transport
 * that fails falls back to the next configured one. This matters because
 * the SMTP transport (worker-mailer) cannot load under the Node runtime:
 * without the fallback, configuring SMTP would silently break all email.
 * If no transport is configured, or every configured transport fails, the
 * dispatcher throws a visible error naming what failed — it never reports
 * success for an email that was not sent.
 */
export async function sendEmail(opts: {
  apiKey?: string | null;
  from: string;
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const cfg = await smtpConfig();
  const attempts: Array<{ name: string; send: () => Promise<void> }> = [];
  if (cfg.host && cfg.user && cfg.pass) {
    attempts.push({
      name: "smtp",
      send: () =>
        sendEmailSmtp({ from: opts.from, to: opts.to, subject: opts.subject, text: opts.text }),
    });
  }
  if (opts.apiKey) {
    const apiKey = opts.apiKey;
    attempts.push({
      name: "resend",
      send: () =>
        sendEmailResend({
          apiKey,
          from: opts.from,
          to: opts.to,
          subject: opts.subject,
          text: opts.text,
        }),
    });
  }
  if (attempts.length === 0) {
    throw new Error("No email transport configured (set SMTP_* or provide Resend apiKey).");
  }
  const failures: string[] = [];
  for (const attempt of attempts) {
    try {
      await attempt.send();
      return;
    } catch (e) {
      failures.push(`${attempt.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(`All configured email transports failed (${failures.join("; ")}).`);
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

export async function sendWhatsAppUltraMsg(opts: {
  instanceId: string;
  token: string;
  to: string;
  body: string;
}): Promise<void> {
  const params = new URLSearchParams({ token: opts.token, to: opts.to, body: opts.body });
  const r = await fetch(`https://api.ultramsg.com/${opts.instanceId}/messages/chat`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!r.ok) throw new Error(`UltraMsg ${r.status}: ${await r.text()}`);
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

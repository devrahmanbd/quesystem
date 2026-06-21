// Server-only notification senders. Imported lazily from handlers.

export type Channel = "email" | "sms" | "whatsapp";

export interface RenderContext {
  customer_name: string;
  company_name: string;
  service_name: string;
  staff_name: string;
  scheduled_at_local: string;
  scheduled_at_iso: string;
  cancel_url?: string;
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

export async function sendSmsTwilio(opts: {
  sid: string;
  token: string;
  from: string;
  to: string;
  body: string;
}): Promise<void> {
  const auth = btoa(`${opts.sid}:${opts.token}`);
  const params = new URLSearchParams({ From: opts.from, To: opts.to, Body: opts.body });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${opts.sid}/Messages.json`, {
    method: "POST",
    headers: { authorization: `Basic ${auth}`, "content-type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!r.ok) throw new Error(`Twilio ${r.status}: ${await r.text()}`);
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
    sms: { body: "Hi {{customer_name}}, your {{service_name}} on {{scheduled_at_local}} is confirmed. — {{company_name}}" },
    whatsapp: { body: "Hi {{customer_name}}, your *{{service_name}}* on {{scheduled_at_local}} is confirmed. — {{company_name}}" },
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
    sms: { body: "Your {{service_name}} on {{scheduled_at_local}} was cancelled. — {{company_name}}" },
    whatsapp: { body: "Your *{{service_name}}* on {{scheduled_at_local}} was cancelled. — {{company_name}}" },
  },
  staff_notify: {
    email: {
      subject: "New booking: {{customer_name}} — {{scheduled_at_local}}",
      body: "{{customer_name}} booked {{service_name}} with {{staff_name}} on {{scheduled_at_local}}.\nNotes: {{notes}}",
    },
    sms: { body: "New booking: {{customer_name}} — {{service_name}} {{scheduled_at_local}}" },
    whatsapp: { body: "New booking: {{customer_name}} — *{{service_name}}* {{scheduled_at_local}}" },
  },
} as const;

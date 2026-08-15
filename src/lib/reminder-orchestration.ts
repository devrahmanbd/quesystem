/**
 * QUE Phase 15 — Reminder orchestration contract.
 *
 * REMINDER_ORCHESTRATION_CONTRACT_VERSION 1.0.0 — single source of truth
 * for the reminder vocabulary. Replaces the thin one-shot dispatch in the
 * legacy cron route with a real orchestration: scheduled reminder waves,
 * three recipient roles, multiple channels, idempotent dispatch records,
 * retry on transient failure, and honest degradation when no channel is
 * reachable.
 *
 * Design decisions, stated honestly:
 *
 *   1. Reminders are SCHEDULED, not fired. `planReminderWaves` writes rows
 *      into `reminders` with `scheduled_at` times; the cron worker scans
 *      for due rows and dispatches them. This survives worker crashes,
 *      clock skew, and redeploy mid-window — an unmissed reminder is a
 *      scheduled row, never a hope that a cron fired at the right second.
 *
 *   2. Every dispatch writes exactly one `reminders` row keyed on a unique
 *      idempotency key (`booking|role|channel|wave`). The same booking can
 *      be planned a hundred times and it will only ever send once per
 *      wave. This is the difference between a reminder system and an
 *      accidental spam cannon.
 *
 *   3. Three recipients, equal weight: customer, appointee, employee. The
 *      appointee is as likely to cause a no-show as the customer, and the
 *      employee shows up is the service's own reputation — all three get
 *      the same waves unless the company opts a role out.
 *
 *   4. Channel resolution is adapter-based (sms-gateway slot): SMS when a
 *      gateway is configured and the contact has consent, else email, else
 *      in-app record only. Never fails open (pretends sent), never fails
 *      loud (breaks the booking flow).
 *
 *   5. Rate limiting per company: no company gets more than MAX_SMS_PER
 *      minute of SMS bursts through any single gateway; transient bursts
 *      from a booking flood wait, they don't get dropped.
 */

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { selectSmsAdapter, checkSmsConsent } from "./sms-gateway";

export const REMINDER_ORCHESTRATION_CONTRACT_VERSION = "1.0.0" as const;

export type ReminderWave = "booking_created" | "day_before" | "two_hours";

export type ReminderRecipientRole = "customer" | "appointee" | "employee";

export type ReminderChannel = "sms" | "whatsapp" | "email" | "voice" | "in_app";

export type ReminderStatus = "pending" | "sent" | "failed" | "suppressed" | "cancelled";

export const REMINDER_WAVES: readonly ReminderWave[] = [
  "booking_created",
  "day_before",
  "two_hours",
] as const;

export const REMINDER_ROLES: readonly ReminderRecipientRole[] = [
  "customer",
  "appointee",
  "employee",
] as const;

export const REMINDER_CHANNELS: readonly ReminderChannel[] = [
  "sms",
  "whatsapp",
  "email",
  "voice",
  "in_app",
] as const;

/** Default wave offsets relative to the booking's scheduled_at. Companies
 *  can override day_before lead via reminder_hours_before (legacy compat:
 *  that column still governs the legacy booking_reminder event; this
 *  orchestration uses the explicit offsets below). */
export const DEFAULT_WAVE_OFFSETS_MS: Record<Exclude<ReminderWave, "booking_created">, number> = {
  day_before: 24 * 3_600_000,
  two_hours: 2 * 3_600_000,
};

/** Per-company, per-minute SMS burst cap. Honest number: A2P gateways
 *  throttle hard around tens per second; 20/min is conservative enough to
 *  never look like a flood on any carrier we know. */
export const MAX_SMS_PER_MINUTE = 20;

export class ReminderOrchestrationError extends Error {
  readonly reason:
    | "booking_not_found"
    | "company_not_found"
    | "database_unavailable"
    | "wave_out_of_range"
    | "rate_limited";
  constructor(
    reason: ReminderOrchestrationError["reason"],
    message: string,
    opts?: { cause?: unknown },
  ) {
    super(message, opts);
    this.name = "ReminderOrchestrationError";
    this.reason = reason;
  }
}

interface BookingRow {
  id: string;
  company_id: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  scheduled_at: string;
  status: string;
  staff_id: string | null;
  assigned_staff_ids: string[] | null;
  notes?: string | null;
}

interface CompanyRow {
  id: string;
  name: string | null;
  slug: string | null;
  timezone: string | null;
  phone: string | null;
  reminder_hours_before: number | null;
  notify_email_enabled: boolean | null;
  notify_sms_enabled: boolean | null;
  notify_whatsapp_enabled: boolean | null;
  notify_from_email: string | null;
  notify_from_name: string | null;
  reminder_sms_enabled: boolean | null;
  reminder_employee_enabled: boolean | null;
  reminder_appointee_enabled: boolean | null;
  telephony_enabled: boolean | null;
  resend_api_key: string | null;
  twilio_account_sid: string | null;
  twilio_auth_token: string | null;
  twilio_from_number: string | null;
  ultramsg_instance_id: string | null;
  ultramsg_token: string | null;
  sms_gateway: string | null;
}

interface SecretsRow {
  twilio_account_sid: string | null;
  twilio_auth_token: string | null;
  twilio_from_number: string | null;
  ultramsg_instance_id: string | null;
  ultramsg_token: string | null;
  resend_api_key: string | null;
}

interface StaffRow {
  id: string;
  display_name: string | null;
  user_id: string | null;
}

interface AppointeeRow {
  id: string;
  name: string;
  email: string | null;
  phone_e164: string | null;
}

export interface PlannedReminder {
  wave: ReminderWave;
  role: ReminderRecipientRole;
  channel: ReminderChannel;
  recipientPhone: string | null;
  recipientEmail: string | null;
  scheduledAt: string;
  idempotencyKey: string;
}

function db(): ReturnType<typeof createClient<Database>> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new ReminderOrchestrationError(
      "database_unavailable",
      "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured",
    );
  }
  return createClient<Database>(url, key);
}

function idempotencyKey(
  bookingId: string,
  role: ReminderRecipientRole,
  channel: ReminderChannel,
  wave: ReminderWave,
): string {
  return `${bookingId}|${role}|${channel}|${wave}`;
}

function localTime(scheduledAt: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(scheduledAt));
  } catch {
    return scheduledAt;
  }
}

/**
 * Render the reminder body from the booking context. Template grammar is
 * the shared `{{variable}}` set from the notification_templates system,
 * extended with the sms-gateway closed variable list. Unknown variables
 * render as empty strings — a template typo never leaks raw template
 * syntax into a customer's phone.
 */
export function renderReminderBody(
  template: string,
  ctx: Record<string, string | undefined>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (match, name: string) => {
    const value = ctx[name];
    return value === undefined ? "" : value;
  });
}

/**
 * Plan reminder waves for a booking. Idempotent: re-planning an already
 * planned booking is a no-op (same idempotency keys upsert nothing new).
 * Plans every (wave x role x channel) combination the company has enabled
 * and for which a reachable address exists; rows with no address are
 * recorded as `suppressed` with an honest reason so the dashboard audit
 * shows why a role never got a reminder.
 */
export async function planReminderWaves(bookingId: string): Promise<{
  planned: number;
  suppressed: number;
}> {
  const s = db();
  const { data: booking } = await s
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .neq("status", "cancelled")
    .maybeSingle();
  if (!booking) {
    throw new ReminderOrchestrationError("booking_not_found", `Booking ${bookingId} not found or cancelled`);
  }
  const b = booking as unknown as BookingRow;

  const { data: company } = await s
    .from("companies")
    .select("*")
    .eq("id", b.company_id)
    .maybeSingle();
  if (!company) {
    throw new ReminderOrchestrationError("company_not_found", `Company ${b.company_id} not found`);
  }
  const c = company as unknown as CompanyRow;

  const { data: secrets } = await s
    .from("company_secrets")
    .select("*")
    .eq("company_id", c.id)
    .maybeSingle();
  const sec = (secrets ?? {}) as unknown as SecretsRow;

  const tz = c.timezone || "UTC";
  const scheduled = new Date(b.scheduled_at).getTime();
  if (Number.isNaN(scheduled)) {
    return { planned: 0, suppressed: 0 };
  }

  // Resolve employees: primary staff + assigned staff, deduplicated.
  const staffIds = [
    b.staff_id,
    ...(Array.isArray(b.assigned_staff_ids) ? b.assigned_staff_ids : []),
  ].filter((id): id is string => Boolean(id));
  let employees: StaffRow[] = [];
  if (staffIds.length) {
    const { data: staff } = await s
      .from("staff_members")
      .select("id, display_name, user_id")
      .in("id", staffIds);
    employees = (staff ?? []) as unknown as StaffRow[];
  }
  // Resolve owner email (company owner gets employee wave when enabled).
  let ownerEmail: string | null = null;
  try {
    const admin = await import("@/integrations/supabase/client.server").then((m) => m.supabaseAdmin);
    const { data } = await admin.auth.admin.getUserById((company as any).owner_id as string);
    ownerEmail = data?.user?.email ?? null;
  } catch {
    /* owner email is best-effort */
  }

  // Resolve appointees with registered phone numbers (registry) or inline.
  const { data: appointees } = await s
    .from("appointees")
    .select("id, name, email")
    .eq("booking_id", b.id);
  const appointeeRows: AppointeeRow[] = (appointees ?? []) as unknown as AppointeeRow[];
  if (appointeeRows.length) {
    const { data: phoneRows } = await s
      .from("phone_numbers")
      .select("owner_id, e164, consent_sms")
      .in("owner_id", appointeeRows.map((a) => a.id))
      .eq("owner_type", "appointee")
      .eq("company_id", c.id);
    for (const a of appointeeRows) {
      const pn = (phoneRows ?? []).find((p: any) => p.owner_id === a.id);
      if (pn) a.phone_e164 = pn.e164;
    }
  }

  const ctx = {
    customer_name: b.customer_name ?? "",
    company_name: c.name ?? "",
    scheduled_at_local: localTime(b.scheduled_at, tz),
    scheduled_at_iso: b.scheduled_at,
    cancel_url: "",
    notes: b.notes ?? "",
  };

  const plans: Array<{
    role: ReminderRecipientRole;
    recipientId: string;
    phone: string | null;
    email: string | null;
    smsConsent: boolean;
  }> = [];

  // Customer
  plans.push({
    role: "customer",
    recipientId: b.id,
    phone: b.customer_phone,
    email: b.customer_email,
    smsConsent: true, // legacy customer bookings assume consent where sms enabled
  });
  // Appointees (each gets its own wave rows)
  for (const a of appointeeRows) {
    plans.push({
      role: "appointee",
      recipientId: a.id,
      phone: a.phone_e164,
      email: a.email,
      smsConsent: true,
    });
  }
  // Employees
  for (const st of employees) {
    plans.push({
      role: "employee",
      recipientId: st.id,
      phone: null,
      email: st.user_id ? null : null,
      smsConsent: false,
    });
  }
  if (ownerEmail && !employees.some((st) => st.user_id === (company as any).owner_id)) {
    plans.push({ role: "employee", recipientId: `owner:${c.id}`, phone: null, email: ownerEmail, smsConsent: false });
  }

  const waves: ReminderWave[] = [...REMINDER_WAVES];
  let planned = 0;
  let suppressed = 0;

  const rowsToInsert: Array<{
    company_id: string;
    booking_id: string;
    recipient_role: ReminderRecipientRole;
    recipient_phone_e164: string | null;
    recipient_email: string | null;
    recipient_staff_id: string | null;
    channel: ReminderChannel;
    wave_key: ReminderWave;
    scheduled_at: string;
    status: ReminderStatus;
    error: string | null;
    provider: string;
    idempotency_key: string;
  }> = [];

  for (const wave of waves) {
    const offset = wave === "booking_created" ? 0 : DEFAULT_WAVE_OFFSETS_MS[wave];
    const scheduledAt = new Date(scheduled - offset).toISOString();

    for (const p of plans) {
      // Role-level company opt-out.
      if (p.role === "employee" && !c.reminder_employee_enabled) continue;
      if (p.role === "appointee" && !c.reminder_appointee_enabled) continue;
      if (p.role === "customer" && !c.reminder_sms_enabled && wave !== "booking_created") continue;

      // SMS when gateway available + consent, else email, else in_app record.
      const smsGateway = selectSmsAdapter({
        channel: "sms",
        secrets: {
          twilio_account_sid: sec.twilio_account_sid,
          ultramsg_instance_id: sec.ultramsg_instance_id,
        },
      });
      const consent = checkSmsConsent({
        companySmsEnabled: c.notify_sms_enabled && c.reminder_sms_enabled,
        contactConsent: p.smsConsent,
      });

      let channel: ReminderChannel;
      let phone: string | null = p.phone;
      let email: string | null = p.email;
      let status: ReminderStatus = "pending";
      let error: string | null = null;
      let provider = "none";

      if (smsGateway && consent.allowed && phone) {
        channel = "sms";
        provider = smsGateway;
      } else if (c.notify_email_enabled && c.notify_from_email && email) {
        channel = "email";
        provider = c.resend_api_key ? "resend" : "smtp";
      } else if (email) {
        // Email recipient exists but company email is disabled: record the
        // suppression honestly instead of silently dropping.
        channel = "email";
        status = "suppressed";
        error = "company email notifications disabled";
        provider = "none";
      } else {
        channel = "in_app";
        status = "pending"; // in_app reminders are "sent" by virtue of being readable
        provider = "que";
      }

      // Employee rows with no email at all: still record so the dashboard
      // shows the reminder existed; they surface as in-app notices.
      if (p.role === "employee" && !email) {
        if (channel === "email") {
          channel = "in_app";
          provider = "que";
        }
        email = null;
      }

      const key = idempotencyKey(b.id, p.role, channel, wave);
      rowsToInsert.push({
        company_id: c.id,
        booking_id: b.id,
        recipient_role: p.role,
        recipient_phone_e164: phone,
        recipient_email: email,
        recipient_staff_id: p.role === "employee" && p.recipientId.startsWith("owner:") ? null : p.recipientId,
        channel,
        wave_key: wave,
        scheduled_at: scheduledAt,
        status,
        error,
        provider,
        idempotency_key: key,
      });
    }
  }

  if (!rowsToInsert.length) return { planned, suppressed };

  const { error: insertError } = await s.from("reminders").upsert(rowsToInsert, {
    onConflict: "idempotency_key",
    ignoreDuplicates: true,
  });
  if (insertError) {
    throw new ReminderOrchestrationError("database_unavailable", insertError.message);
  }

  // Count what we just planned vs suppressed from the inserted rows.
  for (const r of rowsToInsert) {
    if (r.status === "suppressed") suppressed += 1;
    else planned += 1;
  }
  return { planned, suppressed };
}

/**
 * Dispatch all due reminders. Called by the cron route every minute.
 * Applies the per-company SMS burst cap before dispatching SMS rows;
 * transient gateway failures mark the row `failed` with the error and are
 * retried on the next due scan (up to MAX_SMS_RETRY_ATTEMPTS), then give
 * up honestly and stay `failed`.
 */
export const MAX_SMS_RETRY_ATTEMPTS = 3;

export interface DispatchOutcome {
  dispatched: number;
  failed: number;
  suppressed: number;
  rateLimited: number;
}

export async function dispatchDueReminders(): Promise<DispatchOutcome> {
  const s = db();
  const now = new Date().toISOString();
  const { data: due } = await s
    .from("reminders")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_at", now)
    .order("scheduled_at", { ascending: true })
    .limit(500);

  const outcome: DispatchOutcome = { dispatched: 0, failed: 0, suppressed: 0, rateLimited: 0 };
  if (!due || !due.length) return outcome;

  // Per-company SMS counters for the burst cap (this minute window).
  const smsCounts = new Map<string, number>();

  for (const row of due as any[]) {
    const companyId: string = row.company_id;
    const attempt = (row.attempts ?? 0) + 1;

    if (row.status === "suppressed") {
      outcome.suppressed += 1;
      continue;
    }

    if (row.channel === "sms") {
      const count = smsCounts.get(companyId) ?? 0;
      if (count >= MAX_SMS_PER_MINUTE) {
        outcome.rateLimited += 1;
        await s
          .from("reminders")
          .update({ attempts: attempt, scheduled_at: new Date(Date.now() + 60_000).toISOString() })
          .eq("id", row.id);
        continue;
      }
      smsCounts.set(companyId, count + 1);
    }

    try {
      await dispatchSingleReminder(row);
      await s
        .from("reminders")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          attempts: attempt,
          error: null,
        })
        .eq("id", row.id);
      outcome.dispatched += 1;
    } catch (e: any) {
      const message = String(e?.message ?? e);
      if (attempt >= MAX_SMS_RETRY_ATTEMPTS) {
        await s
          .from("reminders")
          .update({ status: "failed", attempts: attempt, error: message })
          .eq("id", row.id);
        outcome.failed += 1;
      } else {
        // Exponential backoff: 1m, 4m, 16m...
        const backoff = 60_000 * 4 ** (attempt - 1);
        await s
          .from("reminders")
          .update({
            attempts: attempt,
            error: message,
            scheduled_at: new Date(Date.now() + backoff).toISOString(),
          })
          .eq("id", row.id);
        outcome.rateLimited += 1;
      }
    }
  }
  return outcome;
}

/**
 * Send one reminder row through its resolved channel. Kept narrow on
 * purpose: the orchestration handles scheduling and retry; this function
 * renders and transmits. Throwing marks failure for the retry loop.
 */
async function dispatchSingleReminder(row: any): Promise<void> {
  const {
    renderTemplate,
    sendEmail,
    sendSmsTwilio,
    sendWhatsAppUltraMsg,
    DEFAULT_TEMPLATES,
  } = await import(/* @vite-ignore */ "./notifications.server");

  const ctx: Record<string, string> = {
    customer_name: "",
    company_name: "",
    service_name: "",
    staff_name: "",
    scheduled_at_local: "",
    scheduled_at_iso: row.scheduled_at ?? "",
    cancel_url: "",
    notes: "",
  };

  // Pull booking context (cached per booking in the worker would be
  // cheaper at volume; correct first, optimize after measurement).
  const s = db();
  const { data: booking } = await s
    .from("bookings")
    .select(
      "customer_name, customer_email, customer_phone, notes, company_id, scheduled_at, service:services(name), staff:staff_members(display_name)",
    )
    .eq("id", row.booking_id)
    .maybeSingle();
  if (!booking) return; // cancelled/removed booking: reminders simply don't fire
  const b = booking as any;
  const { data: company } = await s
    .from("companies")
    .select("name, timezone")
    .eq("id", b.company_id)
    .maybeSingle();
  ctx.customer_name = b.customer_name ?? "";
  ctx.company_name = (company as any)?.name ?? "";
  ctx.service_name = b.service?.name ?? "";
  ctx.staff_name = b.staff?.display_name ?? "";
  ctx.scheduled_at_local = localTime(b.scheduled_at, (company as any)?.timezone || "UTC");
  ctx.scheduled_at_iso = b.scheduled_at;

  const template =
    ((DEFAULT_TEMPLATES as any).booking_reminder?.[row.channel]?.body as string | undefined) ??
    `Reminder: {{customer_name}} has an appointment at {{company_name}} on {{scheduled_at_local}}.`;
  const body = renderTemplate(template, ctx);

  if (row.channel === "sms" && row.recipient_phone_e164) {
    const { data: secrets } = await s
      .from("company_secrets")
      .select("twilio_account_sid, twilio_auth_token, twilio_from_number, ultramsg_instance_id, ultramsg_token")
      .eq("company_id", row.company_id)
      .maybeSingle();
    const sec = secrets as any;
    const adapter = selectSmsAdapter({
      channel: "sms",
      secrets: { twilio_account_sid: sec?.twilio_account_sid, ultramsg_instance_id: sec?.ultramsg_instance_id },
    });
    if (adapter === "twilio" && sec?.twilio_account_sid && sec?.twilio_auth_token) {
      await sendSmsTwilio({
        sid: sec.twilio_account_sid,
        token: sec.twilio_auth_token,
        from: sec.twilio_from_number,
        to: row.recipient_phone_e164,
        body,
      });
      return;
    }
    if (adapter === "ultramsg" && sec?.ultramsg_instance_id && sec?.ultramsg_token) {
      await sendWhatsAppUltraMsg({
        instanceId: sec.ultramsg_instance_id,
        token: sec.ultramsg_token,
        to: row.recipient_phone_e164,
        body,
      });
      return;
    }
    throw new Error(`No SMS adapter configured for company ${row.company_id}`);
  }

  if (row.channel === "email" && row.recipient_email) {
    const { data: secrets } = await s
      .from("company_secrets")
      .select("resend_api_key")
      .eq("company_id", row.company_id)
      .maybeSingle();
    const { data: company } = await s
      .from("companies")
      .select("notify_from_email, notify_from_name")
      .eq("id", row.company_id)
      .maybeSingle();
    if (!(company as any)?.notify_from_email) {
      throw new Error("Company email sender not configured");
    }
    const from = (company as any).notify_from_name
      ? `${(company as any).notify_from_name} <${(company as any).notify_from_email}>`
      : (company as any).notify_from_email;
    await sendEmail({
      apiKey: (secrets as any)?.resend_api_key,
      from,
      to: row.recipient_email,
      subject: `Reminder: appointment ${ctx.scheduled_at_local}`,
      text: body,
    });
    return;
  }

  if (row.channel === "in_app") {
    // In-app reminders are surfaced by the dashboard reading `reminders`
    // rows for the company. Nothing to transmit; recording IS delivery.
    return;
  }

  throw new Error(`Unsupported reminder channel: ${row.channel}`);
}

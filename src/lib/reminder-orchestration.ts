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
 *      idempotency key (`booking|role|channel|wave`, plus a per-offer scope
 *      for `waitlist_offer` — see `buildReminderIdempotencyKey`). The same
 *      booking can be planned a hundred times and it will only ever send
 *      once per wave. This is the difference between a reminder system and an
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
 *
 * Phase 2.2 (contract 1.1.0) adds the confirm/release vocabulary:
 * `confirm_request` (at creation, customer only) and `confirm_nudge`
 * (2h before the confirm deadline, customer only) are planned by
 * `planReminderWaves` alongside the legacy waves. `release_notice` and
 * `waitlist_offer` are queued by the confirm-release sweep (they are not
 * known at creation time) via `queueReminderRow`. All four go through the
 * same dispatch loop, consent gate, and retry policy as the legacy waves.
 */
import {
  createServiceClient,
  resolveServiceRoleConfig,
  type SupabaseDatabaseClient,
} from "@/integrations/supabase/shared-client";
import type { Json } from "@/integrations/supabase/types";

import { selectSmsAdapter, checkSmsConsent } from "./sms-gateway";
import {
  computeNudgeAt,
  manageBookingUrl,
  resolvePublicBaseUrl,
  waitlistOfferUrl,
} from "./confirm-release-config";

export const REMINDER_ORCHESTRATION_CONTRACT_VERSION = "1.1.0" as const;

export type ReminderWave =
  | "booking_created"
  | "day_before"
  | "two_hours"
  | "confirm_request"
  | "confirm_nudge"
  | "release_notice"
  | "waitlist_offer";

export type ReminderRecipientRole = "customer" | "appointee" | "employee";

export type ReminderChannel = "sms" | "whatsapp" | "email" | "voice" | "in_app";

export type ReminderStatus = "pending" | "sent" | "failed" | "suppressed" | "cancelled";

export const REMINDER_WAVES: readonly ReminderWave[] = [
  "booking_created",
  "day_before",
  "two_hours",
  "confirm_request",
  "confirm_nudge",
  "release_notice",
  "waitlist_offer",
] as const;

/**
 * The waves `planReminderWaves` plans at booking creation. `release_notice`
 * and `waitlist_offer` are not known at creation time; the confirm-release
 * sweep queues them with `queueReminderRow` when the event happens.
 */
export const PLANNED_WAVES: readonly ReminderWave[] = [
  "booking_created",
  "day_before",
  "two_hours",
  "confirm_request",
  "confirm_nudge",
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
 *  orchestration uses the explicit offsets below). The 2.2 waves do not
 *  use fixed offsets: confirm_request fires at creation and confirm_nudge
 *  is deadline-relative, so they are scheduled in `planReminderWaves`. */
export const DEFAULT_WAVE_OFFSETS_MS: Record<"day_before" | "two_hours", number> = {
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
  management_token: string;
  confirm_deadline: string | null;
}

interface CompanyRow {
  id: string;
  owner_id: string;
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
  twilio_account_sid: string | null;
  twilio_auth_token: string | null;
  twilio_from_number: string | null;
  sms_gateway: string | null;
}

interface SecretsRow {
  twilio_account_sid: string | null;
  twilio_auth_token: string | null;
  twilio_from_number: string | null;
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

interface ReminderRow {
  id: string;
  booking_id: string;
  company_id: string;
  channel: string;
  wave_key: string;
  recipient_phone_e164: string | null;
  recipient_email: string | null;
  scheduled_at: string;
  payload: Json;
}

interface DispatchBookingRow {
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  notes: string | null;
  company_id: string;
  scheduled_at: string;
  service: { name: string | null } | null;
  staff: { display_name: string | null } | null;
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

function db(): SupabaseDatabaseClient {
  const config = resolveServiceRoleConfig();
  if (!config) {
    throw new ReminderOrchestrationError(
      "database_unavailable",
      "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured",
    );
  }
  return createServiceClient(config);
}

/**
 * Idempotency key for a reminder row (`booking|role|channel|wave`).
 * The key deliberately contains NO recipient: the same booking is planned
 * once per wave, and re-planning is a no-op — that is what stops the
 * reminder system from becoming a spam cannon.
 *
 * One exception (F3): a `waitlist_offer` is addressed to a WAITER, not to
 * the freed booking's customer, and the same freed slot is offered to a
 * second waiter when the first offer expires (or to the same waiter
 * again after expiry). Without a per-offer scope the second waiter's
 * row collides with the first waiter's key and the upsert silently
 * drops it — the waiter is marked `notified` and never told. Pass
 * `scope` (e.g. `entry:<waitlist-entry-id>:<offer-expiry>`) for
 * recipient-scoped waves; confirm/release waves pass no scope, so their
 * keys — and their dedup behaviour — are unchanged.
 */
export function buildReminderIdempotencyKey(
  bookingId: string,
  role: ReminderRecipientRole,
  channel: ReminderChannel,
  wave: ReminderWave,
  scope?: string | null,
): string {
  const base = `${bookingId}|${role}|${channel}|${wave}`;
  return scope ? `${base}|${scope}` : base;
}

function idempotencyKey(
  bookingId: string,
  role: ReminderRecipientRole,
  channel: ReminderChannel,
  wave: ReminderWave,
  scope?: string | null,
): string {
  return buildReminderIdempotencyKey(bookingId, role, channel, wave, scope);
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
    throw new ReminderOrchestrationError(
      "booking_not_found",
      `Booking ${bookingId} not found or cancelled`,
    );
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
    const admin = await import("@/integrations/supabase/client.server").then(
      (m) => m.supabaseAdmin,
    );
    const { data } = await admin.auth.admin.getUserById(c.owner_id as string);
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
      .in(
        "owner_id",
        appointeeRows.map((a) => a.id),
      )
      .eq("owner_type", "appointee")
      .eq("company_id", c.id);
    for (const a of appointeeRows) {
      const pn = (phoneRows ?? []).find((p) => p.owner_id === a.id);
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
  if (ownerEmail && !employees.some((st) => st.user_id === c.owner_id)) {
    plans.push({
      role: "employee",
      recipientId: `owner:${c.id}`,
      phone: null,
      email: ownerEmail,
      smsConsent: false,
    });
  }

  const waves: ReminderWave[] = [...PLANNED_WAVES];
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
    payload: Json;
  }> = [];

  // 2.2 confirm links go in the row payload so dispatch can render them
  // without re-deriving the URL. The base URL comes from env (staging
  // must point it at the staging host — see confirm-release-config).
  const confirmUrl =
    b.management_token && c.slug
      ? manageBookingUrl(resolvePublicBaseUrl(), c.slug, b.management_token)
      : "";

  for (const wave of waves) {
    // A confirmed booking never needs a confirm request or nudge
    // (e.g. a waitlist accept confirms immediately, then plans waves).
    const isConfirmWave = wave === "confirm_request" || wave === "confirm_nudge";
    if (isConfirmWave && b.status === "confirmed") continue;

    // 2.2 waves have their own schedule: confirm_request fires at
    // creation, confirm_nudge 2h before the confirm deadline (never in
    // the past — a deadline inside the nudge lead sends immediately).
    // A booking with no confirm deadline gets no nudge.
    let scheduledAt: string;
    if (wave === "confirm_request") {
      scheduledAt = new Date().toISOString();
    } else if (wave === "confirm_nudge") {
      if (!b.confirm_deadline) continue;
      scheduledAt = computeNudgeAt(b.confirm_deadline).toISOString();
    } else if (wave === "booking_created") {
      scheduledAt = new Date(scheduled).toISOString();
    } else if (wave === "day_before" || wave === "two_hours") {
      scheduledAt = new Date(scheduled - DEFAULT_WAVE_OFFSETS_MS[wave]).toISOString();
    } else {
      // release_notice / waitlist_offer are queued by the sweep, never planned.
      continue;
    }

    for (const p of plans) {
      // 2.2 confirm waves are customer-only: staff/appointees do not
      // confirm the customer's booking.
      if (isConfirmWave && p.role !== "customer") continue;

      // Role-level company opt-out. The confirm waves are the booking
      // lifecycle itself, not a marketing reminder: they are not gated
      // on reminder_sms_enabled (the channel resolver still falls back
      // to email / in-app when SMS is unavailable).
      if (p.role === "employee" && !c.reminder_employee_enabled) continue;
      if (p.role === "appointee" && !c.reminder_appointee_enabled) continue;
      if (
        p.role === "customer" &&
        !c.reminder_sms_enabled &&
        wave !== "booking_created" &&
        !isConfirmWave
      )
        continue;

      // SMS when gateway available + consent, else email, else in_app record.
      const smsGateway = selectSmsAdapter({
        channel: "sms",
        secrets: { twilio_account_sid: sec.twilio_account_sid },
      });
      const consent = checkSmsConsent({
        companySmsEnabled: c.notify_sms_enabled && c.reminder_sms_enabled,
        contactConsent: p.smsConsent,
      });

      let channel: ReminderChannel;
      const phone: string | null = p.phone;
      let email: string | null = p.email;
      let status: ReminderStatus = "pending";
      let error: string | null = null;
      let provider = "none";

      if (smsGateway && consent.allowed && phone) {
        channel = "sms";
        provider = smsGateway;
      } else if (c.notify_email_enabled && c.notify_from_email && email) {
        channel = "email";
        provider = "smtp";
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
        // 2.2 fix (Phase 15 bug, first exposed by 2.2 — the first live
        // caller of planReminderWaves): recipient_staff_id is a foreign
        // key to staff_members, so it may only carry a staff id. The
        // customer plan's recipientId is the booking id and the appointee
        // plan's is the appointee id; stuffing either into this column
        // violated reminders_recipient_staff_id_fkey and failed the
        // whole upsert, so no waves were ever planned. Only employee
        // plans (real staff ids) set it; everyone else is null.
        recipient_staff_id:
          p.role === "employee" && !p.recipientId.startsWith("owner:") ? p.recipientId : null,
        channel,
        wave_key: wave,
        scheduled_at: scheduledAt,
        status,
        error,
        provider,
        idempotency_key: key,
        payload: isConfirmWave && confirmUrl ? { confirm_url: confirmUrl } : {},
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
 * Re-plan reminder waves for a booking whose time moved (reschedule).
 * planReminderWaves alone is a no-op on a re-plan — its idempotency keys
 * (booking|role|channel|wave) carry no time, so the upsert ignores the
 * new rows. This drops only the rows that have NOT been sent yet
 * (status pending: their scheduled times were computed from the old
 * appointment and the old confirm deadline) and then re-plans from the
 * booking's current time and deadline. Sent / failed / suppressed /
 * cancelled rows stay as the audit history: a confirm request that
 * already went out is not sent twice, and a suppression reason is not
 * erased by the move. A wave that was pending is re-planned with its new
 * time, including the deadline-relative confirm nudge.
 */
export async function replanReminderWaves(bookingId: string): Promise<{
  planned: number;
  suppressed: number;
}> {
  const s = db();
  const { error: deleteError } = await s
    .from("reminders")
    .delete()
    .eq("booking_id", bookingId)
    .eq("status", "pending");
  if (deleteError) {
    throw new ReminderOrchestrationError("database_unavailable", deleteError.message);
  }
  return planReminderWaves(bookingId);
}

/**
 * Queue a single event-driven reminder row (Phase 2.2: release_notice,
 * waitlist_offer). These are not known at creation time, so the sweep
 * queues them when the event happens. Idempotent on the same key: a
 * repeated sweep run upserts nothing new. The payload carries the action
 * link (accept_url) and any recipient override (e.g. the waiter's name
 * for a waitlist offer, which differs from the freed booking's customer).
 * The provider label mirrors `planReminderWaves` (resolved adapter, or
 * the email/in-app fallback); dispatch resolves the adapter again at
 * send time, so a label mismatch can never misroute a message.
 *
 * `keyScope` scopes the idempotency key to one recipient/offer (F3):
 * a waitlist offer passes `entry:<waitlist-entry-id>:<offer-expiry>` so
 * a re-offer to a second waiter — or to the same waiter after the first
 * offer expired — gets its own row instead of colliding with the first
 * waiter's. A release-notice retry passes `retry:1` (F9, bounded to one
 * reconciled retry). Confirm waves never pass a scope.
 */
export async function queueReminderRow(opts: {
  companyId: string;
  bookingId: string;
  role: ReminderRecipientRole;
  channel: ReminderChannel;
  wave: ReminderWave;
  recipientPhone: string | null;
  recipientEmail: string | null;
  payload?: Json;
  scheduledAt?: string;
  keyScope?: string | null;
}): Promise<boolean> {
  const s = db();
  const key = idempotencyKey(opts.bookingId, opts.role, opts.channel, opts.wave, opts.keyScope);

  let provider = "que";
  if (opts.channel === "sms") {
    const { data: secrets } = await s
      .from("company_secrets")
      .select("twilio_account_sid")
      .eq("company_id", opts.companyId)
      .maybeSingle();
    provider =
      selectSmsAdapter({
        channel: "sms",
        secrets: { twilio_account_sid: secrets?.twilio_account_sid ?? null },
      }) ?? "none";
  } else if (opts.channel === "email") {
    // SMTP is the only email transport (Resend removed 2026-12-12).
    provider = "smtp";
  } else if (opts.channel === "whatsapp") {
    provider = "meta_whatsapp";
  }

  const { error } = await s.from("reminders").upsert(
    {
      company_id: opts.companyId,
      booking_id: opts.bookingId,
      recipient_role: opts.role,
      recipient_phone_e164: opts.recipientPhone,
      recipient_email: opts.recipientEmail,
      recipient_staff_id: null,
      channel: opts.channel,
      wave_key: opts.wave,
      scheduled_at: opts.scheduledAt ?? new Date().toISOString(),
      status: "pending",
      error: null,
      provider,
      idempotency_key: key,
      payload: opts.payload ?? {},
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true },
  );
  if (error) {
    throw new ReminderOrchestrationError("database_unavailable", error.message);
  }
  return true;
}

/**
 * Dispatch all due reminders. Called by the confirm-release cron route
 * (every 5 minutes on staging — the only QUE cron timer). Applies the
 * per-company SMS burst cap before dispatching SMS rows; transient
 * gateway failures mark the row `failed` with the error and are
 * retried on the next due scan (up to MAX_SMS_RETRY_ATTEMPTS), then give
 * up honestly and stay `failed`.
 */
export const MAX_SMS_RETRY_ATTEMPTS = 3;

export interface DispatchOutcome {
  dispatched: number;
  failed: number;
  suppressed: number;
  rateLimited: number;
  /** True when the due scan hit its row limit (F10) — some due rows were
   *  left for the next pass instead of being silently skipped. */
  truncated: boolean;
}

/**
 * F15 staleness guard for a `waitlist_offer` reminder row, mirroring the
 * confirm-wave guard below. A queued offer SMS must not be sent after
 * the offer stopped being live: the waiter accepted, declined, let it
 * expire, or was re-queued and the slot was re-offered to someone else
 * (the re-offer carries its own reminder row). Pure, so it is unit-
 * testable; dispatch loads the entry and calls it. Rows queued before
 * the payload carried `waitlist_entry_id` cannot be checked and are
 * left to send (they age out with the offer).
 */
export function isWaitlistOfferReminderStale(
  row: { booking_id: string; payload?: Json | null },
  entry: {
    status: string;
    offer_expires_at: string | null;
    offered_booking_id: string | null;
  } | null,
  now: Date = new Date(),
): boolean {
  if (!entry) return true;
  if (entry.status !== "notified") return true;
  if (!entry.offered_booking_id || entry.offered_booking_id !== row.booking_id) return true;
  if (!entry.offer_expires_at) return true;
  return new Date(entry.offer_expires_at).getTime() <= now.getTime();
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

  const outcome: DispatchOutcome = {
    dispatched: 0,
    failed: 0,
    suppressed: 0,
    rateLimited: 0,
    truncated: (due?.length ?? 0) >= 500,
  };
  if (!due || !due.length) return outcome;

  // Per-company SMS counters for the burst cap (this minute window).
  const smsCounts = new Map<string, number>();

  for (const row of due) {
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

    // 2.2: a confirm request/nudge for a booking that is no longer
    // pending is stale — the customer already confirmed (or the booking
    // was cancelled/released). Cancel the row instead of sending a
    // confusing "please confirm" for a settled booking.
    if (row.wave_key === "confirm_request" || row.wave_key === "confirm_nudge") {
      const { data: bk } = await s
        .from("bookings")
        .select("status")
        .eq("id", row.booking_id)
        .maybeSingle();
      if (bk && bk.status !== "pending") {
        await s
          .from("reminders")
          .update({ status: "cancelled", error: `booking ${bk.status}` })
          .eq("id", row.id);
        outcome.suppressed += 1;
        continue;
      }
    }

    // F15: a waitlist offer for an entry that no longer holds a live
    // offer for this booking is stale — the waiter accepted, declined,
    // let it expire, or the slot was re-offered. Cancel the row instead
    // of sending an offer link that resolves to `unavailable`.
    if (row.wave_key === "waitlist_offer") {
      const entryId =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>).waitlist_entry_id
          : undefined;
      if (typeof entryId === "string" && entryId.length > 0) {
        const { data: entry } = await s
          .from("waitlist")
          .select("status, offer_expires_at, offered_booking_id")
          .eq("id", entryId)
          .maybeSingle();
        if (
          isWaitlistOfferReminderStale(
            row,
            (entry ?? null) as {
              status: string;
              offer_expires_at: string | null;
              offered_booking_id: string | null;
            } | null,
            new Date(now),
          )
        ) {
          await s
            .from("reminders")
            .update({ status: "cancelled", error: "waitlist offer no longer live" })
            .eq("id", row.id);
          outcome.suppressed += 1;
          continue;
        }
      }
    }

    try {
      // Router report: `sent` records the provider message id (Twilio SID /
      // Meta wamid) as the delivery receipt. `suppressed`/`unsupported`
      // (provider disabled — the default — not configured, company
      // preference off) are TERMINAL: recorded once, never retried.
      // `failed` throws into the retry/backoff path below.
      const report = await dispatchSingleReminder(row);
      if (report.status === "failed") {
        throw new Error(report.error ?? "provider send failed");
      }
      if (report.status === "suppressed" || report.status === "unsupported") {
        await s
          .from("reminders")
          .update({
            status: "suppressed",
            attempts: attempt,
            error: report.error ?? report.status,
            provider: report.providerId,
          })
          .eq("id", row.id);
        outcome.suppressed += 1;
        continue;
      }
      await s
        .from("reminders")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          attempts: attempt,
          error: null,
          provider: report.providerId,
          ...(report.externalId ? { provider_message_id: report.externalId } : {}),
        })
        .eq("id", row.id);
      outcome.dispatched += 1;
    } catch (e: unknown) {
      const message = String((e as { message?: unknown } | null | undefined)?.message ?? e);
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
 * Send one reminder row through the notification router. Kept narrow on
 * purpose: the orchestration handles scheduling and retry; this function
 * renders, resolves credentials/preferences, and routes. It returns the
 * router's DeliveryReport — `failed` drives retry, `suppressed` /
 * `unsupported` are terminal (provider off by default, not configured,
 * or company preference off), `sent` carries the provider message id.
 *
 * Both enable layers must allow a send: the platform provider switch
 * (checked inside the router, default OFF) AND the company's
 * notify_*_enabled preference (checked here).
 */
async function dispatchSingleReminder(
  row: ReminderRow,
): Promise<import("./notification-router").DeliveryReport> {
  const { renderTemplate, DEFAULT_TEMPLATES } = await import("./notifications.server");
  const { dispatchNotification } = await import("./notification-adapters.server");
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  const payloadStr = (k: string): string | undefined =>
    typeof payload[k] === "string" && (payload[k] as string).length > 0
      ? (payload[k] as string)
      : undefined;

  const ctx: Record<string, string> = {
    customer_name: "",
    company_name: "",
    service_name: "",
    staff_name: "",
    scheduled_at_local: "",
    scheduled_at_iso: row.scheduled_at ?? "",
    cancel_url: "",
    confirm_url: "",
    accept_url: "",
    notes: "",
  };

  const s = db();
  const { data: booking } = await s
    .from("bookings")
    .select(
      "customer_name, customer_email, customer_phone, notes, company_id, scheduled_at, service:services(name), staff:staff_members(display_name)",
    )
    .eq("id", row.booking_id)
    .maybeSingle();
  if (!booking) {
    // Cancelled/removed booking: reminders simply don't fire (as before,
    // the row settles without a send).
    return {
      status: "sent",
      channel: "email",
      providerId: row.channel === "in_app" ? "que" : "none",
      externalId: null,
    };
  }
  const b = booking as unknown as DispatchBookingRow;
  const { data: company } = await s
    .from("companies")
    .select(
      "name, timezone, notify_email_enabled, notify_sms_enabled, notify_whatsapp_enabled, notify_from_email, notify_from_name",
    )
    .eq("id", b.company_id)
    .maybeSingle();
  ctx.customer_name = b.customer_name ?? "";
  ctx.company_name = company?.name ?? "";
  ctx.service_name = b.service?.name ?? "";
  ctx.staff_name = b.staff?.display_name ?? "";
  ctx.scheduled_at_local = localTime(b.scheduled_at, company?.timezone || "UTC");
  ctx.scheduled_at_iso = b.scheduled_at;

  for (const k of ["customer_name", "confirm_url", "accept_url", "scheduled_at_local"]) {
    const v = payloadStr(k);
    if (v !== undefined) ctx[k] = v;
  }

  // Manual waitlist offers (20261215160000) deliberately store no
  // accept_url in the payload: the notify_token is a bearer credential
  // and reminders rows are member-readable. Build the link here, at
  // dispatch time, from the entry the payload names. Sweep-queued rows
  // already carry accept_url and are untouched.
  if (row.wave_key === "waitlist_offer" && !ctx.accept_url) {
    const entryId = payloadStr("waitlist_entry_id");
    if (entryId) {
      const { data: entry } = await s
        .from("waitlist")
        .select("customer_name, notify_token")
        .eq("id", entryId)
        .maybeSingle();
      const token = (entry as { notify_token?: string | null } | null)?.notify_token;
      if (token) ctx.accept_url = waitlistOfferUrl(resolvePublicBaseUrl(), token);
      const waiterName = (entry as { customer_name?: string | null } | null)?.customer_name;
      if (waiterName) ctx.customer_name = waiterName;
    }
  }

  const templateKey =
    row.wave_key === "confirm_request"
      ? "booking_confirm_request"
      : row.wave_key === "confirm_nudge"
        ? "booking_confirm_nudge"
        : row.wave_key === "release_notice"
          ? "booking_release_notice"
          : row.wave_key === "waitlist_offer"
            ? "waitlist_offer"
            : "booking_reminder";
  const template =
    ((DEFAULT_TEMPLATES as unknown as Record<string, Record<string, { body?: string }>>)[
      templateKey
    ]?.[row.channel]?.body as string | undefined) ??
    `Reminder: {{customer_name}} has an appointment at {{company_name}} on {{scheduled_at_local}}.`;
  const body = renderTemplate(template, ctx);

  const companyDisabled = (
    channel: "email" | "sms" | "whatsapp",
  ): import("./notification-router").DeliveryReport => ({
    status: "suppressed",
    channel,
    providerId: "none",
    error: `company_disabled:${channel}`,
  });

  if (row.channel === "sms" && row.recipient_phone_e164) {
    if (!company?.notify_sms_enabled) return companyDisabled("sms");
    const { data: secrets } = await s
      .from("company_secrets")
      .select("twilio_account_sid, twilio_auth_token, twilio_from_number")
      .eq("company_id", row.company_id)
      .maybeSingle();
    return dispatchNotification(
      { channel: "sms", to: row.recipient_phone_e164, body, idempotencyKey: row.id },
      {
        companyId: row.company_id,
        twilio: {
          accountSid: secrets?.twilio_account_sid,
          authToken: secrets?.twilio_auth_token,
          fromNumber: secrets?.twilio_from_number,
        },
      },
    );
  }

  if (row.channel === "whatsapp" && row.recipient_phone_e164) {
    if (!company?.notify_whatsapp_enabled) return companyDisabled("whatsapp");
    const providerSecrets = await loadProviderSecrets(row.company_id);
    return dispatchNotification(
      {
        channel: "whatsapp",
        to: row.recipient_phone_e164,
        body,
        idempotencyKey: row.id,
        template: {
          name: providerSecrets?.meta_whatsapp_template_name ?? "",
          language: providerSecrets?.meta_whatsapp_template_language ?? "en_US",
          parameters: {
            customer_name: ctx.customer_name,
            company_name: ctx.company_name,
            service_name: ctx.service_name,
            staff_name: ctx.staff_name,
            scheduled_at_local: ctx.scheduled_at_local,
            confirm_url: ctx.confirm_url,
            accept_url: ctx.accept_url,
          },
        },
      },
      {
        companyId: row.company_id,
        metaWhatsapp: {
          accessToken: providerSecrets?.metaWhatsappToken,
          phoneNumberId: providerSecrets?.meta_whatsapp_phone_number_id,
          templateName: providerSecrets?.meta_whatsapp_template_name,
          templateLanguage: providerSecrets?.meta_whatsapp_template_language,
        },
      },
    );
  }

  if (row.channel === "email" && row.recipient_email) {
    if (company?.notify_email_enabled === false) return companyDisabled("email");
    if (!company?.notify_from_email) {
      return {
        status: "suppressed",
        channel: "email",
        providerId: "none",
        error: "provider_not_configured:email",
      };
    }
    const from = company.notify_from_name
      ? `${company.notify_from_name} <${company.notify_from_email}>`
      : company.notify_from_email;
    const subject =
      row.wave_key === "confirm_request"
        ? `Please confirm your booking — ${ctx.company_name}`
        : row.wave_key === "confirm_nudge"
          ? `Reminder: confirm your booking — ${ctx.company_name}`
          : row.wave_key === "release_notice"
            ? `Your booking was released — ${ctx.company_name}`
            : row.wave_key === "waitlist_offer"
              ? `A spot opened up — ${ctx.company_name}`
              : `Reminder: appointment ${ctx.scheduled_at_local}`;
    return dispatchNotification(
      { channel: "email", to: row.recipient_email, from, subject, body, idempotencyKey: row.id },
      { companyId: row.company_id },
    );
  }

  if (row.channel === "in_app") {
    // In-app reminders are surfaced by the dashboard reading `reminders`
    // rows for the company. Nothing to transmit; recording IS delivery.
    return { status: "sent", channel: "email", providerId: "que", externalId: null };
  }

  return {
    status: "unsupported",
    channel: "email",
    providerId: "none",
    error: `unsupported_reminder_channel:${row.channel}`,
  };
}

interface ProviderSecretsRow {
  meta_whatsapp_phone_number_id: string | null;
  meta_whatsapp_template_name: string | null;
  meta_whatsapp_template_language: string | null;
  metaWhatsappToken: string | null;
}

/**
 * Load Meta WhatsApp config from the service-role-only provider-secrets
 * table (migration 20261212090000), decrypting the token server-side.
 * A missing table (migration not yet applied) or missing row means
 * "not configured" — fail closed, never crash dispatch.
 */
async function loadProviderSecrets(companyId: string): Promise<ProviderSecretsRow | null> {
  try {
    const s = db();
    const { data, error } = await s
      .from("company_notification_provider_secrets" as never)
      .select(
        "encrypted_meta_whatsapp_access_token, meta_whatsapp_phone_number_id, meta_whatsapp_template_name, meta_whatsapp_template_language" as never,
      )
      .eq("company_id" as never, companyId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as unknown as {
      encrypted_meta_whatsapp_access_token: string | null;
      meta_whatsapp_phone_number_id: string | null;
      meta_whatsapp_template_name: string | null;
      meta_whatsapp_template_language: string | null;
    };
    let token: string | null = null;
    if (row.encrypted_meta_whatsapp_access_token) {
      const { decryptSecret } = await import("./secret-encryption.server");
      token = decryptSecret(row.encrypted_meta_whatsapp_access_token);
    }
    return { ...row, metaWhatsappToken: token };
  } catch {
    return null;
  }
}

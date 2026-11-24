/**
 * Phase 2.2 — confirm / release / waitlist backfill.
 *
 * The sweep (`runConfirmReleaseSweep`) is the live trigger for the 2.2
 * lifecycle. It runs on the new cron route (same bearer-secret pattern as
 * cron.workflows) and, in order:
 *
 *   1. Releases pending bookings whose confirm deadline has passed
 *      (service-role-only RPC; the release writes a system lifecycle
 *      event — the capture trigger still records the booking_cancelled
 *      intent) and queues a `release_notice` for each released booking.
 *   2. Marks confirmed bookings whose appointment ended more than the
 *      no-show grace ago as `no_show` (system RPC + system lifecycle
 *      event). No automatic completion: attendance cannot be inferred
 *      from time passing, so `completed` stays operator-only.
 *   3. Returns expired waitlist offers to `waiting` (keeping queue
 *      position) and offers freed slots — from ANY recent cancellation,
 *      not just 2.2 releases — to the oldest matching waiter, after
 *      confirming the slot is actually free through the authoritative
 *      availability evaluator.
 *   4. Dispatches everything due (confirm requests/nudges + the rows
 *      queued above) through the reminder orchestrator.
 *
 * Coordination with the workflows cron (step 3, waitlist auto-promote):
 * both paths move an entry `waiting -> notified`, so neither can
 * double-offer the same waiter — step 3 only notifies `waiting` entries
 * and the sweep only offers to `waiting` entries. A slot that already
 * has a live 2.2 offer is skipped. The accept path is the concurrency
 * guard: two offers for one slot resolve at admission (first accept
 * wins; the second gets `unavailable` and the entry re-queues).
 *
 * All database access goes through `ConfirmReleaseStore`, so the logic
 * is unit-testable with an in-memory fake; the default store is the
 * service-role client. All sends go through the reminder orchestrator —
 * this module never calls Twilio directly.
 */
import {
  createServiceClient,
  resolveServiceRoleConfig,
  type SupabaseDatabaseClient,
} from "@/integrations/supabase/shared-client";
import type { Json } from "@/integrations/supabase/types";
import { queryAuthoritativeSlots } from "./availability-authority.server";
import {
  dispatchDueReminders,
  queueReminderRow,
  type ReminderChannel,
} from "./reminder-orchestration";
import { checkSmsConsent, selectSmsAdapter } from "./sms-gateway";
import {
  computeConfirmDeadline,
  computeOfferExpiry,
  getConfirmReleaseConfig,
  isOfferLive,
  isReleaseDue,
  resolvePublicBaseUrl,
  waitlistOfferUrl,
} from "./confirm-release-config";

/** How far back the sweep looks for freed slots (cancellations). */
export const FREED_SLOT_LOOKBACK_MINUTES = 60;

/**
 * Automatic no-show grace (Finding 5). A confirmed booking whose
 * appointment ended more than this long ago is a no-show. 60 minutes is
 * the existing grace convention (the confirm-deadline floor and the
 * freed-slot lookback are both 60 minutes): it absorbs late arrivals
 * and clock skew without letting a stale confirmed booking sit forever.
 * The sweep only lists candidates; the system RPC re-validates the rule
 * under the shared per-booking lock.
 */
export const NO_SHOW_GRACE_MINUTES = 60;

export interface SweepBookingRow {
  id: string;
  company_id: string;
  service_id: string | null;
  staff_id: string | null;
  scheduled_at: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  management_token: string;
  confirm_deadline: string | null;
  status: string;
  service_name?: string | null;
  staff_name?: string | null;
}

export interface SweepCompanyRow {
  id: string;
  slug: string | null;
  name: string | null;
  timezone: string | null;
  notify_sms_enabled: boolean | null;
  reminder_sms_enabled: boolean | null;
  notify_email_enabled: boolean | null;
  confirm_deadline_hours: number | null;
  waitlist_hold_minutes: number | null;
}

/** A confirmed booking past its scheduled end; the sweep may no-show it. */
export interface NoShowCandidateRow extends SweepBookingRow {
  service_duration_minutes: number | null;
}

export interface WaitlistEntryRow {
  id: string;
  company_id: string;
  service_id: string;
  staff_id: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  preferred_from: string | null;
  preferred_to: string | null;
  status: string;
  notified_at: string | null;
  notify_token: string | null;
  offer_expires_at: string | null;
  offered_booking_id: string | null;
  created_at: string;
}

export interface AdmissionArgs {
  companyId: string;
  serviceId: string;
  staffId: string;
  scheduledAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  idempotencyKey: string;
  confirmDeadline: string;
}

export interface QueueReminderOpts {
  companyId: string;
  bookingId: string;
  role: "customer";
  channel: ReminderChannel;
  wave: "release_notice" | "waitlist_offer";
  recipientPhone: string | null;
  recipientEmail: string | null;
  payload?: Json;
}

export interface ConfirmReleaseStore {
  listOverdueBookings(nowIso: string, limit: number): Promise<SweepBookingRow[]>;
  releaseBooking(bookingId: string): Promise<{ released: boolean }>;
  listNoShowCandidates(nowIso: string, limit: number): Promise<NoShowCandidateRow[]>;
  markNoShow(bookingId: string): Promise<{ marked: boolean }>;
  listStaleOffers(nowIso: string, limit: number): Promise<WaitlistEntryRow[]>;
  updateWaitlistEntry(id: string, patch: Partial<WaitlistEntryRow>): Promise<void>;
  listRecentCancellations(sinceIso: string, limit: number): Promise<SweepBookingRow[]>;
  listLiveOffersForBooking(bookingId: string, nowIso: string): Promise<WaitlistEntryRow[]>;
  listWaitingEntries(companyId: string, serviceId: string): Promise<WaitlistEntryRow[]>;
  loadCompany(companyId: string): Promise<SweepCompanyRow | null>;
  loadSecrets(
    companyId: string,
  ): Promise<{ twilio_account_sid: string | null; ultramsg_instance_id: string | null } | null>;
  loadBooking(bookingId: string): Promise<SweepBookingRow | null>;
  loadWaitlistEntryByToken(token: string): Promise<WaitlistEntryRow | null>;
  admitBooking(args: AdmissionArgs): Promise<{ id: string; scheduled_at: string }>;
  confirmBooking(token: string): Promise<{ alreadyConfirmed: boolean }>;
  planWaves(bookingId: string): Promise<void>;
  queueReminder(opts: QueueReminderOpts): Promise<boolean>;
  dispatchDue(): Promise<{ dispatched: number; failed: number }>;
  slotIsFree(args: {
    companyId: string;
    serviceId: string;
    staffId: string;
    date: string;
    scheduledAt: string;
  }): Promise<boolean>;
}

export interface SweepOutcome {
  released: number;
  releaseNotices: number;
  noShow: number;
  offersExpired: number;
  offersMade: number;
  dispatched: number;
  failed: number;
  errors: string[];
}

const BOOKING_SELECT =
  "id, company_id, service_id, staff_id, scheduled_at, customer_name, customer_email, customer_phone, management_token, confirm_deadline, status";

function serviceDb(): SupabaseDatabaseClient {
  const config = resolveServiceRoleConfig();
  if (!config) {
    throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  return createServiceClient(config);
}

/** Default store: the service-role client. All reads/writes bypass RLS. */
export function serviceStore(): ConfirmReleaseStore {
  const s = serviceDb();
  return {
    async listOverdueBookings(nowIso, limit) {
      const { data, error } = await s
        .from("bookings")
        .select(BOOKING_SELECT)
        .eq("status", "pending")
        .not("confirm_deadline", "is", null)
        .lte("confirm_deadline", nowIso)
        .order("confirm_deadline", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as SweepBookingRow[];
    },
    async releaseBooking(bookingId) {
      const { data, error } = await (s as any).rpc("release_unconfirmed_booking", {
        _booking_id: bookingId,
      });
      if (error) throw error;
      return { released: Boolean((data as any)?.released) };
    },
    async listNoShowCandidates(nowIso, limit) {
      const { data, error } = await s
        .from("bookings")
        .select(`${BOOKING_SELECT}, service:services(duration_minutes)`)
        .eq("status", "confirmed")
        .order("scheduled_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      const nowMs = new Date(nowIso).getTime();
      return (
        (data ?? []) as unknown as Array<
          SweepBookingRow & { service?: { duration_minutes?: number | null } | null }
        >
      )
        .map((row) => ({
          ...row,
          service_duration_minutes: row.service?.duration_minutes ?? null,
        }))
        .filter((row) => {
          const endMs =
            new Date(row.scheduled_at).getTime() +
            (row.service_duration_minutes ?? 30) * 60_000;
          return nowMs >= endMs + NO_SHOW_GRACE_MINUTES * 60_000;
        });
    },
    async markNoShow(bookingId) {
      const { data, error } = await (s as any).rpc("mark_booking_no_show_system", {
        _booking_id: bookingId,
      });
      if (error) throw error;
      return { marked: Boolean((data as any)?.marked) };
    },
    async listStaleOffers(nowIso, limit) {
      const { data, error } = await s
        .from("waitlist")
        .select("*")
        .eq("status", "notified")
        .not("offer_expires_at", "is", null)
        .lte("offer_expires_at", nowIso)
        .order("offer_expires_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as WaitlistEntryRow[];
    },
    async updateWaitlistEntry(id, patch) {
      const { error } = await s.from("waitlist").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    async listRecentCancellations(sinceIso, limit) {
      const { data, error } = await s
        .from("bookings")
        .select(BOOKING_SELECT)
        .eq("status", "cancelled")
        .gte("updated_at", sinceIso)
        .order("updated_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as SweepBookingRow[];
    },
    async listLiveOffersForBooking(bookingId, nowIso) {
      const { data, error } = await s
        .from("waitlist")
        .select("*")
        .eq("offered_booking_id", bookingId)
        .eq("status", "notified")
        .gt("offer_expires_at", nowIso)
        .limit(10);
      if (error) throw error;
      return (data ?? []) as unknown as WaitlistEntryRow[];
    },
    async listWaitingEntries(companyId, serviceId) {
      const { data, error } = await s
        .from("waitlist")
        .select("*")
        .eq("company_id", companyId)
        .eq("service_id", serviceId)
        .eq("status", "waiting")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as WaitlistEntryRow[];
    },
    async loadCompany(companyId) {
      const { data, error } = await s
        .from("companies")
        .select(
          "id, slug, name, timezone, notify_sms_enabled, reminder_sms_enabled, notify_email_enabled, confirm_deadline_hours, waitlist_hold_minutes",
        )
        .eq("id", companyId)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as SweepCompanyRow | null;
    },
    async loadSecrets(companyId) {
      const { data, error } = await s
        .from("company_secrets")
        .select("twilio_account_sid, ultramsg_instance_id")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as {
        twilio_account_sid: string | null;
        ultramsg_instance_id: string | null;
      } | null;
    },
    async loadBooking(bookingId) {
      const { data, error } = await s
        .from("bookings")
        .select(
          `${BOOKING_SELECT}, service:services(name), staff:staff_members(display_name)`,
        )
        .eq("id", bookingId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = data as unknown as SweepBookingRow & {
        service?: { name?: string | null } | null;
        staff?: { display_name?: string | null } | null;
      };
      return {
        ...row,
        service_name: row.service?.name ?? null,
        staff_name: row.staff?.display_name ?? null,
      };
    },
    async loadWaitlistEntryByToken(token) {
      const { data, error } = await s
        .from("waitlist")
        .select("*")
        .eq("notify_token", token)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as WaitlistEntryRow | null;
    },
    async admitBooking(args) {
      const { data, error } = await (s as any).rpc("create_public_booking_serialized", {
        _company_id: args.companyId,
        _service_id: args.serviceId,
        _staff_id: args.staffId,
        _assigned_staff_ids: [args.staffId],
        _scheduled_at: args.scheduledAt,
        _customer_name: args.customerName,
        _customer_email: args.customerEmail,
        _customer_phone: args.customerPhone,
        _notes: null,
        _party_size: 1,
        _question_answers: {},
        _customer_account_id: null,
        _idempotency_key: args.idempotencyKey,
        _confirm_deadline: args.confirmDeadline,
      });
      if (error) throw error;
      if (!data?.id) throw new Error("Booking admission did not return a booking id.");
      return { id: data.id as string, scheduled_at: data.scheduled_at as string };
    },
    async confirmBooking(token) {
      const { data, error } = await (s as any).rpc("confirm_booking_by_management_token", {
        _token: token,
      });
      if (error) throw error;
      return { alreadyConfirmed: Boolean((data as any)?.already_confirmed) };
    },
    async planWaves(bookingId) {
      const { planReminderWaves } = await import("@/lib/reminder-orchestration");
      await planReminderWaves(bookingId);
    },
    async queueReminder(opts) {
      return queueReminderRow({
        companyId: opts.companyId,
        bookingId: opts.bookingId,
        role: opts.role,
        channel: opts.channel,
        wave: opts.wave,
        recipientPhone: opts.recipientPhone,
        recipientEmail: opts.recipientEmail,
        payload: opts.payload,
      });
    },
    async dispatchDue() {
      return dispatchDueReminders();
    },
    async slotIsFree(args) {
      const result = await queryAuthoritativeSlots(s as any, {
        companyId: args.companyId,
        serviceId: args.serviceId,
        staffId: args.staffId,
        date: args.date,
        partySize: 1,
      });
      const target = new Date(args.scheduledAt).getTime();
      return result.slots.some((slot) => new Date(slot).getTime() === target);
    },
  };
}

/**
 * Channel pick for a 2.2 message. Mirrors the orchestrator's resolution:
 * SMS when a gateway is configured and the contact has consent (customer
 * bookings assume consent where SMS is enabled — the legacy rule; waitlist
 * membership IS consent to be contacted about an opening), else email
 * when the company has email enabled, else in-app (record only).
 */
export function pickChannel(
  company: Pick<
    SweepCompanyRow,
    "notify_sms_enabled" | "reminder_sms_enabled" | "notify_email_enabled"
  > | null,
  secrets: { twilio_account_sid: string | null; ultramsg_instance_id: string | null } | null,
  phone: string | null,
  email: string | null,
): ReminderChannel {
  const smsGateway = selectSmsAdapter({
    channel: "sms",
    secrets: {
      twilio_account_sid: secrets?.twilio_account_sid ?? null,
      ultramsg_instance_id: secrets?.ultramsg_instance_id ?? null,
    },
  });
  const consent = checkSmsConsent({
    companySmsEnabled: Boolean(company?.notify_sms_enabled && company?.reminder_sms_enabled),
    contactConsent: true,
  });
  if (smsGateway && consent.allowed && phone) return "sms";
  if (company?.notify_email_enabled && email) return "email";
  return "in_app";
}

/** Does a waiting entry match a freed slot (staff + preferred window)? */
export function matchesWaiter(entry: WaitlistEntryRow, freed: SweepBookingRow): boolean {
  if (entry.company_id !== freed.company_id || entry.service_id !== freed.service_id) return false;
  if (entry.staff_id && freed.staff_id && entry.staff_id !== freed.staff_id) return false;
  const slot = new Date(freed.scheduled_at).getTime();
  if (entry.preferred_from && slot < new Date(entry.preferred_from).getTime()) return false;
  if (entry.preferred_to && slot > new Date(entry.preferred_to).getTime()) return false;
  return true;
}

export function companyLocalDate(scheduledAt: string, timezone: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(scheduledAt));
  } catch {
    return new Date(scheduledAt).toISOString().slice(0, 10);
  }
}

function localTime(scheduledAt: string, timezone: string | null): string {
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
 * One sweep pass. Never throws on a per-item failure — the failure is
 * recorded in `errors` and the pass continues, so one bad booking cannot
 * block every other release, offer, or dispatch.
 */
export async function runConfirmReleaseSweep(
  now: Date = new Date(),
  store: ConfirmReleaseStore = serviceStore(),
): Promise<SweepOutcome> {
  const outcome: SweepOutcome = {
    released: 0,
    releaseNotices: 0,
    noShow: 0,
    offersExpired: 0,
    offersMade: 0,
    dispatched: 0,
    failed: 0,
    errors: [],
  };
  const nowIso = now.toISOString();
  const companyCache = new Map<string, SweepCompanyRow | null>();
  const secretsCache = new Map<
    string,
    { twilio_account_sid: string | null; ultramsg_instance_id: string | null } | null
  >();
  const loadCompanyCached = async (id: string): Promise<SweepCompanyRow | null> => {
    if (!companyCache.has(id)) companyCache.set(id, await store.loadCompany(id));
    return companyCache.get(id) ?? null;
  };
  const loadSecretsCached = async (
    id: string,
  ): Promise<{ twilio_account_sid: string | null; ultramsg_instance_id: string | null } | null> => {
    if (!secretsCache.has(id)) secretsCache.set(id, await store.loadSecrets(id));
    return secretsCache.get(id) ?? null;
  };

  // 1. Release overdue bookings + queue the release notice.
  const overdue = await store.listOverdueBookings(nowIso, 500);
  for (const b of overdue) {
    if (!isReleaseDue(b.confirm_deadline, b.status, now)) continue;
    try {
      const result = await store.releaseBooking(b.id);
      if (!result.released) continue;
      outcome.released += 1;
      const company = await loadCompanyCached(b.company_id);
      const secrets = await loadSecretsCached(b.company_id);
      await store.queueReminder({
        companyId: b.company_id,
        bookingId: b.id,
        role: "customer",
        channel: pickChannel(company, secrets, b.customer_phone, b.customer_email),
        wave: "release_notice",
        recipientPhone: b.customer_phone,
        recipientEmail: b.customer_email,
        payload: {},
      });
      outcome.releaseNotices += 1;
    } catch (e) {
      outcome.errors.push(`release ${b.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 2. Mark confirmed bookings whose time has passed (plus grace) as no-show.
  const noShowCandidates = await store.listNoShowCandidates(nowIso, 500);
  for (const b of noShowCandidates) {
    try {
      const result = await store.markNoShow(b.id);
      if (result.marked) outcome.noShow += 1;
    } catch (e) {
      outcome.errors.push(`no-show ${b.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 3. Expire stale offers — back to `waiting`, keeping queue position.
  const stale = await store.listStaleOffers(nowIso, 500);
  for (const entry of stale) {
    try {
      await store.updateWaitlistEntry(entry.id, {
        status: "waiting",
        offer_expires_at: null,
        offered_booking_id: null,
      });
      outcome.offersExpired += 1;
    } catch (e) {
      outcome.errors.push(`expire offer ${entry.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 4. Offer freed slots (any recent cancellation) to the oldest matcher.
  const sinceIso = new Date(now.getTime() - FREED_SLOT_LOOKBACK_MINUTES * 60_000).toISOString();
  const cancelled = await store.listRecentCancellations(sinceIso, 200);
  const offeredSlots = new Set<string>();
  for (const freed of cancelled) {
    if (!freed.service_id || !freed.staff_id) continue;
    const slotKey = `${freed.company_id}|${freed.service_id}|${freed.staff_id}|${freed.scheduled_at}`;
    if (offeredSlots.has(slotKey)) continue;
    try {
      // One live offer per freed slot: skip slots already offered.
      const live = await store.listLiveOffersForBooking(freed.id, nowIso);
      if (live.length > 0) continue;
      const company = await loadCompanyCached(freed.company_id);
      if (!company) continue;
      const waiters = await store.listWaitingEntries(freed.company_id, freed.service_id);
      const match = waiters.find((w) => matchesWaiter(w, freed));
      if (!match) continue;
      // Confirm the slot is actually free right now — someone may have
      // rebooked it since the cancellation.
      const free = await store.slotIsFree({
        companyId: freed.company_id,
        serviceId: freed.service_id,
        staffId: freed.staff_id,
        date: companyLocalDate(freed.scheduled_at, company.timezone),
        scheduledAt: freed.scheduled_at,
      });
      if (!free) continue;
      const config = getConfirmReleaseConfig(company);
      const expiresAt = computeOfferExpiry(now, config.waitlistHoldMinutes);
      await store.updateWaitlistEntry(match.id, {
        status: "notified",
        notified_at: nowIso,
        offer_expires_at: expiresAt.toISOString(),
        offered_booking_id: freed.id,
      });
      const secrets = await loadSecretsCached(freed.company_id);
      const acceptUrl = match.notify_token
        ? waitlistOfferUrl(resolvePublicBaseUrl(), match.notify_token)
        : "";
      await store.queueReminder({
        companyId: freed.company_id,
        bookingId: freed.id,
        role: "customer",
        channel: pickChannel(company, secrets, match.customer_phone, match.customer_email),
        wave: "waitlist_offer",
        recipientPhone: match.customer_phone,
        recipientEmail: match.customer_email,
        payload: {
          accept_url: acceptUrl,
          customer_name: match.customer_name,
          scheduled_at_local: localTime(freed.scheduled_at, company.timezone),
        },
      });
      offeredSlots.add(slotKey);
      outcome.offersMade += 1;
    } catch (e) {
      outcome.errors.push(`offer ${freed.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 5. Dispatch everything due (confirm requests/nudges + rows above).
  try {
    const dispatched = await store.dispatchDue();
    outcome.dispatched = dispatched.dispatched;
    outcome.failed = dispatched.failed;
  } catch (e) {
    outcome.errors.push(`dispatch: ${e instanceof Error ? e.message : String(e)}`);
  }

  return outcome;
}

export interface OfferAcceptResult {
  ok: boolean;
  unavailable?: boolean;
  bookingId?: string | null;
}

/**
 * Accept a waitlist offer: admit a new booking for the freed slot, then
 * confirm it — the accept click IS the confirmation (the waiter explicitly
 * said yes to this slot; a second confirm step would risk the slot being
 * released again). Admission uses the idempotency key `waitlist:<entry>`
 * so a double-click replays the same booking instead of double-booking.
 * If admission fails (slot gone), the entry returns to `waiting` and the
 * caller gets `unavailable` — the waiter keeps their place in line.
 */
export async function acceptWaitlistOffer(
  token: string,
  store: ConfirmReleaseStore = serviceStore(),
  now: Date = new Date(),
): Promise<OfferAcceptResult> {
  const entry = await store.loadWaitlistEntryByToken(token);
  if (!entry) throw new Error("Waitlist offer not found.");
  if (
    entry.status !== "notified" ||
    !entry.offer_expires_at ||
    !isOfferLive(entry.offer_expires_at, now) ||
    !entry.offered_booking_id
  ) {
    // An expired offer returns the waiter to the line immediately (the
    // sweep would do the same on its next pass). A step-3 notification
    // (notified, no offer expiry) is left untouched.
    if (
      entry.status === "notified" &&
      entry.offer_expires_at &&
      !isOfferLive(entry.offer_expires_at, now)
    ) {
      await store.updateWaitlistEntry(entry.id, {
        status: "waiting",
        offer_expires_at: null,
        offered_booking_id: null,
      });
    }
    return { ok: false, unavailable: true };
  }
  const offered = await store.loadBooking(entry.offered_booking_id);
  if (!offered || offered.status !== "cancelled") return { ok: false, unavailable: true };
  const staffId = offered.staff_id ?? entry.staff_id;
  if (!staffId) return { ok: false, unavailable: true };
  const company = await store.loadCompany(entry.company_id);
  if (!company) return { ok: false, unavailable: true };
  const config = getConfirmReleaseConfig(company);
  const deadline = computeConfirmDeadline(offered.scheduled_at, config.confirmDeadlineHours, now);
  try {
    const created = await store.admitBooking({
      companyId: entry.company_id,
      serviceId: entry.service_id,
      staffId,
      scheduledAt: offered.scheduled_at,
      customerName: entry.customer_name,
      customerEmail: entry.customer_email,
      customerPhone: entry.customer_phone,
      idempotencyKey: `waitlist:${entry.id}`,
      confirmDeadline: deadline.toISOString(),
    });
    await store.updateWaitlistEntry(entry.id, { status: "booked" });
    // The accept is the confirmation: confirm the admitted booking so
    // the sweep cannot release it again. Best-effort — a confirm failure
    // leaves a pending booking whose confirm wave still applies.
    try {
      const admitted = await store.loadBooking(created.id);
      if (admitted?.management_token) {
        await store.confirmBooking(admitted.management_token);
      }
      await store.planWaves(created.id);
    } catch (e) {
      // Observability only (Finding 16): the fallback is unchanged — the
      // booking stays pending under its normal confirm wave. Log the
      // failure so a broken accept-confirm is visible instead of silent.
      console.error("[2.2] waitlist accept post-admission confirm failed", {
        entryId: entry.id,
        bookingId: created.id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    return { ok: true, bookingId: created.id };
  } catch {
    await store.updateWaitlistEntry(entry.id, {
      status: "waiting",
      offer_expires_at: null,
      offered_booking_id: null,
    });
    return { ok: false, unavailable: true };
  }
}

/**
 * Decline a waitlist offer: the waiter opts out of this entry entirely
 * (status `cancelled`) — they will not be offered again for it.
 */
export async function declineWaitlistOffer(
  token: string,
  store: ConfirmReleaseStore = serviceStore(),
): Promise<{ ok: boolean }> {
  const entry = await store.loadWaitlistEntryByToken(token);
  if (!entry) throw new Error("Waitlist offer not found.");
  await store.updateWaitlistEntry(entry.id, {
    status: "cancelled",
    offer_expires_at: null,
    offered_booking_id: null,
  });
  return { ok: true };
}

export interface WaitlistOfferDetail {
  entry: WaitlistEntryRow;
  companyName: string | null;
  companySlug: string | null;
  serviceName: string | null;
  staffName: string | null;
  scheduledAt: string | null;
  live: boolean;
}

/** Offer detail for the waitlist page. Returns null for an unknown token. */
export async function getWaitlistOfferByToken(
  token: string,
  store: ConfirmReleaseStore = serviceStore(),
  now: Date = new Date(),
): Promise<WaitlistOfferDetail | null> {
  const entry = await store.loadWaitlistEntryByToken(token);
  if (!entry) return null;
  const offered = entry.offered_booking_id
    ? await store.loadBooking(entry.offered_booking_id)
    : null;
  const company = await store.loadCompany(entry.company_id);
  return {
    entry,
    companyName: company?.name ?? null,
    companySlug: company?.slug ?? null,
    serviceName: offered?.service_name ?? null,
    staffName: offered?.staff_name ?? null,
    scheduledAt: offered?.scheduled_at ?? null,
    live:
      entry.status === "notified" &&
      isOfferLive(entry.offer_expires_at, now) &&
      Boolean(entry.offered_booking_id),
  };
}

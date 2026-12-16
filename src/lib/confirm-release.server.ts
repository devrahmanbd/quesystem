/**
 * Phase 2.2 — confirm / release / waitlist backfill.
 *
 * The sweep (`runConfirmReleaseSweep`) is the live trigger for the 2.2
 * lifecycle. It runs on the cron route (same bearer-secret pattern as
 * cron.workflows) and, in order:
 *
 *   0. Repairs accepted-but-unconfirmed waitlist bookings (F7): an accept
 *      whose confirm failed leaves a pending booking the release step
 *      would otherwise take. Repaired bookings are never released in
 *      this pass.
 *   1. Releases pending bookings whose confirm deadline has passed
 *      (service-role-only RPC; the release writes a system lifecycle
 *      event — the capture trigger still records the booking_cancelled
 *      intent) and queues a `release_notice` for each released booking.
 *      Released slots are recorded in `released_slots`.
 *   2. Reconciles lost release notices (F9): a release with no
 *      `release_notice` row gets one queued; a terminal-`failed` notice
 *      gets exactly one bounded retry.
 *   3. Returns expired waitlist offers to `waiting` (keeping queue
 *      position) and re-opens their released slots.
 *   4. Recovers stranded `notified` entries (F4/F11): an offer with no
 *      expiry or no offered booking — the state the retired workflows-
 *      cron auto-promote path used to write — returns to `waiting`.
 *   5. Records freed slots from recent cancellations into
 *      `released_slots` (belt-and-braces behind the capture trigger),
 *      closes slots whose time has passed, and reclaims `offered` slots
 *      whose entry no longer holds the offer (declined / booked /
 *      re-queued) so a slot is never stuck offered.
 *   6. Offers open released slots — from the persistent `released_slots`
 *      table, not from a 60-minute cancellation lookback (F1) — to the
 *      oldest matching waiter, after confirming the slot is actually
 *      free through the authoritative availability evaluator. The offer
 *      itself is one atomic RPC (`offer_waitlist_slot`, F2/F5/F8):
 *      entry flip + notification row in a single transaction, claimed
 *      per slot under an advisory lock, with the live-offer check per
 *      slot rather than per freed booking.
 *   7. Dispatches everything due (confirm requests/nudges + the rows
 *      queued above) through the reminder orchestrator.
 *   8. Marks confirmed bookings whose appointment ended more than the
 *      no-show grace ago as `no_show` (system RPC + system lifecycle
 *      event). No automatic completion: attendance cannot be inferred
 *      from time passing, so `completed` stays operator-only.
 *
 * The workflows cron's waitlist auto-promote (step 3) is RETIRED: it
 * matched on company+service only, set `notified` with no expiry and
 * no offered booking, and emailed a dead `/book?wl=` link — entries it
 * promoted could never expire, never be accepted, and never re-queue.
 * The sweep is the single offer path; step 4 above recovers any entries
 * the retired path already stranded.
 *
 * An offer does NOT reserve the slot (F6, documented known behaviour):
 * a direct booking can take the slot while an offer is outstanding.
 * Admission at accept time is the single atomic boundary (first accept
 * wins; the second gets `unavailable` and re-queues), and the dispatch
 * staleness guard (F15) stops a queued offer SMS from going out after
 * the offer stopped being live. Holding the slot against direct
 * bookings would weaken admission — a stuck offer would block revenue —
 * so the hold stays advisory: the offer is valid for
 * `waitlist_hold_minutes`, the slot itself is not reserved.
 *
 * Deployment order: this code reads `released_slots` and calls
 * `offer_waitlist_slot`, both created by migration 20261125051000. If
 * the migration has not been applied yet, the sweep degrades instead
 * of dying: released-slot reads fall back to the recent-cancellations
 * derivation (flagged as `releasedSlotsFallback`), and each offer
 * attempt records its missing-RPC error. Releases, expiry, and
 * dispatch keep working in that mode; offers resume once the
 * migration lands.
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
  buildReminderIdempotencyKey,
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
/** How far back the release-notice reconciliation scan looks (F9). */
export const RELEASE_NOTICE_RECONCILE_HOURS = 24;
/** The cancel_reason a system release writes (release_unconfirmed_booking
 *  default). The F9 scan matches on it to tell a system release apart
 *  from an operator/customer cancellation. */
export const RELEASE_CANCEL_REASON = "Confirmation deadline passed";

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
  location_id?: string | null;
  assigned_staff_ids?: string[] | null;
  scheduled_at: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  management_token: string;
  confirm_deadline: string | null;
  status: string;
  cancel_reason?: string | null;
  service_name?: string | null;
  staff_name?: string | null;
  location_name?: string | null;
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
  // A13: the waiter's party size (waitlist.party_size, default 1). A
  // refill books this many seats instead of always 1.
  party_size: number;
  status: string;
  notified_at: string | null;
  notify_token: string | null;
  offer_expires_at: string | null;
  offered_booking_id: string | null;
  created_at: string;
}

/** One row of `released_slots` (F1): a freed slot and its offer state. */
export interface ReleasedSlotRow {
  booking_id: string;
  company_id: string;
  service_id: string;
  staff_id: string;
  location_id?: string | null;
  scheduled_at: string;
  released_at: string;
  status: string;
  offered_waitlist_entry_id: string | null;
  offered_at: string | null;
  resolution: string | null;
  cancel_reason?: string | null;
}

/** A `reminders` row as the F9 scan needs it: identity, state, contact. */
export interface ReminderRowSummary {
  booking_id: string;
  idempotency_key: string;
  status: string;
  channel: ReminderChannel;
  recipient_phone: string | null;
  recipient_email: string | null;
  payload: Record<string, unknown>;
}

export interface AdmissionArgs {
  companyId: string;
  serviceId: string;
  staffId: string;
  locationId?: string | null;
  assignedStaffIds?: string[] | null;
  scheduledAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  // A13: the party size to book (was hardcoded to 1).
  partySize: number;
  idempotencyKey: string;
  confirmDeadline: string;
}

export interface OfferWaitlistSlotArgs {
  entryId: string;
  bookingId: string;
  companyId: string;
  channel: ReminderChannel;
  recipientPhone: string | null;
  recipientEmail: string | null;
  provider: string;
  /** Full idempotency key, built by the caller with
   *  `buildReminderIdempotencyKey(..., 'entry:<entry-id>:<expiry>')` (F3). */
  idempotencyKey: string;
  payload: Json;
  expiresAt: string;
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
  /** Scopes the reminder idempotency key (F3/F9): `entry:<id>` for a
   *  waitlist offer, `retry:1` for a reconciled release-notice retry. */
  keyScope?: string | null;
}

export interface ConfirmReleaseStore {
  listOverdueBookings(nowIso: string, limit: number): Promise<SweepBookingRow[]>;
  releaseBooking(bookingId: string): Promise<{ released: boolean }>;
  listNoShowCandidates(nowIso: string, limit: number): Promise<NoShowCandidateRow[]>;
  markNoShow(bookingId: string): Promise<{ marked: boolean }>;
  listStaleOffers(nowIso: string, limit: number): Promise<WaitlistEntryRow[]>;
  listStrandedOffers(limit: number): Promise<WaitlistEntryRow[]>;
  updateWaitlistEntry(id: string, patch: Partial<WaitlistEntryRow>): Promise<void>;
  setMissingWaitlistToken(id: string, token: string): Promise<boolean>;
  listRecentCancellations(sinceIso: string, limit: number): Promise<SweepBookingRow[]>;
  listLiveOffersForSlot(args: {
    companyId: string;
    serviceId: string;
    staffId: string;
    scheduledAt: string;
    nowIso: string;
  }): Promise<WaitlistEntryRow[]>;
  listWaitingEntries(companyId: string, serviceId: string): Promise<WaitlistEntryRow[]>;
  loadCompany(companyId: string): Promise<SweepCompanyRow | null>;
  loadSecrets(companyId: string): Promise<{
    twilio_account_sid: string | null;
    ultramsg_instance_id: string | null;
    resend_api_key: string | null;
  } | null>;
  loadBooking(bookingId: string): Promise<SweepBookingRow | null>;
  loadWaitlistEntryByToken(token: string): Promise<WaitlistEntryRow | null>;
  loadWaitlistEntryById(id: string): Promise<WaitlistEntryRow | null>;
  admitBooking(args: AdmissionArgs): Promise<{ id: string; scheduled_at: string }>;
  findBookingByIdempotencyKey(
    companyId: string,
    idempotencyKey: string,
  ): Promise<{ id: string; scheduled_at: string; service_id: string } | null>;
  listUnconfirmedWaitlistBookings(
    limit: number,
  ): Promise<Array<SweepBookingRow & { idempotency_key: string }>>;
  confirmBooking(token: string): Promise<{ alreadyConfirmed: boolean }>;
  planWaves(bookingId: string): Promise<void>;
  queueReminder(opts: QueueReminderOpts): Promise<boolean>;
  listRemindersForBookings(bookingIds: string[], wave: string): Promise<ReminderRowSummary[]>;
  dispatchDue(): Promise<{ dispatched: number; failed: number; truncated: boolean }>;
  slotIsFree(args: {
    companyId: string;
    serviceId: string;
    staffId: string;
    date: string;
    locationId?: string | null;
    scheduledAt: string;
    partySize: number;
  }): Promise<boolean>;
  offerWaitlistSlot(args: OfferWaitlistSlotArgs): Promise<{ offered: boolean; reason?: string }>;
  listOpenReleasedSlots(nowIso: string, limit: number): Promise<ReleasedSlotRow[]>;
  listOfferedReleasedSlots(limit: number): Promise<ReleasedSlotRow[]>;
  listRecentReleasedSlots(sinceIso: string, limit: number): Promise<ReleasedSlotRow[]>;
  recordReleasedSlots(
    rows: Array<{
      bookingId: string;
      companyId: string;
      serviceId: string;
      staffId: string;
      scheduledAt: string;
      releasedAt: string;
      cancelReason?: string | null;
    }>,
  ): Promise<number>;
  updateReleasedSlot(
    bookingId: string,
    patch: {
      status?: string;
      offered_waitlist_entry_id?: string | null;
      offered_at?: string | null;
      resolution?: string | null;
    },
  ): Promise<void>;
  /** Close open/offered slots whose time has passed (one UPDATE; the
   *  count of closed rows is returned). No limit: a stale slot is never
   *  offerable again, so closing all of them is the correct batch. */
  closeStaleReleasedSlots(nowIso: string): Promise<number>;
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
  /** True when any bounded list hit its limit (F10) — rows were left for
   *  the next pass instead of being silently skipped. */
  truncated: boolean;
  /** Released slots recorded into `released_slots` this pass (F1). */
  releasedSlotsRecorded: number;
  /** Released slots closed this pass (past, or rebooked before offering). */
  releasedSlotsClosed: number;
  /** True when `released_slots` was unavailable and the sweep offered
   *  from the recent-cancellations derivation instead (pre-migration). */
  releasedSlotsFallback: boolean;
  /** Stranded `notified`-without-offer entries returned to `waiting`. */
  strandedRecovered: number;
  /** Release notices queued by the F9 reconciliation scan. */
  releaseNoticesRecovered: number;
  /** Bounded (one each) retries of terminal-`failed` release notices. */
  releaseNoticeRetries: number;
  /** Waitlist-admitted bookings confirmed by the F7 reconciliation. */
  acceptsRecovered: number;
}

const BOOKING_SELECT =
  "id, company_id, service_id, staff_id, location_id, assigned_staff_ids, scheduled_at, customer_name, customer_email, customer_phone, management_token, confirm_deadline, status, cancel_reason";

function serviceDb(): SupabaseDatabaseClient {
  const config = resolveServiceRoleConfig();
  if (!config) {
    throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  return createServiceClient(config);
}

/** True when a PostgREST error means the relation/function does not exist
 *  in the schema cache (migration not applied yet) — as opposed to a
 *  transient failure. The sweep degrades on the former, never the latter. */
export function isMissingRelationError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  const message =
    e instanceof Error
      ? e.message
      : typeof (e as { message?: unknown } | null)?.message === "string"
        ? ((e as { message: string }).message as string)
        : String(e);
  return (
    code === "PGRST205" ||
    code === "PGRST202" ||
    message.includes("Could not find the table") ||
    message.includes("Could not find the function")
  );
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
      const { data, error } = await s.rpc("release_unconfirmed_booking", {
        _booking_id: bookingId,
        // _reason has a SQL DEFAULT ('Confirmation deadline passed'):
        // pass it explicitly so the generated Args type is satisfied.
        _reason: "Confirmation deadline passed",
      });
      if (error) throw error;
      const released = (data as unknown as { released?: boolean } | null)?.released;
      return { released: Boolean(released) };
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
            new Date(row.scheduled_at).getTime() + (row.service_duration_minutes ?? 30) * 60_000;
          return nowMs >= endMs + NO_SHOW_GRACE_MINUTES * 60_000;
        });
    },
    async markNoShow(bookingId) {
      const { data, error } = await s.rpc(
        "mark_booking_no_show_system" as never,
        { _booking_id: bookingId } as never,
      );
      if (error) throw error;
      const marked = (data as unknown as { marked?: boolean } | null)?.marked;
      return { marked: Boolean(marked) };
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
    async listStrandedOffers(limit) {
      // Notified with no expiry or no offered booking: an offer that can
      // never be accepted and never expires on its own (F4/F11).
      const { data, error } = await s
        .from("waitlist")
        .select("*")
        .eq("status", "notified")
        .or("offer_expires_at.is.null,offered_booking_id.is.null")
        .order("notified_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as WaitlistEntryRow[];
    },
    async updateWaitlistEntry(id, patch) {
      const { error } = await s
        .from("waitlist")
        .update(patch as never)
        .eq("id", id);
      if (error) throw error;
    },
    async setMissingWaitlistToken(id, token) {
      const { data, error } = await s
        .from("waitlist")
        .update({ notify_token: token })
        .eq("id", id)
        .eq("status", "waiting")
        .is("notify_token", null)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      return data !== null;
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
    async listLiveOffersForSlot(args) {
      // Live offers for the company+service, narrowed to this exact slot
      // through the offered booking (F8: per slot, not per booking).
      const { data, error } = await s
        .from("waitlist")
        .select("*")
        .eq("company_id", args.companyId)
        .eq("service_id", args.serviceId)
        .eq("status", "notified")
        .gt("offer_expires_at", args.nowIso)
        .limit(10);
      if (error) throw error;
      const rows = (data ?? []) as unknown as WaitlistEntryRow[];
      const withBooking = rows.filter((r) => r.offered_booking_id);
      if (!withBooking.length) return [];
      const ids = withBooking.map((r) => r.offered_booking_id as string);
      const { data: bookings, error: bookingsError } = await s
        .from("bookings")
        .select("id, service_id, staff_id, scheduled_at")
        .in("id", ids);
      if (bookingsError) throw bookingsError;
      const byId = new Map(
        (
          (bookings ?? []) as Array<{
            id: string;
            service_id: string;
            staff_id: string | null;
            scheduled_at: string;
          }>
        ).map((b) => [b.id, b]),
      );
      return withBooking.filter((r) => {
        const b = byId.get(r.offered_booking_id as string);
        return (
          b &&
          b.service_id === args.serviceId &&
          b.staff_id === args.staffId &&
          b.scheduled_at === args.scheduledAt
        );
      });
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
        .select("twilio_account_sid")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        twilio_account_sid: data.twilio_account_sid,
        ultramsg_instance_id: null,
        resend_api_key: null,
      };
    },
    async loadBooking(bookingId) {
      const { data, error } = await s
        .from("bookings")
        .select(
          `${BOOKING_SELECT}, service:services(name), staff:staff_members(display_name), location:locations!bookings_location_id_fkey(name,company_id)`,
        )
        .eq("id", bookingId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = data as unknown as SweepBookingRow & {
        service?: { name?: string | null } | null;
        staff?: { display_name?: string | null } | null;
        location?: { name: string; company_id: string } | null;
      };
      return {
        ...row,
        service_name: row.service?.name ?? null,
        staff_name: row.staff?.display_name ?? null,
        location_name: row.location?.company_id === row.company_id ? row.location.name : null,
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
    async loadWaitlistEntryById(id) {
      const { data, error } = await s.from("waitlist").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as WaitlistEntryRow | null;
    },
    async admitBooking(args) {
      const { data, error } = await s.rpc("create_public_booking_serialized", {
        _company_id: args.companyId,
        _service_id: args.serviceId,
        _staff_id: args.staffId,
        _assigned_staff_ids: args.assignedStaffIds ?? [args.staffId],
        _location_id: args.locationId ?? null,
        _scheduled_at: args.scheduledAt,
        _customer_name: args.customerName,
        _customer_email: args.customerEmail,
        _customer_phone: args.customerPhone,
        _notes: null,
        _party_size: args.partySize,
        _question_answers: {},
        _customer_account_id: null,
        _idempotency_key: args.idempotencyKey,
        _confirm_deadline: args.confirmDeadline,
      });
      if (error) throw error;
      const booking = data as unknown as { id: string; scheduled_at: string } | null;
      if (!booking?.id) throw new Error("Booking admission did not return a booking id.");
      return { id: booking.id, scheduled_at: booking.scheduled_at };
    },
    async findBookingByIdempotencyKey(companyId, idempotencyKey) {
      const { data, error } = await s.rpc("find_booking_by_idempotency_key", {
        _company_id: companyId,
        _idempotency_key: idempotencyKey,
      });
      if (error) throw error;
      const booking = data as unknown as {
        id: string;
        scheduled_at: string;
        service_id: string;
      } | null;
      if (!booking?.id) return null;
      return {
        id: booking.id,
        scheduled_at: booking.scheduled_at,
        service_id: booking.service_id,
      };
    },
    async listUnconfirmedWaitlistBookings(limit) {
      const { data, error } = await s
        .from("bookings")
        .select(`${BOOKING_SELECT}, idempotency_key`)
        .eq("status", "pending")
        .like("idempotency_key", "waitlist:%")
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as Array<SweepBookingRow & { idempotency_key: string }>;
    },
    async confirmBooking(token) {
      const { data, error } = await s.rpc("confirm_booking_by_management_token", {
        _token: token,
      });
      if (error) throw error;
      const confirmed = (data as unknown as { already_confirmed?: boolean } | null)
        ?.already_confirmed;
      return { alreadyConfirmed: Boolean(confirmed) };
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
        keyScope: opts.keyScope ?? null,
      });
    },
    async listRemindersForBookings(bookingIds, wave) {
      if (!bookingIds.length) return [];
      const { data, error } = await s
        .from("reminders")
        .select(
          "booking_id, idempotency_key, status, channel, recipient_phone_e164, recipient_email, payload",
        )
        .in("booking_id", bookingIds)
        .eq("wave_key", wave);
      if (error) throw error;
      return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
        booking_id: r.booking_id as string,
        idempotency_key: r.idempotency_key as string,
        status: r.status as string,
        channel: r.channel as ReminderChannel,
        recipient_phone: (r.recipient_phone_e164 as string | null) ?? null,
        recipient_email: (r.recipient_email as string | null) ?? null,
        payload: (r.payload as Record<string, unknown> | null) ?? {},
      }));
    },
    async dispatchDue() {
      const result = await dispatchDueReminders();
      return {
        dispatched: result.dispatched,
        failed: result.failed,
        truncated: result.truncated,
      };
    },
    async slotIsFree(args) {
      const result = await queryAuthoritativeSlots(s, {
        companyId: args.companyId,
        serviceId: args.serviceId,
        staffId: args.staffId,
        date: args.date,
        locationId: args.locationId,
        partySize: args.partySize,
      });
      const target = new Date(args.scheduledAt).getTime();
      return result.slots.some((slot) => new Date(slot).getTime() === target);
    },
    async offerWaitlistSlot(args) {
      const { data, error } = await s.rpc(
        "offer_waitlist_slot" as never,
        {
          _entry_id: args.entryId,
          _booking_id: args.bookingId,
          _company_id: args.companyId,
          _channel: args.channel,
          _recipient_phone: args.recipientPhone,
          _recipient_email: args.recipientEmail,
          _provider: args.provider,
          _idempotency_key: args.idempotencyKey,
          _payload: args.payload,
          _expires_at: args.expiresAt,
        } as never,
      );
      if (error) throw error;
      const offered = data as unknown as { offered?: boolean; reason?: string | null } | null;
      return {
        offered: Boolean(offered?.offered),
        reason: offered?.reason ?? undefined,
      };
    },
    async listOpenReleasedSlots(nowIso, limit) {
      const { data, error } = await s
        .from("released_slots")
        .select("*, booking:bookings!released_slots_booking_id_fkey!inner(location_id)")
        .eq("status", "open")
        .gt("scheduled_at", nowIso)
        .order("scheduled_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map(({ booking, ...slot }) => ({
        ...slot,
        location_id: booking.location_id,
      }));
    },
    async listOfferedReleasedSlots(limit) {
      const { data, error } = await s
        .from("released_slots")
        .select("*")
        .eq("status", "offered")
        .order("offered_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as ReleasedSlotRow[];
    },
    async listRecentReleasedSlots(sinceIso, limit) {
      const { data, error } = await s
        .from("released_slots")
        .select("*")
        .gte("released_at", sinceIso)
        .order("released_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as ReleasedSlotRow[];
    },
    async recordReleasedSlots(rows) {
      if (!rows.length) return 0;
      const { data, error } = await s
        .from("released_slots")
        .upsert(
          rows.map((r) => ({
            booking_id: r.bookingId,
            company_id: r.companyId,
            service_id: r.serviceId,
            staff_id: r.staffId,
            scheduled_at: r.scheduledAt,
            released_at: r.releasedAt,
            cancel_reason: r.cancelReason ?? null,
          })),
          { onConflict: "booking_id", ignoreDuplicates: true },
        )
        .select("booking_id");
      if (error) throw error;
      return (data ?? []).length;
    },
    async updateReleasedSlot(bookingId, patch) {
      const { error } = await s
        .from("released_slots")
        .update(patch as never)
        .eq("booking_id", bookingId);
      if (error) throw error;
    },
    async closeStaleReleasedSlots(nowIso) {
      const { data, error } = await s
        .from("released_slots")
        .update({ status: "closed", resolution: "stale" } as never)
        .in("status", ["open", "offered"])
        .lte("scheduled_at", nowIso)
        .select("booking_id");
      if (error) throw error;
      return (data ?? []).length;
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
  // UltraMsg is never selected (2026-11-20 decision, enforced 2026-12-12):
  // only a Twilio SID makes the SMS channel reachable.
  const smsGateway = selectSmsAdapter({
    channel: "sms",
    secrets: { twilio_account_sid: secrets?.twilio_account_sid ?? null },
  });
  const consent = checkSmsConsent({
    companySmsEnabled: Boolean(company?.notify_sms_enabled && company?.reminder_sms_enabled),
    contactConsent: true,
  });
  if (smsGateway && consent.allowed && phone) return "sms";
  if (company?.notify_email_enabled && email) return "email";
  return "in_app";
}

/** Provider label for a reminder row, mirroring queueReminderRow. The
 *  dispatch loop re-resolves the adapter at send time; the label is
 *  informational, never a routing decision. */
export function reminderProviderForChannel(
  channel: ReminderChannel,
  secrets: {
    twilio_account_sid: string | null;
    ultramsg_instance_id: string | null;
    resend_api_key: string | null;
  } | null,
): string {
  if (channel === "sms") {
    return (
      selectSmsAdapter({
        channel: "sms",
        secrets: { twilio_account_sid: secrets?.twilio_account_sid ?? null },
      }) ?? "none"
    );
  }
  // SMTP is the only email transport (Resend removed 2026-12-12).
  if (channel === "email") return "smtp";
  if (channel === "whatsapp") return "meta_whatsapp";
  return "que";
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
 * Confirm an admitted booking (the accept IS the confirmation), with one
 * retry on the confirm call. Returns true when the booking ends up
 * confirmed. A failure returns false — the caller keeps the booking and
 * the sweep reconciliation (step 0) repairs it within one pass, well
 * inside the 60-minute confirm grace floor. Reminder waves are planned
 * best-effort either way, so a pending booking still gets its confirm
 * wave if the confirm did not land.
 * A confirm failure leaves a pending booking whose confirm wave still applies.
 */
async function confirmAdmittedBooking(
  store: ConfirmReleaseStore,
  bookingId: string,
): Promise<boolean> {
  const admitted = await store.loadBooking(bookingId);
  if (!admitted) return false;
  if (admitted.status === "confirmed") {
    try {
      await store.planWaves(bookingId);
    } catch {
      /* non-fatal: waves are best-effort */
    }
    return true;
  }
  if (admitted.status !== "pending" || !admitted.management_token) return false;
  let confirmed = false;
  for (let attempt = 0; attempt < 2 && !confirmed; attempt++) {
    try {
      await store.confirmBooking(admitted.management_token);
      confirmed = true;
    } catch {
      /* retry once, then leave it to the sweep reconciliation */
    }
  }
  try {
    await store.planWaves(bookingId);
  } catch {
    /* non-fatal: the booking exists; the confirm wave still applies */
  }
  return confirmed;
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
    truncated: false,
    releasedSlotsRecorded: 0,
    releasedSlotsClosed: 0,
    releasedSlotsFallback: false,
    strandedRecovered: 0,
    releaseNoticesRecovered: 0,
    releaseNoticeRetries: 0,
    acceptsRecovered: 0,
  };
  const nowIso = now.toISOString();
  const companyCache = new Map<string, SweepCompanyRow | null>();
  const secretsCache = new Map<
    string,
    {
      twilio_account_sid: string | null;
      ultramsg_instance_id: string | null;
      resend_api_key: string | null;
    } | null
  >();
  const loadCompanyCached = async (id: string): Promise<SweepCompanyRow | null> => {
    if (!companyCache.has(id)) companyCache.set(id, await store.loadCompany(id));
    return companyCache.get(id) ?? null;
  };
  const loadSecretsCached = async (
    id: string,
  ): Promise<{
    twilio_account_sid: string | null;
    ultramsg_instance_id: string | null;
    resend_api_key: string | null;
  } | null> => {
    if (!secretsCache.has(id)) secretsCache.set(id, await store.loadSecrets(id));
    return secretsCache.get(id) ?? null;
  };

  // Released-slot availability probe (F1): the table exists only once
  // migration 20261125051000 is applied. When it is missing the sweep
  // degrades to the recent-cancellations derivation instead of dying.
  let slotsAvailable = true;
  try {
    await store.listOpenReleasedSlots(nowIso, 1);
  } catch (e) {
    slotsAvailable = false;
    outcome.releasedSlotsFallback = true;
    if (!isMissingRelationError(e)) {
      outcome.errors.push(`released_slots probe: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 0. Repair accepted-but-unconfirmed waitlist bookings (F7). A booking
  // admitted by an accept whose confirm failed must not be released by
  // step 1: it is the waiter's booking, not an unconfirmed hold.
  const doNotRelease = new Set<string>();
  try {
    const unconfirmed = await store.listUnconfirmedWaitlistBookings(100);
    if (unconfirmed.length >= 100) outcome.truncated = true;
    for (const b of unconfirmed) {
      const key = b.idempotency_key ?? "";
      const entryId = key.startsWith("waitlist:") ? key.slice("waitlist:".length) : "";
      try {
        const entry = entryId ? await store.loadWaitlistEntryById(entryId) : null;
        if (entry && entry.status === "cancelled") continue; // waiter opted out
        if (entry && entry.status !== "booked") {
          await store.updateWaitlistEntry(entry.id, {
            status: "booked",
            offer_expires_at: null,
            offered_booking_id: null,
          });
        }
        const confirmed = await confirmAdmittedBooking(store, b.id);
        if (confirmed) {
          outcome.acceptsRecovered += 1;
        } else {
          doNotRelease.add(b.id);
          outcome.errors.push(`accept repair ${b.id}: confirm did not land`);
        }
      } catch (e) {
        doNotRelease.add(b.id);
        outcome.errors.push(`accept repair ${b.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } catch (e) {
    outcome.errors.push(`accept reconciliation: ${e instanceof Error ? e.message : String(e)}`);
  }

  // 1. Release overdue bookings + queue the release notice.
  const overdue = await store.listOverdueBookings(nowIso, 500);
  if (overdue.length >= 500) outcome.truncated = true;
  for (const b of overdue) {
    if (!isReleaseDue(b.confirm_deadline, b.status, now)) continue;
    if (doNotRelease.has(b.id)) continue;
    try {
      const result = await store.releaseBooking(b.id);
      if (!result.released) continue;
      outcome.released += 1;
      if (slotsAvailable && b.service_id && b.staff_id) {
        try {
          outcome.releasedSlotsRecorded += await store.recordReleasedSlots([
            {
              bookingId: b.id,
              companyId: b.company_id,
              serviceId: b.service_id,
              staffId: b.staff_id,
              scheduledAt: b.scheduled_at,
              releasedAt: nowIso,
              cancelReason: RELEASE_CANCEL_REASON,
            },
          ]);
        } catch (e) {
          outcome.errors.push(
            `record released slot ${b.id}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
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

  // 2. Reconcile lost release notices (F9): a system release with no
  // `release_notice` row gets one queued; a terminal-`failed` notice
  // gets exactly one bounded retry (keyScope `retry:1`).
  try {
    const reconcileSince = new Date(
      now.getTime() - RELEASE_NOTICE_RECONCILE_HOURS * 3_600_000,
    ).toISOString();
    let targets: Array<{ bookingId: string; companyId: string }> = [];
    if (slotsAvailable) {
      const recent = await store.listRecentReleasedSlots(reconcileSince, 200);
      if (recent.length >= 200) outcome.truncated = true;
      targets = recent
        .filter((r) => r.cancel_reason === RELEASE_CANCEL_REASON)
        .map((r) => ({ bookingId: r.booking_id, companyId: r.company_id }));
    } else {
      const recent = await store.listRecentCancellations(reconcileSince, 200);
      if (recent.length >= 200) outcome.truncated = true;
      targets = recent
        .filter((r) => r.cancel_reason === RELEASE_CANCEL_REASON)
        .map((r) => ({ bookingId: r.id, companyId: r.company_id }));
    }
    if (targets.length > 0) {
      const ids = targets.map((t) => t.bookingId);
      const existing = await store.listRemindersForBookings(ids, "release_notice");
      const byBooking = new Map<string, ReminderRowSummary[]>();
      for (const r of existing) {
        const list = byBooking.get(r.booking_id) ?? [];
        list.push(r);
        byBooking.set(r.booking_id, list);
      }
      for (const t of targets) {
        const rows = byBooking.get(t.bookingId) ?? [];
        const hasRetry = rows.some((r) => r.idempotency_key.includes("|retry:1"));
        const failed = rows.find((r) => r.status === "failed");
        try {
          if (rows.length === 0) {
            const booking = await store.loadBooking(t.bookingId);
            if (!booking) continue;
            const company = await loadCompanyCached(booking.company_id);
            const secrets = await loadSecretsCached(booking.company_id);
            await store.queueReminder({
              companyId: booking.company_id,
              bookingId: booking.id,
              role: "customer",
              channel: pickChannel(
                company,
                secrets,
                booking.customer_phone,
                booking.customer_email,
              ),
              wave: "release_notice",
              recipientPhone: booking.customer_phone,
              recipientEmail: booking.customer_email,
              payload: {},
            });
            outcome.releaseNoticesRecovered += 1;
          } else if (failed && !hasRetry) {
            await store.queueReminder({
              companyId: t.companyId,
              bookingId: t.bookingId,
              role: "customer",
              channel: failed.channel,
              wave: "release_notice",
              recipientPhone: failed.recipient_phone,
              recipientEmail: failed.recipient_email,
              payload: { reconciled_retry: true },
              keyScope: "retry:1",
            });
            outcome.releaseNoticeRetries += 1;
          }
        } catch (e) {
          outcome.errors.push(
            `reconcile notice ${t.bookingId}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    }
  } catch (e) {
    outcome.errors.push(
      `release-notice reconciliation: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  // 3. Expire stale offers — back to `waiting`, keeping queue position.
  const stale = await store.listStaleOffers(nowIso, 500);
  if (stale.length >= 500) outcome.truncated = true;
  for (const entry of stale) {
    try {
      await store.updateWaitlistEntry(entry.id, {
        status: "waiting",
        offer_expires_at: null,
        offered_booking_id: null,
      });
      outcome.offersExpired += 1;
      if (slotsAvailable && entry.offered_booking_id) {
        try {
          await store.updateReleasedSlot(entry.offered_booking_id, {
            status: "open",
            offered_waitlist_entry_id: null,
            offered_at: null,
            resolution: null,
          });
        } catch (e) {
          outcome.errors.push(
            `re-open released slot ${entry.offered_booking_id}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    } catch (e) {
      outcome.errors.push(
        `expire offer ${entry.id}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // 4. Recover stranded offers (F4/F11): `notified` with no expiry or no
  // offered booking can never be accepted and never expires on its own.
  // Back to `waiting`, keeping queue position.
  try {
    const stranded = await store.listStrandedOffers(500);
    if (stranded.length >= 500) outcome.truncated = true;
    for (const entry of stranded) {
      try {
        await store.updateWaitlistEntry(entry.id, {
          status: "waiting",
          offer_expires_at: null,
          offered_booking_id: null,
        });
        outcome.strandedRecovered += 1;
        if (slotsAvailable && entry.offered_booking_id) {
          try {
            await store.updateReleasedSlot(entry.offered_booking_id, {
              status: "open",
              offered_waitlist_entry_id: null,
              offered_at: null,
              resolution: null,
            });
          } catch (e) {
            outcome.errors.push(
              `re-open released slot ${entry.offered_booking_id}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
      } catch (e) {
        outcome.errors.push(
          `recover stranded offer ${entry.id}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  } catch (e) {
    outcome.errors.push(`stranded-offer scan: ${e instanceof Error ? e.message : String(e)}`);
  }

  // 5. Record freed slots from recent cancellations (F1 fallback behind
  // the capture trigger) and close slots whose time has passed.
  const sinceIso = new Date(now.getTime() - FREED_SLOT_LOOKBACK_MINUTES * 60_000).toISOString();
  let cancelled: SweepBookingRow[] = [];
  try {
    cancelled = await store.listRecentCancellations(sinceIso, 200);
    if (cancelled.length >= 200) outcome.truncated = true;
  } catch (e) {
    outcome.errors.push(`recent cancellations: ${e instanceof Error ? e.message : String(e)}`);
  }
  let slots: ReleasedSlotRow[] = [];
  if (slotsAvailable) {
    try {
      const recordable = cancelled.filter((b) => b.service_id && b.staff_id);
      if (recordable.length > 0) {
        outcome.releasedSlotsRecorded += await store.recordReleasedSlots(
          recordable.map((b) => ({
            bookingId: b.id,
            companyId: b.company_id,
            serviceId: b.service_id as string,
            staffId: b.staff_id as string,
            scheduledAt: b.scheduled_at,
            releasedAt: nowIso,
            cancelReason: b.cancel_reason ?? null,
          })),
        );
      }
      outcome.releasedSlotsClosed += await store.closeStaleReleasedSlots(nowIso);
      // Reclaim offered slots whose offer is gone (F1): a decline re-opens
      // its slot in declineWaitlistOffer and an accept marks its slot
      // filled below, but either write can fail transiently — and a slot
      // must never stay `offered` for an entry that is no longer holding
      // it, or it would never be re-offered. `notified` entries are left
      // alone (their expiry step re-opens the slot).
      try {
        const offered = await store.listOfferedReleasedSlots(100);
        for (const row of offered) {
          try {
            const held = row.offered_waitlist_entry_id
              ? await store.loadWaitlistEntryById(row.offered_waitlist_entry_id)
              : null;
            if (!held || held.status === "cancelled" || held.status === "waiting") {
              await store.updateReleasedSlot(row.booking_id, {
                status: "open",
                offered_waitlist_entry_id: null,
                offered_at: null,
                resolution: null,
              });
            } else if (held.status === "booked") {
              await store.updateReleasedSlot(row.booking_id, {
                status: "filled",
                resolution: "filled",
              });
            }
          } catch (e) {
            outcome.errors.push(
              `reclaim released slot ${row.booking_id}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
      } catch (e) {
        outcome.errors.push(`released-slot reclaim: ${e instanceof Error ? e.message : String(e)}`);
      }
      slots = await store.listOpenReleasedSlots(nowIso, 200);
      if (slots.length >= 200) outcome.truncated = true;
    } catch (e) {
      slotsAvailable = false;
      outcome.releasedSlotsFallback = true;
      if (!isMissingRelationError(e)) {
        outcome.errors.push(`released_slots: ${e instanceof Error ? e.message : String(e)}`);
      }
      slots = cancelled
        .filter((b) => b.service_id && b.staff_id)
        .map((b) => ({
          booking_id: b.id,
          company_id: b.company_id,
          service_id: b.service_id as string,
          staff_id: b.staff_id as string,
          scheduled_at: b.scheduled_at,
          location_id: b.location_id,
          released_at: nowIso,
          status: "open",
          offered_waitlist_entry_id: null,
          offered_at: null,
          resolution: null,
          cancel_reason: b.cancel_reason ?? null,
        }));
    }
  } else {
    slots = cancelled
      .filter((b) => b.service_id && b.staff_id)
      .map((b) => ({
        booking_id: b.id,
        company_id: b.company_id,
        service_id: b.service_id as string,
        staff_id: b.staff_id as string,
        scheduled_at: b.scheduled_at,
        location_id: b.location_id,
        released_at: nowIso,
        status: "open",
        offered_waitlist_entry_id: null,
        offered_at: null,
        resolution: null,
        cancel_reason: b.cancel_reason ?? null,
      }));
  }

  // 6. Offer open released slots to the oldest matching waiter. The slot
  // stays open when no waiter matches yet (F1) — a waiter who joins
  // later is offered it on a later pass. A slot that was directly
  // rebooked is closed so it is not rescanned forever.
  const offeredSlots = new Set<string>();
  for (const slot of slots) {
    if (!slot.service_id || !slot.staff_id) continue;
    const slotKey = `${slot.company_id}|${slot.service_id}|${slot.staff_id}|${slot.scheduled_at}`;
    if (offeredSlots.has(slotKey)) continue;
    try {
      // One live offer per freed slot: skip slots already offered (F8:
      // the check is per slot, not per freed booking).
      const live = await store.listLiveOffersForSlot({
        companyId: slot.company_id,
        serviceId: slot.service_id,
        staffId: slot.staff_id,
        scheduledAt: slot.scheduled_at,
        nowIso,
      });
      if (live.length > 0) continue;
      const company = await loadCompanyCached(slot.company_id);
      if (!company) continue;
      const waiters = await store.listWaitingEntries(slot.company_id, slot.service_id);
      const freed: SweepBookingRow = {
        id: slot.booking_id,
        company_id: slot.company_id,
        service_id: slot.service_id,
        staff_id: slot.staff_id,
        scheduled_at: slot.scheduled_at,
        customer_name: null,
        customer_email: null,
        customer_phone: null,
        management_token: "",
        confirm_deadline: null,
        status: "cancelled",
        cancel_reason: slot.cancel_reason ?? null,
      };
      const match = waiters.find((w) => matchesWaiter(w, freed));
      if (!match) continue;
      // Confirm the slot is actually free right now — someone may have
      // rebooked it since the cancellation.
      // Use the narrowed slot.* ids (the guard above proved them non-null);
      // freed.service_id/staff_id are typed string | null, so passing them
      // here fails typecheck (TS2322) with no behaviour difference.
      const free = await store.slotIsFree({
        companyId: freed.company_id,
        serviceId: slot.service_id,
        staffId: slot.staff_id,
        date: companyLocalDate(freed.scheduled_at, company.timezone),
        locationId: slot.location_id,
        scheduledAt: freed.scheduled_at,
        partySize: match.party_size ?? 1,
      });
      if (!free) {
        if (slotsAvailable) {
          try {
            await store.updateReleasedSlot(slot.booking_id, {
              status: "closed",
              resolution: "rebooked",
            });
            outcome.releasedSlotsClosed += 1;
          } catch (e) {
            outcome.errors.push(
              `close rebooked slot ${slot.booking_id}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
        continue;
      }
      const config = getConfirmReleaseConfig(company);
      const expiresAt = computeOfferExpiry(now, config.waitlistHoldMinutes);
      const secrets = await loadSecretsCached(slot.company_id);
      const channel = pickChannel(company, secrets, match.customer_phone, match.customer_email);
      // A concurrent sweep may already have minted a token for this
      // legacy entry. Only the sweep that persisted its token may use it.
      let notifyToken = match.notify_token;
      if (!notifyToken) {
        notifyToken = crypto.randomUUID().replace(/-/g, "");
        try {
          if (!(await store.setMissingWaitlistToken(match.id, notifyToken))) continue;
        } catch (e) {
          outcome.errors.push(
            `mint notify token ${match.id}: ${e instanceof Error ? e.message : String(e)}`,
          );
          continue;
        }
        match.notify_token = notifyToken;
      }
      const acceptUrl = waitlistOfferUrl(resolvePublicBaseUrl(), notifyToken);
      // F2/F5/F8: one atomic RPC claims the entry AND queues its
      // notification. F3: the reminder key is scoped to this OFFER
      // (entry + expiry), so a re-offer — to a second waiter, or to
      // the same waiter after the first offer expired — gets its own
      // row instead of colliding with the first waiter's key. A repeat
      // of the same offer (same expiry) still dedupes.
      const result = await store.offerWaitlistSlot({
        entryId: match.id,
        bookingId: slot.booking_id,
        companyId: slot.company_id,
        channel,
        recipientPhone: match.customer_phone,
        recipientEmail: match.customer_email,
        provider: reminderProviderForChannel(channel, secrets),
        idempotencyKey: buildReminderIdempotencyKey(
          slot.booking_id,
          "customer",
          channel,
          "waitlist_offer",
          `entry:${match.id}:${expiresAt.toISOString()}`,
        ),
        payload: {
          accept_url: acceptUrl,
          customer_name: match.customer_name,
          scheduled_at_local: localTime(slot.scheduled_at, company.timezone),
          waitlist_entry_id: match.id,
        },
        expiresAt: expiresAt.toISOString(),
      });
      if (!result.offered) continue;
      offeredSlots.add(slotKey);
      outcome.offersMade += 1;
    } catch (e) {
      outcome.errors.push(
        `offer ${slot.booking_id}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // 7. Dispatch everything due (confirm requests/nudges + rows above).
  try {
    const dispatched = await store.dispatchDue();
    outcome.dispatched = dispatched.dispatched;
    outcome.failed = dispatched.failed;
    if (dispatched.truncated) outcome.truncated = true;
  } catch (e) {
    outcome.errors.push(`dispatch: ${e instanceof Error ? e.message : String(e)}`);
  }

  // 8. Mark confirmed bookings whose time has passed (plus grace) as
  // no-show. Runs last: it only touches confirmed bookings, so it cannot
  // interact with the release/offer steps above. (Lifecycle Finding 9;
  // numbered 8 here because the waitlist rewrite owns steps 2–7.)
  const noShowCandidates = await store.listNoShowCandidates(nowIso, 500);
  for (const b of noShowCandidates) {
    try {
      const result = await store.markNoShow(b.id);
      if (result.marked) outcome.noShow += 1;
    } catch (e) {
      outcome.errors.push(`no-show ${b.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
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
 *
 * F7 recovery: admission and the entry flip are two separate calls, so a
 * failure between them used to orphan the admitted booking — the entry
 * went back to `waiting` and a retry short-circuited before the
 * idempotency replay could find it. Now (a) the flip is retried once and
 * its failure does NOT clear the offer or return `unavailable` — the
 * booking exists, so the accept succeeds and the entry is repaired by
 * the replay below or by the sweep reconciliation; and (b) an accept
 * attempt on a non-`notified` entry first checks for a live booking
 * under the idempotency key and repairs the entry to `booked` when one
 * exists. A failed confirm likewise leaves a pending booking the sweep
 * reconciliation confirms (and never releases) within one pass.
 */
export async function acceptWaitlistOffer(
  token: string,
  store: ConfirmReleaseStore = serviceStore(),
  now: Date = new Date(),
): Promise<OfferAcceptResult> {
  const entry = await store.loadWaitlistEntryByToken(token);
  if (!entry) throw new Error("Waitlist offer not found.");
  if (entry.status === "cancelled") return { ok: false, unavailable: true };
  if (entry.status !== "notified") {
    // F7 replay: a prior accept admitted the booking but the entry flip
    // failed (or a double-click arrived after success). A live booking
    // for `waitlist:<entry>` proves the waiter holds the slot.
    const prior = await store.findBookingByIdempotencyKey(entry.company_id, `waitlist:${entry.id}`);
    if (prior) {
      const live = await store.loadBooking(prior.id);
      if (live && live.status !== "cancelled") {
        try {
          await store.updateWaitlistEntry(entry.id, {
            status: "booked",
            offer_expires_at: null,
            offered_booking_id: null,
          });
        } catch {
          /* the sweep reconciliation retries the flip */
        }
        await confirmAdmittedBooking(store, live.id);
        return { ok: true, bookingId: live.id };
      }
    }
    return { ok: false, unavailable: true };
  }
  if (
    !entry.offer_expires_at ||
    !isOfferLive(entry.offer_expires_at, now) ||
    !entry.offered_booking_id
  ) {
    // An expired offer returns the waiter to the line immediately (the
    // sweep would do the same on its next pass). A stranded entry
    // (notified, no offer expiry) is left untouched here — the sweep's
    // stranded scan recovers it.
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
  if (
    !offered ||
    offered.status !== "cancelled" ||
    offered.company_id !== entry.company_id ||
    offered.service_id !== entry.service_id ||
    (entry.staff_id && offered.staff_id !== entry.staff_id)
  ) {
    return { ok: false, unavailable: true };
  }
  const staffId = offered.staff_id ?? entry.staff_id;
  if (!staffId) return { ok: false, unavailable: true };
  const company = await store.loadCompany(entry.company_id);
  if (!company) return { ok: false, unavailable: true };
  const config = getConfirmReleaseConfig(company);
  const deadline = computeConfirmDeadline(offered.scheduled_at, config.confirmDeadlineHours, now);
  // Captured before the flip below clears it: the released slot for the
  // offered booking is marked `filled` once the accept lands.
  const offeredBookingId = entry.offered_booking_id;
  let created: { id: string; scheduled_at: string };
  try {
    created = await store.admitBooking({
      companyId: entry.company_id,
      serviceId: entry.service_id,
      staffId,
      scheduledAt: offered.scheduled_at,
      locationId: offered.location_id,
      assignedStaffIds: offered.assigned_staff_ids,
      customerName: entry.customer_name,
      customerEmail: entry.customer_email,
      customerPhone: entry.customer_phone,
      partySize: entry.party_size ?? 1,
      idempotencyKey: `waitlist:${entry.id}`,
      confirmDeadline: deadline.toISOString(),
    });
  } catch {
    await store.updateWaitlistEntry(entry.id, {
      status: "waiting",
      offer_expires_at: null,
      offered_booking_id: null,
    });
    return { ok: false, unavailable: true };
  }
  // The booking exists now: the flip to `booked` is retried once, and a
  // persistent flip failure leaves the entry `notified` with its live
  // offer (NOT cleared) so the replay above / the sweep reconciliation
  // can repair it. The accept still succeeds — the waiter holds the slot.
  try {
    await store.updateWaitlistEntry(entry.id, {
      status: "booked",
      offer_expires_at: null,
      offered_booking_id: null,
    });
  } catch {
    try {
      await store.updateWaitlistEntry(entry.id, {
        status: "booked",
        offer_expires_at: null,
        offered_booking_id: null,
      });
    } catch {
      /* entry stays notified; the repair paths above cover it */
    }
  }
  const acceptConfirmed = await confirmAdmittedBooking(store, created.id);
  if (!acceptConfirmed) {
    // Observability only (Finding 16): the fallback is unchanged — the
    // booking stays pending under its normal confirm wave. Log the
    // failure so a broken accept-confirm is visible instead of silent.
    console.error("[2.2] waitlist accept post-admission confirm failed", {
      entryId: entry.id,
      bookingId: created.id,
    });
  }
  // The slot is filled. Best-effort: the accept already succeeded, so a
  // bookkeeping failure here must not fail it — the sweep reclaim above
  // marks the slot `filled` from the `booked` entry on its next pass.
  try {
    await store.updateReleasedSlot(offeredBookingId, {
      status: "filled",
      resolution: "filled",
    });
  } catch {
    /* the sweep reclaim covers it */
  }
  return { ok: true, bookingId: created.id };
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
  // Captured before the flip clears it: the released slot for the
  // declined offer goes back to `open` so the next waiter is offered it.
  const offeredBookingId = entry.offered_booking_id;
  await store.updateWaitlistEntry(entry.id, {
    status: "cancelled",
    offer_expires_at: null,
    offered_booking_id: null,
  });
  if (offeredBookingId) {
    // Best-effort: the decline already succeeded, so a bookkeeping
    // failure here must not fail it — the sweep reclaim above re-opens
    // the slot from the `cancelled` entry on its next pass.
    try {
      await store.updateReleasedSlot(offeredBookingId, {
        status: "open",
        offered_waitlist_entry_id: null,
        offered_at: null,
        resolution: null,
      });
    } catch {
      /* the sweep reclaim covers it */
    }
  }
  return { ok: true };
}

export interface WaitlistOfferDetail {
  entry: WaitlistEntryRow;
  companyName: string | null;
  companySlug: string | null;
  serviceName: string | null;
  staffName: string | null;
  locationName: string | null;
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
  const source = entry.offered_booking_id
    ? await store.loadBooking(entry.offered_booking_id)
    : null;
  const offered =
    source?.company_id === entry.company_id &&
    source.service_id === entry.service_id &&
    source.status === "cancelled"
      ? source
      : null;
  const company = await store.loadCompany(entry.company_id);
  return {
    entry,
    companyName: company?.name ?? null,
    companySlug: company?.slug ?? null,
    serviceName: offered?.service_name ?? null,
    staffName: offered?.staff_name ?? null,
    locationName: offered?.location_name ?? null,
    scheduledAt: offered?.scheduled_at ?? null,
    live:
      entry.status === "notified" && isOfferLive(entry.offer_expires_at, now) && Boolean(offered),
  };
}

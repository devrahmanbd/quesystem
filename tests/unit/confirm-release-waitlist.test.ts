/**
 * Phase 2.2 — two-step confirm + auto-release + waitlist backfill.
 *
 * Three layers, in order of strength:
 *   1. Pure config helpers (deadlines, holds, URLs) — exact values.
 *   2. Source-contract assertions — the migration, the cron route, the
 *      templates, and the server-function wiring exist and say what the
 *      design says. (The SQL itself is proven against the live staging
 *      database, not here.)
 *   3. Sweep / accept / decline logic against an in-memory fake store
 *      that models the RPC contracts faithfully (advisory-lock replay
 *      via the idempotency key, capacity rejection on a taken slot).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CONFIRM_DEADLINE_HOURS,
  DEFAULT_WAITLIST_HOLD_MINUTES,
  computeConfirmDeadline,
  computeNudgeAt,
  computeOfferExpiry,
  getConfirmReleaseConfig,
  isOfferLive,
  isReleaseDue,
  manageBookingUrl,
  resolvePublicBaseUrl,
  waitlistOfferUrl,
} from "../../src/lib/confirm-release-config";
import {
  NO_SHOW_GRACE_MINUTES,
  acceptWaitlistOffer,
  declineWaitlistOffer,
  getWaitlistOfferByToken,
  isMissingRelationError,
  matchesWaiter,
  pickChannel,
  reminderProviderForChannel,
  RELEASE_CANCEL_REASON,
  RELEASE_NOTICE_RECONCILE_HOURS,
  runConfirmReleaseSweep,
  type ConfirmReleaseStore,
  type ReleasedSlotRow,
  type ReminderRowSummary,
  type AdmissionArgs,
  type SweepBookingRow,
  type SweepCompanyRow,
  type WaitlistEntryRow,
} from "../../src/lib/confirm-release.server";
import {
  buildReminderIdempotencyKey,
  isWaitlistOfferReminderStale,
  PLANNED_WAVES,
  REMINDER_ORCHESTRATION_CONTRACT_VERSION,
  REMINDER_WAVES,
} from "../../src/lib/reminder-orchestration";
import { validateWaitlistJoinTarget } from "../../src/lib/workflows.functions";

const root = resolve(import.meta.dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

const NOW = new Date("2026-11-20T12:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const hoursAgo = (h: number) => iso(NOW.getTime() - h * 3_600_000);
const hoursAhead = (h: number) => iso(NOW.getTime() + h * 3_600_000);

describe("2.2 confirm/release config (D2)", () => {
  it("defaults to a 24h confirm deadline and a 15min waitlist hold", () => {
    expect(DEFAULT_CONFIRM_DEADLINE_HOURS).toBe(24);
    expect(DEFAULT_WAITLIST_HOLD_MINUTES).toBe(15);
    expect(getConfirmReleaseConfig(null)).toEqual({
      confirmDeadlineHours: 24,
      waitlistHoldMinutes: 15,
    });
    expect(getConfirmReleaseConfig({})).toEqual({
      confirmDeadlineHours: 24,
      waitlistHoldMinutes: 15,
    });
  });

  it("honours per-company overrides and falls back on out-of-range values", () => {
    expect(
      getConfirmReleaseConfig({ confirm_deadline_hours: 48, waitlist_hold_minutes: 30 }),
    ).toEqual({ confirmDeadlineHours: 48, waitlistHoldMinutes: 30 });
    expect(
      getConfirmReleaseConfig({ confirm_deadline_hours: 0, waitlist_hold_minutes: 200 }),
    ).toEqual({ confirmDeadlineHours: 24, waitlistHoldMinutes: 15 });
    expect(
      getConfirmReleaseConfig({ confirm_deadline_hours: 72, waitlist_hold_minutes: 5 }),
    ).toEqual({ confirmDeadlineHours: 72, waitlistHoldMinutes: 5 });
  });

  it("sets the deadline to scheduled minus the rule, normally", () => {
    const deadline = computeConfirmDeadline("2026-11-25T15:00:00.000Z", 24, NOW);
    expect(deadline.toISOString()).toBe("2026-11-24T15:00:00.000Z");
  });

  it("floors the deadline at now + 60m for bookings made inside the window", () => {
    // 2h before the appointment with a 24h rule would otherwise release instantly.
    const deadline = computeConfirmDeadline(hoursAhead(2), 24, NOW);
    expect(deadline.getTime() - NOW.getTime()).toBe(60 * 60_000);
  });

  it("expires a waitlist offer after the hold and nudges 2h before the deadline", () => {
    expect(computeOfferExpiry(NOW, 15).toISOString()).toBe(hoursAhead(0.25));
    expect(computeNudgeAt("2026-11-24T15:00:00.000Z", NOW).toISOString()).toBe(
      "2026-11-24T13:00:00.000Z",
    );
    // A deadline inside the nudge lead sends the nudge immediately.
    expect(computeNudgeAt(hoursAhead(1), NOW).getTime()).toBe(NOW.getTime());
  });

  it("judges offer liveness and release-due correctly", () => {
    expect(isOfferLive(hoursAhead(1), NOW)).toBe(true);
    expect(isOfferLive(hoursAgo(1), NOW)).toBe(false);
    expect(isOfferLive(null, NOW)).toBe(false);
    expect(isReleaseDue(hoursAgo(1), "pending", NOW)).toBe(true);
    expect(isReleaseDue(hoursAhead(1), "pending", NOW)).toBe(false);
    expect(isReleaseDue(hoursAgo(1), "confirmed", NOW)).toBe(false);
    expect(isReleaseDue(null, "pending", NOW)).toBe(false);
  });

  it("resolves the public base URL from env, with a production fallback", () => {
    expect(resolvePublicBaseUrl({ PUBLIC_SITE_URL: "https://staging.qubickle.com/" })).toBe(
      "https://staging.qubickle.com",
    );
    expect(resolvePublicBaseUrl({ SITE_URL: "https://example.com" })).toBe("https://example.com");
    expect(resolvePublicBaseUrl({})).toBe("https://que.qubickle.com");
    expect(manageBookingUrl("https://staging.qubickle.com", "acme-studio", "tok-1")).toBe(
      "https://staging.qubickle.com/u/acme-studio/booking/tok-1",
    );
    expect(waitlistOfferUrl("https://staging.qubickle.com", "wl-1")).toBe(
      "https://staging.qubickle.com/waitlist/wl-1",
    );
  });
});

describe("2.2 reminder vocabulary", () => {
  it("adds the four 2.2 waves to the closed vocabulary (contract 1.1.0)", () => {
    expect(REMINDER_ORCHESTRATION_CONTRACT_VERSION).toBe("1.1.0");
    for (const wave of [
      "booking_created",
      "day_before",
      "two_hours",
      "confirm_request",
      "confirm_nudge",
      "release_notice",
      "waitlist_offer",
    ]) {
      expect(REMINDER_WAVES).toContain(wave);
    }
    // Only the creation-time waves are planned by planReminderWaves;
    // release_notice and waitlist_offer are queued by the sweep.
    expect([...PLANNED_WAVES].sort()).toEqual(
      ["booking_created", "confirm_nudge", "confirm_request", "day_before", "two_hours"].sort(),
    );
    expect(PLANNED_WAVES).not.toContain("release_notice");
    expect(PLANNED_WAVES).not.toContain("waitlist_offer");
  });
});

describe("2.2 source contracts", () => {
  const migration = read("supabase/migrations/20261120010000_phase22_confirm_release_waitlist.sql");
  const cronRoute = read("src/routes/api/public/cron.confirm-release.ts");
  const retiredReminders = read("src/routes/api/public/cron.reminders.ts");
  const notifications = read("src/lib/notifications.server.ts");
  const orchestrator = read("src/lib/reminder-orchestration.ts");
  const bookingFns = read("src/lib/booking.functions.ts");
  const sweep = read("src/lib/confirm-release.server.ts");
  const waitlistPage = read("src/routes/waitlist.$token.tsx");
  const managePage = read("src/routes/u.$slug.booking.$token.tsx");
  const dispute = read("src/lib/dispute-evidence.functions.ts");

  it("migration adds the 2.2 columns without touching the status enum", () => {
    expect(migration).toContain("idempotency_key");
    expect(migration).toContain("confirm_deadline");
    expect(migration).toContain("confirm_deadline_hours");
    expect(migration).toContain("waitlist_hold_minutes");
    expect(migration).toContain("offer_expires_at");
    expect(migration).toContain("offered_booking_id");
    expect(migration).toContain("provider_message_id");
    expect(migration).toContain("NO booking_status enum change");
    expect(migration).not.toContain("ALTER TYPE");
    expect(migration).not.toContain("CREATE TYPE");
  });

  it("recovery migration adds released_slots, the atomic offer RPC, and drops dead 'expired'", () => {
    const recovery = read("supabase/migrations/20261125051000_waitlist_recovery.sql");
    // F1: persistent released-slot record + capture trigger + backfill.
    expect(recovery).toContain("CREATE TABLE IF NOT EXISTS public.released_slots");
    expect(recovery).toContain("capture_released_slot");
    expect(recovery).toContain("bookings_capture_released_slot");
    expect(recovery).toContain("ON CONFLICT (booking_id) DO NOTHING");
    // F2/F5/F8: atomic claim — per-slot advisory lock, waiting-only claim,
    // per-slot live-offer check, flip + reminder insert in one transaction.
    expect(recovery).toContain("offer_waitlist_slot");
    expect(recovery).toContain("pg_advisory_xact_lock");
    expect(recovery).toContain("que:waitlist-slot:");
    expect(recovery).toContain("FOR UPDATE");
    expect(recovery).toContain("slot_already_offered");
    expect(recovery).toContain("slot_taken");
    // The RPC is service-role-only, like the release RPC.
    expect(recovery).toContain(
      "REVOKE ALL ON FUNCTION public.offer_waitlist_slot(uuid, uuid, uuid, text, text, text, text, text, jsonb, timestamptz) FROM PUBLIC, anon, authenticated",
    );
    expect(recovery).toContain(
      "GRANT EXECUTE ON FUNCTION public.offer_waitlist_slot(uuid, uuid, uuid, text, text, text, text, text, jsonb, timestamptz) TO service_role",
    );
    // F11: the dead 'expired' value leaves the waitlist CHECK.
    expect(recovery).toContain("waitlist_status_check");
    const checkLine = recovery.split("\n").find((l) => l.includes("status IN ('waiting'"));
    expect(checkLine).toContain("status IN ('waiting', 'notified', 'booked', 'cancelled')");
    expect(checkLine).not.toContain("expired");
    // F9: the release marker the reconciliation scan matches on is the
    // release RPC's default reason.
    expect(recovery).toContain(RELEASE_CANCEL_REASON);
    expect(migration).toContain("_reason text DEFAULT 'Confirmation deadline passed'");
  });

  it("workflows cron no longer auto-promotes waitlist entries (F4 retired)", () => {
    const workflows = read("src/routes/api/public/cron.workflows.ts");
    // No waitlist table access, no dead /book?wl= link, no auto-promote.
    expect(workflows).not.toContain('from("waitlist")');
    expect(workflows).not.toContain("Book now: /book?wl=");
    expect(workflows).not.toContain("Auto-promote waitlist");
    expect(workflows).toContain("is RETIRED");
    // Steps 1–2 (workflow run scheduling/dispatch) are untouched.
    expect(workflows).toContain("workflow_runs");
    // The sweep is the single offer path and recovers stranded entries.
    expect(sweep).toContain("listStrandedOffers");
    expect(sweep).toContain("strandedRecovered");
  });

  it("the offer does not reserve the slot (F6, documented known behaviour)", () => {
    // The hold is advisory: the config states it, admission stays the
    // single atomic boundary, and the accept path re-validates capacity.
    const config = read("src/lib/confirm-release-config.ts");
    expect(config).toContain("does NOT");
    expect(config).toContain("reserve the slot");
    expect(sweep).toContain("does NOT reserve the slot");
    expect(sweep).toContain("first accept");
  });

  it("migration adds the idempotent admission, confirm, release, and lookup RPCs", () => {
    expect(migration).toContain("create_public_booking_serialized");
    expect(migration).toContain("_idempotency_key");
    expect(migration).toContain("_confirm_deadline");
    expect(migration).toContain("confirm_booking_by_management_token");
    expect(migration).toContain("release_unconfirmed_booking");
    expect(migration).toContain("find_booking_by_idempotency_key");
    expect(migration).toContain("Idempotency key already used for a different booking");
    // The release RPC is service-role-only: the sweep has no actor.
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.release_unconfirmed_booking(uuid, text) FROM PUBLIC, anon, authenticated",
    );
    expect(migration).toContain(
      "GRANT EXECUTE ON FUNCTION public.release_unconfirmed_booking(uuid, text) TO service_role",
    );
    // The wave CHECK covers the new waves.
    for (const wave of ["confirm_request", "confirm_nudge", "release_notice", "waitlist_offer"]) {
      expect(migration).toContain(`'${wave}'`);
    }
  });

  it("planner sets recipient_staff_id only for employee plans (Phase 15 FK bug)", () => {
    // Staging proof 2026-11-20: planReminderWaves threw
    // reminders_recipient_staff_id_fkey on the first live call, because
    // the customer plan's recipientId is the booking id and the appointee
    // plan's is the appointee id — neither is a staff_members id. The
    // whole upsert failed, so no waves were planned at all. The fix:
    // only employee plans (real staff ids) set the column.
    expect(orchestrator).toContain('p.role === "employee" && !p.recipientId.startsWith("owner:")');
    expect(orchestrator).not.toContain(
      'recipient_staff_id: p.role === "employee" && p.recipientId.startsWith("owner:") ? null : p.recipientId',
    );
    // The plans that prove the old line wrong: customer = booking id.
    expect(orchestrator).toContain("recipientId: b.id,");
    expect(orchestrator).toContain("recipientId: a.id,");
  });

  it("orchestrator dynamically imports notifications.server without a Vite-ignore (built app can dispatch)", () => {
    // Staging proof 2026-11-20: every dispatch from the built app threw
    // "Cannot find module .../notifications.server" because the import
    // carried a Vite-ignore directive, which the Nitro build leaves as a
    // path that does not exist in .output. Without the directive Rolldown
    // code-splits the module into its own chunk and rewrites the import.
    // (A static import was tried first: it breaks the nitro build by
    // pulling in worker-mailer, which needs cloudflare:sockets.)
    expect(orchestrator).toContain('await import("./notifications.server")');
    expect(orchestrator).not.toContain("@vite-ignore");
    // WS18 supersession: the worker-mailer pin that used to live here
    // protected the build from resolving cloudflare:sockets. The SMTP
    // transport is nodemailer now (Node-native), so the invariant is
    // stronger: notifications.server must not import worker-mailer or
    // cloudflare:sockets at all, and must send via nodemailer.
    const notifications = read("src/lib/notifications.server.ts");
    expect(notifications).not.toContain('"worker-mailer"');
    expect(notifications).not.toContain("WorkerMailer");
    expect(notifications).not.toContain('"cloudflare:sockets"');
    expect(notifications).toContain('from "nodemailer"');
    // The live workflows cron had the identical broken import; it now
    // routes through the notification router (2026-12-12), same dynamic
    // import discipline.
    const workflows = read("src/routes/api/public/cron.workflows.ts");
    expect(workflows).toContain('await import("@/lib/notification-adapters.server")');
    expect(workflows).not.toContain("@vite-ignore");
  });

  it("follow-up migration adds reminders.attempts (dispatch retry bookkeeping)", () => {
    // Staging proof 2026-11-20: two 2.2 email rows failed to send (no
    // SMTP host) and stayed pending with NULL error and unchanged
    // scheduled_at — the retry update writes a column that never
    // existed, so PostgREST rejected it and the rows retry forever.
    const attemptsMigration = read(
      "supabase/migrations/20261120020000_phase22_reminder_attempts.sql",
    );
    expect(attemptsMigration).toContain("attempts integer NOT NULL DEFAULT 0");
    const types = read("src/integrations/supabase/types.ts");
    expect(types).toContain("attempts: number;");
  });

  it("cron route uses the live bearer-secret pattern; the retired route stays retired", () => {
    expect(cronRoute).toContain("NOTIFICATIONS_CRON_SECRET");
    expect(cronRoute).toContain("timingSafeEqual");
    expect(cronRoute).toContain("Cron not configured");
    expect(cronRoute).toContain("Unauthorized");
    expect(cronRoute).toContain("runConfirmReleaseSweep");
    expect(retiredReminders).toContain("reminder_delivery_retired");
  });

  it("sendSmsTwilio returns the Twilio SID and the four 2.2 templates exist", () => {
    expect(notifications).toContain("Promise<string | null>");
    for (const tpl of [
      "booking_confirm_request",
      "booking_confirm_nudge",
      "booking_release_notice",
      "waitlist_offer",
    ]) {
      expect(notifications).toContain(tpl);
    }
    expect(notifications).toContain("confirm_url");
    expect(notifications).toContain("accept_url");
  });

  it("orchestrator plans confirm waves, queues sweep waves, and stores the SID", () => {
    expect(orchestrator).toContain("queueReminderRow");
    expect(orchestrator).toContain("provider_message_id");
    expect(orchestrator).toContain("confirm_request");
    expect(orchestrator).toContain("confirm_nudge");
    // A confirm for a settled booking is cancelled, never sent.
    expect(orchestrator).toContain("already confirmed");
    expect(orchestrator).toContain('update({ status: "cancelled", error: `booking');
  });

  it("booking creation takes an idempotency key, replays before the overlap check, and plans waves", () => {
    expect(bookingFns).toContain("idempotencyKey");
    expect(bookingFns).toContain("find_booking_by_idempotency_key");
    expect(bookingFns).toContain("_confirm_deadline");
    expect(bookingFns).toContain("planReminderWaves");
    expect(bookingFns).toContain("confirmBookingByToken");
    expect(bookingFns).toContain(
      'export const confirmBookingByToken = createServerFn({ method: "POST" })',
    );
    expect(bookingFns).toContain("confirm_booking_by_management_token");
  });

  it("confirm is a POST button on the manage-booking page, never a GET link", () => {
    expect(managePage).toContain("confirmBookingByToken");
    expect(managePage).toContain("Confirm booking");
    expect(managePage).toContain("confirm_deadline");
    expect(waitlistPage).toContain("Accept this spot");
    expect(waitlistPage).toContain("Decline");
  });

  it("D5 export is gated on owner/super/assigned-staff (D7, part-2 audit) and states the no-versioning limitation", () => {
    expect(dispute).toContain("exportDisputeEvidence");
    expect(dispute).not.toContain("requireCompanyAccess");
    expect(dispute).toContain("isAssignedStaff");
    expect(dispute).toContain("versioned: false");
    expect(dispute).toContain("does not version policies yet");
    expect(dispute).toContain("cancellationWindowHours");
    expect(dispute).toContain("communicationIntents");
    // The export is evidence, not credentials.
    expect(dispute).not.toContain("management_token:");
    expect(dispute).not.toContain("idempotency_key:");
  });
});

/* ------------------------------------------------------------------ */
/* Fake store: models the RPC contracts faithfully.                    */
/* - release: fail-closed (wrong status / deadline not passed throws; */
/*   already-cancelled replays as released:false).                    */
/* - admission: same idempotency key replays the same booking (the    */
/*   RPC replay check); a taken slot throws (capacity re-check under  */
/*   the advisory lock).                                              */
/* - reminders: the UNIQUE idempotency key is modelled — a queue with */
/*   a colliding key inserts nothing (ignoreDuplicates) but still     */
/*   returns true, exactly like queueReminderRow.                     */
/* - offer: `offerWaitlistSlot` is atomic — the entry flip, the       */
/*   reminder row, and the released-slot update commit together or    */
/*   not at all (a failure hook throws before any mutation).          */
/* - released_slots: the persistent freed-slot record the sweep       */
/*   offers from; the trigger/backfill are simulated by seeding.      */
/* ------------------------------------------------------------------ */

type FakeBooking = SweepBookingRow & {
  updated_at: string;
  idempotency_key: string | null;
  service_duration_minutes: number | null;
};

interface FakeState {
  bookings: FakeBooking[];
  entries: WaitlistEntryRow[];
  companies: SweepCompanyRow[];
  releasedSlots: ReleasedSlotRow[];
  reminders: FakeReminder[];
  planned: string[];
  confirmed: string[];
  admittedKeys: Map<string, { id: string; scheduled_at: string }>;
  /** Fail the next N updateWaitlistEntry calls (F7: flip failure). */
  failEntryUpdateCount: number;
  /** Fail the next offerWaitlistSlot call before any mutation (F2). */
  failNextOfferInsert: boolean;
  /** Fail the next N confirmBooking calls (F7: confirm failure). */
  failConfirmCount: number;
  /** Last nowIso seen by a time-taking store call — the fake's stand-in
   *  for the database clock inside offerWaitlistSlot (the real RPC uses
   *  now()). The sweep always calls listLiveOffersForSlot for the slot
   *  immediately before offering it, so this is fresh at offer time. */
  lastNowIso: string;
  // A13: what the refill actually booked / checked the slot for.
  lastAdmit: AdmissionArgs | null;
  lastSlot: { partySize: number } | null;
}

const COMPANY: SweepCompanyRow = {
  id: "co-1",
  slug: "acme",
  name: "Acme Studio",
  timezone: "America/Toronto",
  notify_sms_enabled: true,
  reminder_sms_enabled: true,
  notify_email_enabled: true,
  confirm_deadline_hours: null,
  waitlist_hold_minutes: null,
};

function booking(overrides: Partial<FakeBooking> & { id: string }): FakeBooking {
  return {
    company_id: "co-1",
    service_id: "svc-1",
    staff_id: "st-1",
    scheduled_at: hoursAhead(48),
    customer_name: "Ria",
    customer_email: "ria@example.com",
    customer_phone: "+12125550134",
    management_token: `tok-${overrides.id}`,
    confirm_deadline: null,
    status: "pending",
    cancel_reason: null,
    idempotency_key: null,
    updated_at: NOW.toISOString(),
    service_duration_minutes: 30,
    ...overrides,
  };
}

function entry(overrides: Partial<WaitlistEntryRow> & { id: string }): WaitlistEntryRow {
  return {
    company_id: "co-1",
    service_id: "svc-1",
    staff_id: null,
    customer_name: "Walt",
    customer_email: "walt@example.com",
    customer_phone: "+12125550135",
    preferred_from: null,
    preferred_to: null,
    party_size: 1,
    status: "waiting",
    notified_at: null,
    notify_token: `wl-${overrides.id}`,
    offer_expires_at: null,
    offered_booking_id: null,
    created_at: hoursAgo(2),
    ...overrides,
  };
}

function releasedSlot(
  overrides: Partial<ReleasedSlotRow> & { booking_id: string },
): ReleasedSlotRow {
  return {
    company_id: "co-1",
    service_id: "svc-1",
    staff_id: "st-1",
    scheduled_at: hoursAhead(48),
    released_at: NOW.toISOString(),
    status: "open",
    offered_waitlist_entry_id: null,
    offered_at: null,
    resolution: null,
    cancel_reason: RELEASE_CANCEL_REASON,
    ...overrides,
  };
}

function makeFakeStore(seed: Partial<FakeState> = {}): {
  store: ConfirmReleaseStore;
  state: FakeState;
} {
  const state: FakeState = {
    bookings: seed.bookings ?? [],
    entries: seed.entries ?? [],
    companies: seed.companies ?? [COMPANY],
    releasedSlots: seed.releasedSlots ?? [],
    reminders: seed.reminders ?? [],
    planned: [],
    confirmed: [],
    admittedKeys: new Map(),
    failEntryUpdateCount: seed.failEntryUpdateCount ?? 0,
    failNextOfferInsert: seed.failNextOfferInsert ?? false,
    failConfirmCount: seed.failConfirmCount ?? 0,
    lastNowIso: NOW.toISOString(),
    lastAdmit: null,
    lastSlot: null,
  };
  let nextBooking = 100;
  const slotLiveOffers = (args: {
    companyId: string;
    serviceId: string;
    staffId: string;
    scheduledAt: string;
    nowIso: string;
  }): WaitlistEntryRow[] => {
    return state.entries.filter((e) => {
      if (
        e.company_id !== args.companyId ||
        e.service_id !== args.serviceId ||
        e.status !== "notified" ||
        !e.offer_expires_at ||
        e.offer_expires_at <= args.nowIso ||
        !e.offered_booking_id
      ) {
        return false;
      }
      const b = state.bookings.find((x) => x.id === e.offered_booking_id);
      return (
        b !== undefined &&
        b.service_id === args.serviceId &&
        b.staff_id === args.staffId &&
        b.scheduled_at === args.scheduledAt
      );
    });
  };
  const store: ConfirmReleaseStore = {
    async listOverdueBookings(nowIso, limit) {
      return state.bookings
        .filter(
          (b) =>
            b.status === "pending" && b.confirm_deadline !== null && b.confirm_deadline <= nowIso,
        )
        .slice(0, limit);
    },
    async releaseBooking(bookingId) {
      const b = state.bookings.find((x) => x.id === bookingId);
      if (!b) throw new Error("Booking not found.");
      if (b.status === "cancelled") return { released: false };
      if (b.status !== "pending") throw new Error("Only pending bookings can be released.");
      if (!b.confirm_deadline || b.confirm_deadline > NOW.toISOString()) {
        throw new Error("Confirmation deadline has not passed.");
      }
      b.status = "cancelled";
      b.cancel_reason = RELEASE_CANCEL_REASON;
      b.updated_at = NOW.toISOString();
      return { released: true };
    },
    async listNoShowCandidates(nowIso, limit) {
      const nowMs = new Date(nowIso).getTime();
      return state.bookings
        .filter((b) => {
          if (b.status !== "confirmed") return false;
          const endMs =
            new Date(b.scheduled_at).getTime() + (b.service_duration_minutes ?? 30) * 60_000;
          return nowMs >= endMs + NO_SHOW_GRACE_MINUTES * 60_000;
        })
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
        .slice(0, limit);
    },
    async markNoShow(bookingId) {
      const b = state.bookings.find((x) => x.id === bookingId);
      if (!b) throw new Error("Booking not found.");
      if (b.status === "no_show") return { marked: false };
      if (b.status !== "confirmed") {
        throw new Error("Only confirmed bookings can be marked no-show.");
      }
      b.status = "no_show";
      b.updated_at = NOW.toISOString();
      return { marked: true };
    },
    async listStaleOffers(nowIso, limit) {
      return state.entries
        .filter(
          (e) =>
            e.status === "notified" && e.offer_expires_at !== null && e.offer_expires_at <= nowIso,
        )
        .slice(0, limit);
    },
    async listStrandedOffers(limit) {
      return state.entries
        .filter(
          (e) =>
            e.status === "notified" &&
            (e.offer_expires_at === null || e.offered_booking_id === null),
        )
        .slice(0, limit);
    },
    async updateWaitlistEntry(id, patch) {
      if (state.failEntryUpdateCount > 0) {
        state.failEntryUpdateCount -= 1;
        throw new Error("simulated waitlist update failure");
      }
      const e = state.entries.find((x) => x.id === id);
      if (!e) throw new Error("Waitlist entry not found.");
      Object.assign(e, patch);
    },
    async setMissingWaitlistToken(id, token) {
      const entry = state.entries.find((row) => row.id === id);
      if (!entry || entry.status !== "waiting" || entry.notify_token !== null) return false;
      await this.updateWaitlistEntry(id, { notify_token: token });
      return true;
    },
    async listRecentCancellations(sinceIso, limit) {
      return state.bookings
        .filter((b) => b.status === "cancelled" && b.updated_at >= sinceIso)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
        .slice(0, limit);
    },
    async listLiveOffersForSlot(args) {
      state.lastNowIso = args.nowIso;
      return slotLiveOffers(args).slice(0, 10);
    },
    async listWaitingEntries(companyId, serviceId) {
      return state.entries
        .filter(
          (e) => e.company_id === companyId && e.service_id === serviceId && e.status === "waiting",
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async loadCompany(companyId) {
      return state.companies.find((c) => c.id === companyId) ?? null;
    },
    async loadSecrets() {
      return { twilio_account_sid: "ACtest", ultramsg_instance_id: null, resend_api_key: null };
    },
    async loadBooking(bookingId) {
      return state.bookings.find((b) => b.id === bookingId) ?? null;
    },
    async loadWaitlistEntryByToken(token) {
      return state.entries.find((e) => e.notify_token === token) ?? null;
    },
    async loadWaitlistEntryById(id) {
      return state.entries.find((e) => e.id === id) ?? null;
    },
    async admitBooking(args) {
      state.lastAdmit = args;
      const seen = state.admittedKeys.get(args.idempotencyKey);
      if (seen) return seen; // RPC replay: same key -> same booking.
      const clash = state.bookings.find(
        (b) =>
          b.company_id === args.companyId &&
          b.service_id === args.serviceId &&
          b.staff_id === args.staffId &&
          b.scheduled_at === args.scheduledAt &&
          b.status !== "cancelled" &&
          b.status !== "no_show",
      );
      if (clash) throw new Error("That slot is already full.");
      const created = { id: `b-${nextBooking++}`, scheduled_at: args.scheduledAt };
      state.admittedKeys.set(args.idempotencyKey, created);
      state.bookings.push({
        id: created.id,
        company_id: args.companyId,
        service_id: args.serviceId,
        staff_id: args.staffId,
        scheduled_at: args.scheduledAt,
        customer_name: args.customerName,
        customer_email: args.customerEmail,
        customer_phone: args.customerPhone,
        management_token: `tok-${created.id}`,
        confirm_deadline: args.confirmDeadline,
        status: "pending",
        cancel_reason: null,
        idempotency_key: args.idempotencyKey,
        updated_at: NOW.toISOString(),
        service_duration_minutes: 30,
      });
      return created;
    },
    async findBookingByIdempotencyKey(companyId, idempotencyKey) {
      const seen = state.admittedKeys.get(idempotencyKey);
      if (!seen) return null;
      const b = state.bookings.find((x) => x.id === seen.id);
      // The RPC excludes cancelled bookings — a cancelled original does
      // not replay.
      if (!b || b.company_id !== companyId || b.status === "cancelled") return null;
      return { id: b.id, scheduled_at: b.scheduled_at, service_id: b.service_id as string };
    },
    async listUnconfirmedWaitlistBookings(limit) {
      return state.bookings
        .filter(
          (b) =>
            b.status === "pending" &&
            b.idempotency_key !== null &&
            b.idempotency_key.startsWith("waitlist:"),
        )
        .slice(0, limit) as Array<SweepBookingRow & { idempotency_key: string }>;
    },
    async confirmBooking(token) {
      if (state.failConfirmCount > 0) {
        state.failConfirmCount -= 1;
        throw new Error("simulated confirm failure");
      }
      const b = state.bookings.find((x) => x.management_token === token);
      if (!b) throw new Error("Booking not found.");
      if (b.status === "confirmed") return { alreadyConfirmed: true };
      if (b.status !== "pending") throw new Error("Booking cannot be confirmed.");
      b.status = "confirmed";
      state.confirmed.push(b.id);
      return { alreadyConfirmed: false };
    },
    async planWaves(bookingId) {
      state.planned.push(bookingId);
    },
    async queueReminder(opts) {
      const key = buildReminderIdempotencyKey(
        opts.bookingId,
        opts.role,
        opts.channel,
        opts.wave,
        opts.keyScope ?? null,
      );
      // UNIQUE key with ignoreDuplicates: a colliding queue inserts
      // nothing but still returns true — the F3 trap, modelled exactly.
      if (state.reminders.some((r) => r.key === key)) return true;
      state.reminders.push({
        wave: opts.wave,
        channel: opts.channel,
        bookingId: opts.bookingId,
        payload: (opts.payload ?? {}) as Record<string, unknown>,
        key,
        status: "pending",
        recipientPhone: opts.recipientPhone,
        recipientEmail: opts.recipientEmail,
      });
      return true;
    },
    async listRemindersForBookings(bookingIds, wave) {
      return state.reminders
        .filter((r) => bookingIds.includes(r.bookingId) && r.wave === wave)
        .map((r) => ({
          booking_id: r.bookingId,
          idempotency_key: r.key,
          status: r.status,
          channel: r.channel as ReminderRowSummary["channel"],
          recipient_phone: r.recipientPhone,
          recipient_email: r.recipientEmail,
          payload: r.payload,
        }));
    },
    async dispatchDue() {
      return { dispatched: state.reminders.length, failed: 0, truncated: false };
    },
    async slotIsFree(args) {
      state.lastSlot = { partySize: args.partySize };
      return !state.bookings.some(
        (b) =>
          b.company_id === args.companyId &&
          b.service_id === args.serviceId &&
          b.staff_id === args.staffId &&
          b.scheduled_at === args.scheduledAt &&
          b.status !== "cancelled" &&
          b.status !== "no_show",
      );
    },
    async offerWaitlistSlot(args) {
      // Atomic claim (F2/F5/F8), modelled as one commit point: every
      // check runs first, then the flip + reminder + slot update land
      // together. A failure before the commit point mutates nothing.
      const e = state.entries.find((x) => x.id === args.entryId);
      if (!e) return { offered: false, reason: "entry_not_found" };
      if (e.company_id !== args.companyId) return { offered: false, reason: "company_mismatch" };
      if (e.status !== "waiting") return { offered: false, reason: "not_waiting" };
      const b = state.bookings.find((x) => x.id === args.bookingId);
      if (!b) return { offered: false, reason: "booking_not_found" };
      if (b.company_id !== args.companyId) return { offered: false, reason: "company_mismatch" };
      if (b.status !== "cancelled") return { offered: false, reason: "booking_not_cancelled" };
      if (e.service_id !== b.service_id) return { offered: false, reason: "service_mismatch" };
      if (e.staff_id && b.staff_id && e.staff_id !== b.staff_id) {
        return { offered: false, reason: "staff_mismatch" };
      }
      const slotTime = new Date(b.scheduled_at).getTime();
      if (e.preferred_from && slotTime < new Date(e.preferred_from).getTime()) {
        return { offered: false, reason: "outside_window" };
      }
      if (e.preferred_to && slotTime > new Date(e.preferred_to).getTime()) {
        return { offered: false, reason: "outside_window" };
      }
      const live = slotLiveOffers({
        companyId: args.companyId,
        serviceId: b.service_id as string,
        staffId: b.staff_id as string,
        scheduledAt: b.scheduled_at,
        nowIso: state.lastNowIso,
      });
      if (live.length > 0) return { offered: false, reason: "slot_already_offered" };
      const taken = state.bookings.some(
        (x) =>
          x.company_id === args.companyId &&
          x.service_id === b.service_id &&
          x.staff_id === b.staff_id &&
          x.scheduled_at === b.scheduled_at &&
          x.status !== "cancelled" &&
          x.status !== "no_show",
      );
      if (taken) return { offered: false, reason: "slot_taken" };
      if (state.failNextOfferInsert) {
        state.failNextOfferInsert = false;
        throw new Error("simulated reminder insert failure");
      }
      // Commit point: flip + reminder + released-slot update together.
      e.status = "notified";
      e.notified_at = NOW.toISOString();
      e.offer_expires_at = args.expiresAt;
      e.offered_booking_id = args.bookingId;
      state.reminders.push({
        wave: "waitlist_offer",
        channel: args.channel,
        bookingId: args.bookingId,
        payload: (args.payload ?? {}) as Record<string, unknown>,
        key: args.idempotencyKey,
        status: "pending",
        recipientPhone: args.recipientPhone,
        recipientEmail: args.recipientEmail,
      });
      const slot = state.releasedSlots.find((r) => r.booking_id === args.bookingId);
      if (slot) {
        slot.status = "offered";
        slot.offered_waitlist_entry_id = args.entryId;
        slot.offered_at = NOW.toISOString();
      }
      return { offered: true };
    },
    async listOpenReleasedSlots(nowIso, limit) {
      return state.releasedSlots
        .filter((r) => r.status === "open" && r.scheduled_at > nowIso)
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
        .slice(0, limit);
    },
    async listOfferedReleasedSlots(limit) {
      return state.releasedSlots
        .filter((r) => r.status === "offered")
        .sort((a, b) => (a.offered_at ?? "").localeCompare(b.offered_at ?? ""))
        .slice(0, limit);
    },
    async listRecentReleasedSlots(sinceIso, limit) {
      return state.releasedSlots
        .filter((r) => r.released_at >= sinceIso)
        .sort((a, b) => a.released_at.localeCompare(b.released_at))
        .slice(0, limit);
    },
    async recordReleasedSlots(rows) {
      let inserted = 0;
      for (const r of rows) {
        if (state.releasedSlots.some((x) => x.booking_id === r.bookingId)) continue;
        state.releasedSlots.push({
          booking_id: r.bookingId,
          company_id: r.companyId,
          service_id: r.serviceId,
          staff_id: r.staffId,
          scheduled_at: r.scheduledAt,
          released_at: r.releasedAt,
          status: "open",
          offered_waitlist_entry_id: null,
          offered_at: null,
          resolution: null,
          cancel_reason: r.cancelReason ?? null,
        });
        inserted += 1;
      }
      return inserted;
    },
    async updateReleasedSlot(bookingId, patch) {
      const slot = state.releasedSlots.find((r) => r.booking_id === bookingId);
      if (slot) Object.assign(slot, patch);
    },
    async closeStaleReleasedSlots(nowIso) {
      let closed = 0;
      for (const r of state.releasedSlots) {
        if ((r.status === "open" || r.status === "offered") && r.scheduled_at <= nowIso) {
          r.status = "closed";
          r.resolution = "stale";
          closed += 1;
        }
      }
      return closed;
    },
  };
  return { store, state };
}

describe("2.2 sweep (fake store)", () => {
  it("releases overdue bookings, notifies the customer, and leaves the rest alone", async () => {
    const overdue = booking({ id: "b-overdue", confirm_deadline: hoursAgo(1) });
    const future = booking({ id: "b-future", confirm_deadline: hoursAhead(5) });
    const noDeadline = booking({ id: "b-nodeadline", confirm_deadline: null });
    const { store, state } = makeFakeStore({ bookings: [overdue, future, noDeadline] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.released).toBe(1);
    expect(outcome.releaseNotices).toBe(1);
    expect(outcome.errors).toEqual([]);
    expect(overdue.status).toBe("cancelled");
    expect(future.status).toBe("pending");
    expect(noDeadline.status).toBe("pending");
    expect(state.reminders).toContainEqual(
      expect.objectContaining({ wave: "release_notice", bookingId: "b-overdue", channel: "sms" }),
    );
    expect(outcome.dispatched).toBe(1);
  });

  it("marks confirmed bookings past end + grace as no-show, and leaves the rest alone", async () => {
    // Rule (Finding 5): still confirmed, scheduled end more than the
    // 60-minute grace ago -> no_show. A booking inside the grace, a
    // future booking, and a pending booking are all untouched.
    const overdue = booking({
      id: "b-past",
      status: "confirmed",
      scheduled_at: hoursAgo(3),
      service_duration_minutes: 30,
    });
    const inGrace = booking({
      id: "b-grace",
      status: "confirmed",
      scheduled_at: hoursAgo(1),
      service_duration_minutes: 30,
    });
    const future = booking({ id: "b-future", status: "confirmed" });
    const pending = booking({
      id: "b-pending",
      status: "pending",
      scheduled_at: hoursAgo(3),
    });
    const { store } = makeFakeStore({ bookings: [overdue, inGrace, future, pending] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.noShow).toBe(1);
    expect(outcome.errors).toEqual([]);
    expect(overdue.status).toBe("no_show");
    expect(inGrace.status).toBe("confirmed");
    expect(future.status).toBe("confirmed");
    expect(pending.status).toBe("pending");
  });

  it("records a no-show failure without blocking the sweep", async () => {
    const past = booking({
      id: "b-past",
      status: "confirmed",
      scheduled_at: hoursAgo(3),
    });
    const already = booking({
      id: "b-already",
      status: "no_show",
      scheduled_at: hoursAgo(5),
    });
    const overdue = booking({ id: "b-overdue", confirm_deadline: hoursAgo(1) });
    const { store } = makeFakeStore({ bookings: [past, already, overdue] });
    store.markNoShow = async () => {
      throw new Error("boom");
    };

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.noShow).toBe(0);
    expect(outcome.released).toBe(1);
    expect(outcome.errors).toEqual(["no-show b-past: boom"]);
    expect(past.status).toBe("confirmed");
    expect(already.status).toBe("no_show");
  });

  it("returns expired offers to waiting, keeping queue position", async () => {
    const stale = entry({
      id: "e-stale",
      status: "notified",
      notified_at: hoursAgo(1),
      offer_expires_at: hoursAgo(0.5),
      offered_booking_id: "b-freed",
    });
    const live = entry({
      id: "e-live",
      status: "notified",
      notified_at: hoursAgo(0.1),
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    const { store } = makeFakeStore({ entries: [stale, live] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersExpired).toBe(1);
    expect(stale.status).toBe("waiting");
    expect(stale.offer_expires_at).toBeNull();
    expect(stale.offered_booking_id).toBeNull();
    expect(stale.created_at).toBe(hoursAgo(2)); // position kept
    expect(live.status).toBe("notified");
  });

  it("offers a freed slot to the oldest matching waiter with an accept link", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      scheduled_at: hoursAhead(48),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1", created_at: hoursAgo(3) });
    const later = entry({ id: "e-2", created_at: hoursAgo(1) });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [later, waiter] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(1);
    expect(waiter.status).toBe("notified");
    expect(waiter.offered_booking_id).toBe("b-freed");
    expect(waiter.offer_expires_at).toBe(hoursAhead(0.25));
    expect(later.status).toBe("waiting");
    const offer = state.reminders.find((r) => r.wave === "waitlist_offer");
    expect(offer).toBeDefined();
    expect(offer?.channel).toBe("sms");
    expect(offer?.payload.accept_url).toBe("https://que.qubickle.com/waitlist/wl-e-1");
    expect(offer?.payload.customer_name).toBe("Walt");
  });

  it("mints a notify token for a tokenless waiter so the offer is never born dead", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      scheduled_at: hoursAhead(48),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    // An entry holding no notify_token (a row that predates join-time
    // minting, or one created outside joinWaitlist). Before the fix the
    // sweep claimed the offer anyway and queued accept_url: "" — a
    // `notified` offer whose link the token lookup could never match.
    const waiter = entry({ id: "e-legacy", created_at: hoursAgo(3), notify_token: null });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [waiter] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(1);
    expect(waiter.status).toBe("notified");
    expect(waiter.notify_token).toMatch(/^[0-9a-f]{32}$/);
    const offer = state.reminders.find((r) => r.wave === "waitlist_offer");
    expect(offer).toBeDefined();
    expect(offer?.payload.accept_url).toBe(
      `https://que.qubickle.com/waitlist/${waiter.notify_token}`,
    );
    // The minted link actually resolves end to end: the accept path
    // finds the entry by the persisted token and completes the refill.
    const accepted = await acceptWaitlistOffer(waiter.notify_token as string, store, NOW);
    expect(accepted.ok).toBe(true);
    expect(waiter.status).toBe("booked");
  });

  it("skips the offer when the notify-token persist fails instead of claiming a dead offer", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      scheduled_at: hoursAhead(48),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-legacy", created_at: hoursAgo(3), notify_token: null });
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [waiter],
      failEntryUpdateCount: 1,
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(0);
    expect(waiter.status).toBe("waiting");
    expect(state.reminders.find((r) => r.wave === "waitlist_offer")).toBeUndefined();
    expect(outcome.errors.some((e) => e.includes("mint notify token"))).toBe(true);
  });

  it("cannot replace another sweep's persisted waitlist token", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      scheduled_at: hoursAhead(48),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-legacy", created_at: hoursAgo(3), notify_token: null });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [waiter] });
    const setMissingToken = store.setMissingWaitlistToken.bind(store);
    store.setMissingWaitlistToken = async (id, token) => {
      waiter.notify_token = "winning-sweep-token";
      return setMissingToken(id, token);
    };

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(waiter.notify_token).toBe("winning-sweep-token");
    expect(outcome.offersMade).toBe(0);
    expect(state.reminders.some((row) => row.wave === "waitlist_offer")).toBe(false);
  });

  it("expiry re-opens the released slot alongside the entry transition", async () => {
    const stale = entry({
      id: "e-stale",
      status: "notified",
      notified_at: hoursAgo(1),
      offer_expires_at: hoursAgo(0.5),
      offered_booking_id: "b-freed",
      // Window excludes the slot, so the same pass cannot re-offer it:
      // this test pins the transition itself, not the re-offer cycle.
      preferred_from: hoursAgo(3),
      preferred_to: hoursAgo(1),
    });
    const slot = releasedSlot({
      booking_id: "b-freed",
      status: "offered",
      offered_waitlist_entry_id: "e-stale",
      offered_at: hoursAgo(1),
    });
    const { store } = makeFakeStore({ entries: [stale], releasedSlots: [slot] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersExpired).toBe(1);
    expect(stale.status).toBe("waiting");
    expect(stale.offer_expires_at).toBeNull();
    expect(stale.offered_booking_id).toBeNull();
    expect(slot.status).toBe("open");
    expect(slot.offered_waitlist_entry_id).toBeNull();
    expect(slot.offered_at).toBeNull();
  });

  it("A13: offering a party-4 waiter checks the slot for 4 seats, not 1", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      scheduled_at: hoursAhead(48),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1", created_at: hoursAgo(3), party_size: 4 });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [waiter] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(1);
    expect(state.lastSlot).toEqual({ partySize: 4 });
  });

  it("does not offer a slot that has already been rebooked", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const rebooked = booking({ id: "b-new", status: "confirmed" });
    const waiter = entry({ id: "e-1" });
    const { store } = makeFakeStore({ bookings: [freed, rebooked], entries: [waiter] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(0);
    expect(waiter.status).toBe("waiting");
  });

  it("does not double-offer a slot that already has a live offer", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const alreadyOffered = entry({
      id: "e-1",
      status: "notified",
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    const waiter = entry({ id: "e-2" });
    const { store } = makeFakeStore({ bookings: [freed], entries: [alreadyOffered, waiter] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(0);
    expect(waiter.status).toBe("waiting");
  });

  it("matches waiters by staff and preferred window", () => {
    const freed = booking({ id: "b-freed" });
    expect(matchesWaiter(entry({ id: "e-1" }), freed)).toBe(true);
    expect(matchesWaiter(entry({ id: "e-2", staff_id: "st-9" }), freed)).toBe(false);
    expect(matchesWaiter(entry({ id: "e-3", preferred_from: hoursAhead(72) }), freed)).toBe(false);
    expect(matchesWaiter(entry({ id: "e-4", preferred_to: hoursAgo(1) }), freed)).toBe(false);
    expect(
      matchesWaiter(
        entry({ id: "e-5", preferred_from: hoursAgo(1), preferred_to: hoursAhead(72) }),
        freed,
      ),
    ).toBe(true);
  });

  it("picks sms with a gateway + phone, email without a phone, in_app with neither", () => {
    const company = COMPANY;
    const secrets = { twilio_account_sid: "ACtest", ultramsg_instance_id: null };
    expect(pickChannel(company, secrets, "+12125550134", "a@example.com")).toBe("sms");
    expect(pickChannel(company, secrets, null, "a@example.com")).toBe("email");
    expect(pickChannel(company, secrets, null, null)).toBe("in_app");
    expect(pickChannel(company, null, "+12125550134", "a@example.com")).toBe("email");
    expect(
      pickChannel(
        { ...company, notify_sms_enabled: false },
        secrets,
        "+12125550134",
        "a@example.com",
      ),
    ).toBe("email");
  });
});

describe("2.2 waitlist accept / decline (fake store)", () => {
  function liveOfferSeed() {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const offered = entry({
      id: "e-1",
      status: "notified",
      notified_at: hoursAgo(0.1),
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    return { freed, offered };
  }

  it("accept claims the slot, confirms the booking, and plans its waves", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [offered] });

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);

    expect(result.ok).toBe(true);
    expect(result.bookingId).toBe("b-100");
    expect(offered.status).toBe("booked");
    // The accept click IS the confirmation: the new booking is confirmed.
    expect(state.confirmed).toContain("b-100");
    expect(state.planned).toContain("b-100");
    // The admission carried the waitlist idempotency key.
    expect(state.admittedKeys.has("waitlist:e-1")).toBe(true);
  });

  it("A13: accept books the waiter's party size, not 1", async () => {
    const { freed, offered } = liveOfferSeed();
    offered.party_size = 4;
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [offered] });

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);

    expect(result.ok).toBe(true);
    expect(state.lastAdmit?.partySize).toBe(4);
  });

  it("accept still succeeds when the post-admission confirm fails, and logs the failure", async () => {
    // Finding 16: the fallback is preserved (the booking exists and stays
    // pending under its normal confirm wave); the failure is now
    // observable instead of silently swallowed.
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [offered] });
    store.confirmBooking = async () => {
      throw new Error("confirm down");
    };
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await acceptWaitlistOffer("wl-e-1", store, NOW);

      expect(result.ok).toBe(true);
      expect(offered.status).toBe("booked");
      const created = state.bookings.find((b) => b.id === result.bookingId);
      expect(created?.status).toBe("pending");
      expect(errorSpy).toHaveBeenCalledWith(
        "[2.2] waitlist accept post-admission confirm failed",
        expect.objectContaining({ entryId: "e-1", bookingId: result.bookingId }),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("accept of an expired offer is unavailable and returns the waiter to the line", async () => {
    const { freed, offered } = liveOfferSeed();
    offered.offer_expires_at = hoursAgo(0.5);
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [offered] });

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);

    expect(result).toEqual({ ok: false, unavailable: true });
    expect(offered.status).toBe("waiting");
    expect(offered.offer_expires_at).toBeNull();
    expect(state.bookings).toHaveLength(1); // nothing admitted
  });

  it("refill race: two waiters, one slot — one wins, the other re-queues", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const first = entry({
      id: "e-1",
      status: "notified",
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    const second = entry({
      id: "e-2",
      status: "notified",
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [first, second] });

    const a = await acceptWaitlistOffer("wl-e-1", store, NOW);
    const b = await acceptWaitlistOffer("wl-e-2", store, NOW);

    expect(a.ok).toBe(true);
    expect(b).toEqual({ ok: false, unavailable: true });
    expect(first.status).toBe("booked");
    expect(second.status).toBe("waiting");
    expect(second.offer_expires_at).toBeNull();
    // Exactly one live booking exists at the slot.
    const live = state.bookings.filter(
      (x) => x.scheduled_at === freed.scheduled_at && x.status !== "cancelled",
    );
    expect(live).toHaveLength(1);
    expect(live[0].id).toBe(a.bookingId);
  });

  it("decline opts the waiter out of the entry", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store } = makeFakeStore({ bookings: [freed], entries: [offered] });

    await expect(declineWaitlistOffer("wl-e-1", store)).resolves.toEqual({ ok: true });
    expect(offered.status).toBe("cancelled");
    expect(offered.offer_expires_at).toBeNull();
    await expect(declineWaitlistOffer("wl-unknown", store)).rejects.toThrow(
      "Waitlist offer not found.",
    );
  });

  it("offer detail reports liveness and the freed slot", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store } = makeFakeStore({ bookings: [freed], entries: [offered] });

    const detail = await getWaitlistOfferByToken("wl-e-1", store, NOW);
    expect(detail?.live).toBe(true);
    expect(detail?.scheduledAt).toBe(freed.scheduled_at);
    expect(detail?.companySlug).toBe("acme");
    expect(await getWaitlistOfferByToken("wl-unknown", store, NOW)).toBeNull();

    offered.offer_expires_at = hoursAgo(0.5);
    const expired = await getWaitlistOfferByToken("wl-e-1", store, NOW);
    expect(expired?.live).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* Recovery-round tests (F1–F15). Each finding gets at least one     */
/* behavioural test against the fake store plus a source-contract    */
/* pin where the behaviour lives in SQL or in a pure helper.         */
/* ------------------------------------------------------------------ */

describe("F3 re-offer idempotency (fake store)", () => {
  it("builds the old 4-part key without a scope and a scoped key with one", () => {
    expect(buildReminderIdempotencyKey("b-1", "customer", "sms", "confirm_request")).toBe(
      "b-1|customer|sms|confirm_request",
    );
    // Confirm waves are unaffected: no scope is ever passed for them.
    expect(buildReminderIdempotencyKey("b-1", "customer", "sms", "waitlist_offer")).toBe(
      "b-1|customer|sms|waitlist_offer",
    );
    const scoped = buildReminderIdempotencyKey(
      "b-1",
      "customer",
      "sms",
      "waitlist_offer",
      "entry:e-1:2026-11-20T12:15:00.000Z",
    );
    expect(scoped).toBe("b-1|customer|sms|waitlist_offer|entry:e-1:2026-11-20T12:15:00.000Z");
    // Same waiter, new expiry (re-offer after expiry) => a new key.
    expect(
      buildReminderIdempotencyKey(
        "b-1",
        "customer",
        "sms",
        "waitlist_offer",
        "entry:e-1:2026-11-20T12:31:00.000Z",
      ),
    ).not.toBe(scoped);
  });

  it("re-offers to the second waiter after the first declines — and notifies them", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const first = entry({ id: "e-1", created_at: hoursAgo(3) });
    const second = entry({ id: "e-2", created_at: hoursAgo(1) });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [second, first] });

    const o1 = await runConfirmReleaseSweep(NOW, store);
    expect(o1.offersMade).toBe(1);
    expect(first.status).toBe("notified");
    expect(state.reminders.filter((r) => r.wave === "waitlist_offer")).toHaveLength(1);

    // The first waiter declines; the slot re-opens and the second waiter
    // is offered it. Before the fix the second waiter's row collided with
    // the first waiter's key and was silently dropped (F3).
    await declineWaitlistOffer("wl-e-1", store);
    expect(first.status).toBe("cancelled");
    const o2 = await runConfirmReleaseSweep(NOW, store);
    expect(o2.offersMade).toBe(1);
    expect(second.status).toBe("notified");
    const offerRows = state.reminders.filter((r) => r.wave === "waitlist_offer");
    expect(offerRows).toHaveLength(2);
    expect(new Set(offerRows.map((r) => r.key)).size).toBe(2);
  });

  it("re-offers to the same waiter after expiry — with a fresh notification", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1", created_at: hoursAgo(3) });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [waiter] });

    const o1 = await runConfirmReleaseSweep(NOW, store);
    expect(o1.offersMade).toBe(1);
    expect(state.reminders.filter((r) => r.wave === "waitlist_offer")).toHaveLength(1);

    // 16 minutes later the 15-minute hold has expired: the offer returns
    // to waiting and the same (still oldest) waiter is offered again —
    // this time with a new reminder row, not a silent key collision.
    const later = new Date(NOW.getTime() + 16 * 60_000);
    const o2 = await runConfirmReleaseSweep(later, store);
    expect(o2.offersExpired).toBe(1);
    expect(o2.offersMade).toBe(1);
    expect(waiter.status).toBe("notified");
    const offerRows = state.reminders.filter((r) => r.wave === "waitlist_offer");
    expect(offerRows).toHaveLength(2);
    expect(new Set(offerRows.map((r) => r.key)).size).toBe(2);
  });
});

describe("F1 persistent released slots (fake store)", () => {
  it("offers a slot freed long before the sweep's 60-minute lookback", async () => {
    // The cancellation is 3 hours old (outside FREED_SLOT_LOOKBACK_MINUTES)
    // but the capture trigger recorded it, so the sweep still offers it.
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: hoursAgo(3),
    });
    const waiter = entry({ id: "e-1" });
    const slot = releasedSlot({ booking_id: "b-freed", released_at: hoursAgo(3) });
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [waiter],
      releasedSlots: [slot],
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(1);
    expect(waiter.status).toBe("notified");
    expect(slot.status).toBe("offered");
    expect(slot.offered_waitlist_entry_id).toBe("e-1");
    expect(state.reminders.some((r) => r.wave === "waitlist_offer")).toBe(true);
  });

  it("keeps a slot open with no waiter yet, then offers it when one joins", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [] });

    const o1 = await runConfirmReleaseSweep(NOW, store);
    expect(o1.offersMade).toBe(0);
    expect(state.releasedSlots).toHaveLength(1);
    expect(state.releasedSlots[0].status).toBe("open");

    state.entries.push(entry({ id: "e-1" }));
    const o2 = await runConfirmReleaseSweep(NOW, store);
    expect(o2.offersMade).toBe(1);
    expect(state.entries[0].status).toBe("notified");
  });

  it("closes a slot whose time has passed instead of offering it forever", async () => {
    const past = booking({
      id: "b-past",
      status: "cancelled",
      scheduled_at: hoursAgo(1),
      updated_at: hoursAgo(2),
    });
    const slot = releasedSlot({
      booking_id: "b-past",
      scheduled_at: hoursAgo(1),
      released_at: hoursAgo(2),
    });
    const waiter = entry({ id: "e-1" });
    const { store, state } = makeFakeStore({
      bookings: [past],
      entries: [waiter],
      releasedSlots: [slot],
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(0);
    expect(outcome.releasedSlotsClosed).toBe(1);
    expect(slot.status).toBe("closed");
    expect(slot.resolution).toBe("stale");
  });

  it("marks the slot filled on accept and re-opens it on decline", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1" });
    const slot = releasedSlot({ booking_id: "b-freed" });
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [waiter],
      releasedSlots: [slot],
    });
    await runConfirmReleaseSweep(NOW, store);
    expect(slot.status).toBe("offered");

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(result.ok).toBe(true);
    expect(slot.status).toBe("filled");

    // Decline path: a fresh offer at a different time, declined,
    // re-opens the slot. (A different time: the first slot is filled by
    // the accept above, so reusing its instant would read as rebooked.)
    const freed2 = booking({
      id: "b-freed2",
      status: "cancelled",
      scheduled_at: hoursAhead(72),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter2 = entry({ id: "e-2" });
    const slot2 = releasedSlot({ booking_id: "b-freed2", scheduled_at: hoursAhead(72) });
    state.bookings.push(freed2);
    state.entries.push(waiter2);
    state.releasedSlots.push(slot2);
    await runConfirmReleaseSweep(NOW, store);
    expect(waiter2.status).toBe("notified");
    await declineWaitlistOffer("wl-e-2", store);
    expect(slot2.status).toBe("open");
  });
});

describe("F2/F5/F8 atomic offer (fake store)", () => {
  it("a failed offer leaves the entry waiting, the slot open, and no reminder", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1" });
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [waiter],
      failNextOfferInsert: true,
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(0);
    expect(outcome.errors.length).toBe(1);
    expect(outcome.errors[0]).toContain("offer b-freed");
    expect(waiter.status).toBe("waiting");
    expect(waiter.offered_booking_id).toBeNull();
    expect(state.reminders.filter((r) => r.wave === "waitlist_offer")).toHaveLength(0);
    expect(state.releasedSlots[0].status).toBe("open");
  });

  it("the atomic claim refuses a non-waiting entry and a second live offer for the slot", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1" });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [waiter] });
    const first = await store.offerWaitlistSlot({
      entryId: "e-1",
      bookingId: "b-freed",
      companyId: "co-1",
      channel: "sms",
      recipientPhone: "+12125550135",
      recipientEmail: "walt@example.com",
      provider: "twilio",
      idempotencyKey: "b-freed|customer|sms|waitlist_offer|entry:e-1",
      payload: {},
      expiresAt: hoursAhead(0.25),
    });
    expect(first.offered).toBe(true);
    // Same entry again: no longer waiting.
    const again = await store.offerWaitlistSlot({
      entryId: "e-1",
      bookingId: "b-freed",
      companyId: "co-1",
      channel: "sms",
      recipientPhone: "+12125550135",
      recipientEmail: "walt@example.com",
      provider: "twilio",
      idempotencyKey: "b-freed|customer|sms|waitlist_offer|entry:e-1",
      payload: {},
      expiresAt: hoursAhead(0.25),
    });
    expect(again).toEqual({ offered: false, reason: "not_waiting" });
    expect(state.reminders.filter((r) => r.wave === "waitlist_offer")).toHaveLength(1);
  });

  it("two cancelled bookings for one slot yield one live offer, not two (F8)", async () => {
    const slotTime = hoursAhead(48);
    const freed1 = booking({
      id: "b-freed1",
      status: "cancelled",
      scheduled_at: slotTime,
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const freed2 = booking({
      id: "b-freed2",
      status: "cancelled",
      scheduled_at: slotTime,
      updated_at: iso(NOW.getTime() - 4 * 60_000),
    });
    const first = entry({ id: "e-1", created_at: hoursAgo(3) });
    const second = entry({ id: "e-2", created_at: hoursAgo(1) });
    const { store } = makeFakeStore({
      bookings: [freed1, freed2],
      entries: [second, first],
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.offersMade).toBe(1);
    expect(first.status).toBe("notified");
    expect(second.status).toBe("waiting");
  });

  it("accept at capacity is unavailable and the waiter re-queues", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      scheduled_at: hoursAhead(48),
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const taken = booking({ id: "b-taken", status: "confirmed", scheduled_at: hoursAhead(48) });
    const offered = entry({
      id: "e-1",
      status: "notified",
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    const { store } = makeFakeStore({ bookings: [freed, taken], entries: [offered] });

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);

    expect(result).toEqual({ ok: false, unavailable: true });
    expect(offered.status).toBe("waiting");
    expect(offered.offer_expires_at).toBeNull();
  });
});

describe("F7 accept-path recovery (fake store)", () => {
  function liveOfferSeed() {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const offered = entry({
      id: "e-1",
      status: "notified",
      notified_at: hoursAgo(0.1),
      offer_expires_at: hoursAhead(0.2),
      offered_booking_id: "b-freed",
    });
    return { freed, offered };
  }

  it("a flip failure is retried: the accept still succeeds and the entry ends booked", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [offered],
      failEntryUpdateCount: 1,
    });

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);

    expect(result.ok).toBe(true);
    expect(result.bookingId).toBe("b-100");
    expect(offered.status).toBe("booked");
    expect(state.confirmed).toContain("b-100");
  });

  it("a double flip failure orphans nothing: the retry replays the same booking", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [offered],
      failEntryUpdateCount: 2,
    });

    // First accept admits the booking but both flip attempts fail — the
    // entry stays `notified` with its live offer. The accept still
    // returns the booking: the waiter holds the slot.
    const first = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(first.ok).toBe(true);
    expect(first.bookingId).toBe("b-100");
    expect(offered.status).toBe("notified");
    expect(state.bookings.filter((b) => b.id === "b-100")).toHaveLength(1);

    // The waiter's retry replays the idempotency key instead of
    // short-circuiting at the status check — same booking, entry booked.
    const second = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(second.ok).toBe(true);
    expect(second.bookingId).toBe("b-100");
    expect(offered.status).toBe("booked");
    expect(state.admittedKeys.size).toBe(1);
  });

  it("a failed confirm is repaired by the sweep, which never releases the booking", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [offered],
      failConfirmCount: 2,
    });

    // Both confirm attempts inside the accept fail: the booking stays
    // pending, but the accept still returns it — the waiter holds it.
    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(result.ok).toBe(true);
    expect(result.bookingId).toBe("b-100");
    const admitted = state.bookings.find((b) => b.id === "b-100");
    expect(admitted?.status).toBe("pending");
    expect(offered.status).toBe("booked");

    // Force the deadline past so the release step would take it if the
    // reconciliation had not run first.
    if (admitted) admitted.confirm_deadline = hoursAgo(1);
    const outcome = await runConfirmReleaseSweep(NOW, store);
    expect(outcome.acceptsRecovered).toBe(1);
    expect(outcome.released).toBe(0);
    expect(admitted?.status).toBe("confirmed");
  });

  it("an expired offer with an admitted booking replays on retry", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [offered],
      failEntryUpdateCount: 2,
    });

    // First accept admits the booking; both flip attempts fail.
    const first = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(first.ok).toBe(true);
    expect(first.bookingId).toBe("b-100");
    expect(offered.status).toBe("notified");

    // The offer then expires and the waiter retries: the expired branch
    // returns `unavailable` and re-queues the entry — but the booking
    // still exists, so the NEXT retry replays it via the idempotency key.
    offered.offer_expires_at = hoursAgo(0.5);
    const expired = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(expired).toEqual({ ok: false, unavailable: true });
    expect(offered.status).toBe("waiting");

    const retry = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(retry.ok).toBe(true);
    expect(retry.bookingId).toBe("b-100");
    expect(offered.status).toBe("booked");
    expect(state.admittedKeys.size).toBe(1);
    expect(state.bookings.filter((b) => b.id === "b-100")).toHaveLength(1);
  });

  it("a persistently failing confirm keeps the booking out of the release step", async () => {
    const { freed, offered } = liveOfferSeed();
    const { store, state } = makeFakeStore({
      bookings: [freed],
      entries: [offered],
      failConfirmCount: 99,
    });

    const result = await acceptWaitlistOffer("wl-e-1", store, NOW);
    expect(result.ok).toBe(true);
    const admitted = state.bookings.find((b) => b.id === "b-100");
    if (admitted) admitted.confirm_deadline = hoursAgo(1);

    const outcome = await runConfirmReleaseSweep(NOW, store);
    expect(outcome.acceptsRecovered).toBe(0);
    expect(outcome.released).toBe(0);
    expect(admitted?.status).toBe("pending");
    expect(outcome.errors.some((e) => e.includes("accept repair b-100"))).toBe(true);
  });
});

describe("F9 release-notice reconciliation (fake store)", () => {
  it("queues a notice for a release that never got one", async () => {
    const released = booking({
      id: "b-released",
      status: "cancelled",
      cancel_reason: RELEASE_CANCEL_REASON,
      updated_at: hoursAgo(2),
    });
    const slot = releasedSlot({
      booking_id: "b-released",
      released_at: hoursAgo(2),
      cancel_reason: RELEASE_CANCEL_REASON,
    });
    const { store, state } = makeFakeStore({
      bookings: [released],
      releasedSlots: [slot],
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.releaseNoticesRecovered).toBe(1);
    expect(state.reminders).toContainEqual(
      expect.objectContaining({ wave: "release_notice", bookingId: "b-released" }),
    );
  });

  it("retries a terminal-failed notice exactly once, and never again", async () => {
    const released = booking({
      id: "b-released",
      status: "cancelled",
      cancel_reason: RELEASE_CANCEL_REASON,
      updated_at: hoursAgo(2),
    });
    const slot = releasedSlot({
      booking_id: "b-released",
      released_at: hoursAgo(2),
      cancel_reason: RELEASE_CANCEL_REASON,
    });
    const { store, state } = makeFakeStore({
      bookings: [released],
      releasedSlots: [slot],
      reminders: [
        {
          wave: "release_notice",
          channel: "sms",
          bookingId: "b-released",
          payload: {},
          key: "b-released|customer|sms|release_notice",
          status: "failed",
          recipientPhone: "+12125550134",
          recipientEmail: "ria@example.com",
        },
      ],
    });

    const o1 = await runConfirmReleaseSweep(NOW, store);
    expect(o1.releaseNoticeRetries).toBe(1);
    const notices = state.reminders.filter((r) => r.wave === "release_notice");
    expect(notices).toHaveLength(2);
    expect(notices.some((r) => r.key.includes("|retry:1"))).toBe(true);

    const o2 = await runConfirmReleaseSweep(NOW, store);
    expect(o2.releaseNoticeRetries).toBe(0);
    expect(state.reminders.filter((r) => r.wave === "release_notice")).toHaveLength(2);
  });

  it("does not re-notify an operator cancellation", async () => {
    const cancelled = booking({
      id: "b-op",
      status: "cancelled",
      cancel_reason: "Customer asked to cancel",
      updated_at: hoursAgo(2),
    });
    const slot = releasedSlot({
      booking_id: "b-op",
      released_at: hoursAgo(2),
      cancel_reason: "Customer asked to cancel",
    });
    const { store, state } = makeFakeStore({
      bookings: [cancelled],
      releasedSlots: [slot],
    });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.releaseNoticesRecovered).toBe(0);
    expect(state.reminders.filter((r) => r.wave === "release_notice")).toHaveLength(0);
  });
});

describe("F10 truncation flag (fake store)", () => {
  it("flags truncation when the open-slot list hits its limit", async () => {
    const slots = Array.from({ length: 201 }, (_, i) =>
      releasedSlot({ booking_id: `b-slot-${i}`, released_at: hoursAgo(1) }),
    );
    const { store } = makeFakeStore({ releasedSlots: slots });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.truncated).toBe(true);
    expect(outcome.offersMade).toBe(0);
  });

  it("is false on an ordinary pass", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1" });
    const { store } = makeFakeStore({ bookings: [freed], entries: [waiter] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.truncated).toBe(false);
    expect(outcome.offersMade).toBe(1);
  });
});

describe("F11 stranded offers (fake store)", () => {
  it("returns a notified-without-offer entry to waiting", async () => {
    // The state the retired workflows-cron path used to write: notified,
    // no expiry, no offered booking — never expirable, never acceptable.
    const stranded = entry({
      id: "e-stranded",
      status: "notified",
      notified_at: hoursAgo(2),
      offer_expires_at: null,
      offered_booking_id: null,
    });
    const { store } = makeFakeStore({ entries: [stranded] });

    const outcome = await runConfirmReleaseSweep(NOW, store);

    expect(outcome.strandedRecovered).toBe(1);
    expect(stranded.status).toBe("waiting");
    expect(stranded.notified_at).toBe(hoursAgo(2)); // position kept
    // And the entry is offerable again on a later pass.
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const { store: store2, state: state2 } = makeFakeStore({
      bookings: [freed],
      entries: [stranded],
    });
    const o2 = await runConfirmReleaseSweep(NOW, store2);
    expect(o2.offersMade).toBe(1);
    expect(stranded.status).toBe("notified");
    expect(state2.reminders.some((r) => r.wave === "waitlist_offer")).toBe(true);
  });

  it("never writes the dead 'expired' status", () => {
    const sweep = read("src/lib/confirm-release.server.ts");
    expect(sweep).not.toContain('"expired"');
    expect(sweep).not.toContain("'expired'");
    expect(sweep).toContain("listStrandedOffers");
  });
});

describe("F12 joinWaitlist validation", () => {
  const input = {
    companyId: "co-1",
    serviceId: "svc-1",
    staffId: null as string | null,
    name: "Walt",
    email: "walt@example.com",
  };
  const target = {
    company: { id: "co-1", is_published: true, is_suspended: false },
    service: {
      id: "svc-1",
      company_id: "co-1",
      is_active: true,
      assignment_mode: "single",
      assigned_staff_ids: ["st-1"],
    },
    staff: null as { id: string; company_id: string } | null,
  };

  it("accepts a valid join (any staff, and an assigned staff member)", () => {
    expect(() => validateWaitlistJoinTarget(input, target)).not.toThrow();
    expect(() =>
      validateWaitlistJoinTarget(
        { ...input, staffId: "st-1" },
        { ...target, staff: { id: "st-1", company_id: "co-1" } },
      ),
    ).not.toThrow();
  });

  it("rejects an unpublished or suspended company, and a missing one", () => {
    expect(() =>
      validateWaitlistJoinTarget(input, {
        ...target,
        company: { id: "co-1", is_published: false, is_suspended: false },
      }),
    ).toThrow("Company not available for booking.");
    expect(() =>
      validateWaitlistJoinTarget(input, {
        ...target,
        company: { id: "co-1", is_published: true, is_suspended: true },
      }),
    ).toThrow("Company not available for booking.");
    expect(() => validateWaitlistJoinTarget(input, { ...target, company: null })).toThrow(
      "Company not available for booking.",
    );
  });

  it("rejects a service from another company, an inactive service, and a missing one", () => {
    expect(() =>
      validateWaitlistJoinTarget(input, {
        ...target,
        service: { ...target.service, company_id: "co-2" },
      }),
    ).toThrow("Service not available.");
    expect(() =>
      validateWaitlistJoinTarget(input, {
        ...target,
        service: { ...target.service, is_active: false },
      }),
    ).toThrow("Service not available.");
    expect(() => validateWaitlistJoinTarget(input, { ...target, service: null })).toThrow(
      "Service not available.",
    );
  });

  it("rejects staff from another company, a missing staff row, and a staff member outside the single-mode team", () => {
    expect(() =>
      validateWaitlistJoinTarget(
        { ...input, staffId: "st-9" },
        { ...target, staff: { id: "st-9", company_id: "co-2" } },
      ),
    ).toThrow("Staff member not available.");
    expect(() =>
      validateWaitlistJoinTarget({ ...input, staffId: "st-9" }, { ...target, staff: null }),
    ).toThrow("Staff member not available.");
    expect(() =>
      validateWaitlistJoinTarget(
        { ...input, staffId: "st-2" },
        { ...target, staff: { id: "st-2", company_id: "co-1" } },
      ),
    ).toThrow("This staff member is not assigned to the selected service.");
  });

  it("rejects a missing name/email and an inverted preferred window", () => {
    expect(() => validateWaitlistJoinTarget({ ...input, name: " " }, target)).toThrow(
      "Name and email are required.",
    );
    expect(() => validateWaitlistJoinTarget({ ...input, email: "" }, target)).toThrow(
      "Name and email are required.",
    );
    expect(() =>
      validateWaitlistJoinTarget(
        { ...input, preferredFrom: hoursAhead(72), preferredTo: hoursAhead(48) },
        target,
      ),
    ).toThrow("Preferred window is invalid.");
  });

  it("joinWaitlist loads the three rows and validates before inserting", () => {
    const fns = read("src/lib/workflows.functions.ts");
    expect(fns).toContain("validateWaitlistJoinTarget");
    expect(fns).toContain('from("companies")');
    expect(fns).toContain('from("services")');
    expect(fns).toContain('from("staff_members")');
    expect(fns).toContain("is_published");
    expect(fns).toContain("is_suspended");
    expect(fns).toContain("is_active");
  });
});

describe("F15 waitlist-offer staleness guard", () => {
  const row = { booking_id: "b-freed", payload: { waitlist_entry_id: "e-1" } };
  const live = {
    status: "notified",
    offer_expires_at: hoursAhead(0.2),
    offered_booking_id: "b-freed",
  };

  it("sends only while the entry still holds a live offer for this booking", () => {
    expect(isWaitlistOfferReminderStale(row, live, NOW)).toBe(false);
    expect(isWaitlistOfferReminderStale(row, null, NOW)).toBe(true);
    expect(isWaitlistOfferReminderStale(row, { ...live, status: "booked" }, NOW)).toBe(true);
    expect(isWaitlistOfferReminderStale(row, { ...live, status: "waiting" }, NOW)).toBe(true);
    expect(isWaitlistOfferReminderStale(row, { ...live, offered_booking_id: "b-other" }, NOW)).toBe(
      true,
    );
    expect(isWaitlistOfferReminderStale(row, { ...live, offered_booking_id: null }, NOW)).toBe(
      true,
    );
    expect(
      isWaitlistOfferReminderStale(row, { ...live, offer_expires_at: hoursAgo(0.5) }, NOW),
    ).toBe(true);
    expect(isWaitlistOfferReminderStale(row, { ...live, offer_expires_at: null }, NOW)).toBe(true);
  });

  it("dispatch applies the guard to waitlist_offer rows", () => {
    const orchestrator = read("src/lib/reminder-orchestration.ts");
    expect(orchestrator).toContain('row.wave_key === "waitlist_offer"');
    expect(orchestrator).toContain("isWaitlistOfferReminderStale");
    expect(orchestrator).toContain("waitlist offer no longer live");
    expect(orchestrator).toContain("waitlist_entry_id");
    // The guard is scoped to waitlist offers: confirm waves keep theirs.
    expect(orchestrator).toContain('row.wave_key === "confirm_request"');
    // The stale "every minute" comment is fixed: dispatch runs on the
    // 5-minute confirm-release timer.
    expect(orchestrator).toContain("every 5 minutes on staging");
    expect(orchestrator).not.toContain("Called by the cron route every minute");
  });

  it("the offer payload carries the entry id the guard needs", async () => {
    const freed = booking({
      id: "b-freed",
      status: "cancelled",
      updated_at: iso(NOW.getTime() - 5 * 60_000),
    });
    const waiter = entry({ id: "e-1" });
    const { store, state } = makeFakeStore({ bookings: [freed], entries: [waiter] });

    await runConfirmReleaseSweep(NOW, store);

    const offer = state.reminders.find((r) => r.wave === "waitlist_offer");
    expect(offer?.payload.waitlist_entry_id).toBe("e-1");
  });
});

describe("recovery-round helpers", () => {
  it("detects a missing relation (pre-migration) versus a transient error", () => {
    expect(isMissingRelationError({ code: "PGRST205", message: "x" })).toBe(true);
    expect(isMissingRelationError({ code: "PGRST202", message: "x" })).toBe(true);
    expect(
      isMissingRelationError(
        new Error("Could not find the table 'public.released_slots' in the schema cache"),
      ),
    ).toBe(true);
    expect(
      isMissingRelationError(
        new Error("Could not find the function public.offer_waitlist_slot in the schema cache"),
      ),
    ).toBe(true);
    expect(isMissingRelationError(new Error("connection refused"))).toBe(false);
    expect(isMissingRelationError(new Error("JWT expired"))).toBe(false);
  });

  it("picks the sms provider label from the gateway and smtp for email (Resend removed)", () => {
    expect(
      reminderProviderForChannel("sms", {
        twilio_account_sid: "ACtest",
        ultramsg_instance_id: null,
        resend_api_key: null,
      }),
    ).toBe("twilio");
    expect(
      reminderProviderForChannel("email", {
        twilio_account_sid: null,
        ultramsg_instance_id: null,
        resend_api_key: "re_123",
      }),
    ).toBe("smtp"); // a stored Resend key sends nothing; SMTP is the only transport
    expect(
      reminderProviderForChannel("email", {
        twilio_account_sid: null,
        ultramsg_instance_id: null,
        resend_api_key: null,
      }),
    ).toBe("smtp");
    expect(
      reminderProviderForChannel("in_app", {
        twilio_account_sid: null,
        ultramsg_instance_id: null,
        resend_api_key: null,
      }),
    ).toBe("que");
  });

  it("the reconciliation window is a day", () => {
    expect(RELEASE_NOTICE_RECONCILE_HOURS).toBe(24);
  });
});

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
  matchesWaiter,
  pickChannel,
  runConfirmReleaseSweep,
  type ConfirmReleaseStore,
  type SweepBookingRow,
  type SweepCompanyRow,
  type WaitlistEntryRow,
} from "../../src/lib/confirm-release.server";
import {
  PLANNED_WAVES,
  REMINDER_ORCHESTRATION_CONTRACT_VERSION,
  REMINDER_WAVES,
} from "../../src/lib/reminder-orchestration";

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
    expect(orchestrator).toContain(
      'p.role === "employee" && !p.recipientId.startsWith("owner:")',
    );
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
    // The worker-mailer import in notifications.server MUST stay
    // bundler-ignored: it is a Cloudflare-Workers-only SMTP client and
    // the nitro (Node) build cannot resolve cloudflare:sockets.
    const notifications = read("src/lib/notifications.server.ts");
    expect(notifications).toContain('import(/* @vite-ignore */ "worker-mailer")');
    // The live workflows cron had the identical broken import.
    const workflows = read("src/routes/api/public/cron.workflows.ts");
    expect(workflows).toContain('await import("@/lib/notifications.server")');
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

  it("D5 export is gated on company access and states the no-versioning limitation", () => {
    expect(dispute).toContain("exportDisputeEvidence");
    expect(dispute).toContain("requireCompanyAccess");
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
/* ------------------------------------------------------------------ */

type FakeBooking = SweepBookingRow & {
  updated_at: string;
  service_duration_minutes: number | null;
};

interface FakeState {
  bookings: FakeBooking[];
  entries: WaitlistEntryRow[];
  companies: SweepCompanyRow[];
  reminders: Array<{
    wave: string;
    channel: string;
    bookingId: string;
    payload: Record<string, unknown>;
  }>;
  planned: string[];
  confirmed: string[];
  admittedKeys: Map<string, { id: string; scheduled_at: string }>;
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

function booking(
  overrides: Partial<FakeBooking> & { id: string },
): FakeBooking {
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
    status: "waiting",
    notified_at: null,
    notify_token: `wl-${overrides.id}`,
    offer_expires_at: null,
    offered_booking_id: null,
    created_at: hoursAgo(2),
    ...overrides,
  };
}

function makeFakeStore(seed: Partial<FakeState> = {}): { store: ConfirmReleaseStore; state: FakeState } {
  const state: FakeState = {
    bookings: seed.bookings ?? [],
    entries: seed.entries ?? [],
    companies: seed.companies ?? [COMPANY],
    reminders: [],
    planned: [],
    confirmed: [],
    admittedKeys: new Map(),
  };
  let nextBooking = 100;
  const store: ConfirmReleaseStore = {
    async listOverdueBookings(nowIso) {
      return state.bookings.filter(
        (b) => b.status === "pending" && b.confirm_deadline !== null && b.confirm_deadline <= nowIso,
      );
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
      b.updated_at = NOW.toISOString();
      return { released: true };
    },
    async listNoShowCandidates(nowIso) {
      const nowMs = new Date(nowIso).getTime();
      return state.bookings
        .filter((b) => {
          if (b.status !== "confirmed") return false;
          const endMs =
            new Date(b.scheduled_at).getTime() +
            (b.service_duration_minutes ?? 30) * 60_000;
          return nowMs >= endMs + NO_SHOW_GRACE_MINUTES * 60_000;
        })
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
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
    async listStaleOffers(nowIso) {
      return state.entries.filter(
        (e) =>
          e.status === "notified" &&
          e.offer_expires_at !== null &&
          e.offer_expires_at <= nowIso,
      );
    },
    async updateWaitlistEntry(id, patch) {
      const e = state.entries.find((x) => x.id === id);
      if (!e) throw new Error("Waitlist entry not found.");
      Object.assign(e, patch);
    },
    async listRecentCancellations(sinceIso) {
      return state.bookings
        .filter((b) => b.status === "cancelled" && b.updated_at >= sinceIso)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    },
    async listLiveOffersForBooking(bookingId, nowIso) {
      return state.entries.filter(
        (e) =>
          e.offered_booking_id === bookingId &&
          e.status === "notified" &&
          e.offer_expires_at !== null &&
          e.offer_expires_at > nowIso,
      );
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
      return { twilio_account_sid: "ACtest", ultramsg_instance_id: null };
    },
    async loadBooking(bookingId) {
      return state.bookings.find((b) => b.id === bookingId) ?? null;
    },
    async loadWaitlistEntryByToken(token) {
      return state.entries.find((e) => e.notify_token === token) ?? null;
    },
    async admitBooking(args) {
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
        updated_at: NOW.toISOString(),
        service_duration_minutes: 30,
      });
      return created;
    },
    async confirmBooking(token) {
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
      state.reminders.push({
        wave: opts.wave,
        channel: opts.channel,
        bookingId: opts.bookingId,
        payload: opts.payload ?? {},
      });
      return true;
    },
    async dispatchDue() {
      return { dispatched: state.reminders.length, failed: 0 };
    },
    async slotIsFree(args) {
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
    expect(pickChannel({ ...company, notify_sms_enabled: false }, secrets, "+12125550134", "a@example.com")).toBe("email");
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

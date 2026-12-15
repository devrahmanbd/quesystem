import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { attachOptionalSupabaseContext } from "@/lib/optional-auth-middleware";
import { rateLimit, trustedClientIp } from "@/lib/rate-limit.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";
import { CompanyLocalDateSchema } from "./availability-contract";
import { queryAuthoritativeSlots } from "./availability-authority.server";
import { bookingPrecheckWindows } from "./booking-precheck-windows";
import { missingRequiredQuestionLabels } from "./booking-questions";
import {
  computeConfirmDeadline,
  getConfirmReleaseConfig,
  IDEMPOTENCY_KEY_TTL_HOURS,
} from "./confirm-release-config";
import { resolveVerifiedEmail } from "./verified-email";
import { readAdmittedBookingState } from "./booking-readback.server";
import { readBookingQuestions } from "./booking-questions";
import type { Json } from "@/integrations/supabase/types";

/** Public booking config: services + staff + availability for a slug. */
export const getBookingConfig = createServerFn({ method: "GET" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) => z.object({ slug: z.string().min(1) }).parse(data))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: company } = await sb
      .from("companies")
      .select("id, slug, name, accent_color, is_published, timezone")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (!company) return null;

    const [{ data: services }, { data: staff }, { data: locations }] = await Promise.all([
      sb
        .from("services")
        .select(
          "id, name, description, duration_minutes, price_cents, buffer_before_min, buffer_after_min, capacity, is_recurring, recurrence_rule, cancellation_window_hours, is_event, event_start_at, event_end_at, allow_group, max_party_size, booking_questions, location_id",
        )
        .eq("company_id", company.id)
        .eq("is_active", true)
        .order("sort_order"),
      sb
        .from("staff_members")
        .select("id, display_name, title, location_id")
        .eq("company_id", company.id)
        .order("sort_order"),
      // Location scope (20261215120000): active locations the public
      // flow may offer as a choice. The booking page does not render
      // a picker yet (Codex UI lane); the API below already carries
      // locationId through slots + admission.
      sb
        .from("locations")
        .select("id, name, address")
        .eq("company_id", company.id)
        .eq("is_active", true)
        .order("sort_order"),
    ]);

    const staffIds = (staff ?? []).map((s) => s.id);
    // Tenant-scoped in the query (TODO 0.8): staff_availability has no
    // company_id, and RLS permits reads for every published tenant, so the
    // staff list for this company is the tenant boundary. Never fetch
    // availability unfiltered and filter in memory.
    const { data: availability } =
      staffIds.length > 0
        ? await sb
            .from("staff_availability")
            .select("staff_id, weekday, start_time, end_time")
            .in("staff_id", staffIds)
        : { data: [] };
    return {
      company,
      services: (services ?? []).map((service) => ({
        ...service,
        booking_questions: readBookingQuestions(service.booking_questions),
      })),
      staff: staff ?? [],
      locations: locations ?? [],
      availability: availability ?? [],
    };
  });

/**
 * P3 schedule authority: only the database evaluator composes hours, overrides,
 * buffers, capacity, time off, calendar busy blocks, and booking limits. This
 * server function intentionally returns its bounded safe slot timestamps only.
 */
export const getAvailableSlots = createServerFn({ method: "GET" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        staffId: z.string().uuid(),
        serviceId: z.string().uuid(),
        date: CompanyLocalDateSchema, // YYYY-MM-DD (company-local day)
        partySize: z.number().int().min(1).max(50).optional(),
        locationId: z.string().uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // Single evaluator: the shared authority module owns the RPC call, so
    // the booking page and the agent tool can never drift apart (TODO 8.1).
    return queryAuthoritativeSlots(context.supabase, {
      companyId: data.companyId,
      serviceId: data.serviceId,
      staffId: data.staffId,
      date: data.date,
      partySize: data.partySize ?? 1,
      locationId: data.locationId ?? null,
    });
  });

/**
 * Normalize a phone for the idempotency fingerprint. The DB stores the
 * phone via NULLIF(_customer_phone, ''), so an empty phone becomes NULL
 * on write; the replay comparison must treat "" and NULL as the same
 * value, or a retry sending customerPhone: "" fails the fingerprint
 * even though it is the same booking.
 */
export function normalizeFingerprintPhone(phone: string | null | undefined): string | null {
  return phone && phone.length > 0 ? phone : null;
}

/** Row returned by find_booking_by_idempotency_key (fingerprint fields). */
export type IdempotencyReplayRow = {
  service_id: string;
  scheduled_at: string;
  party_size?: number | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  location_id?: string | null;
};

/** find_booking_by_idempotency_key result: fingerprint fields + identity. */
export type IdempotencyReplayResult = IdempotencyReplayRow & {
  id: string;
  created_at: string;
};

/** Public-booking admission RPC result (RETURNS jsonb). */
export type AdmittedBookingResult = {
  id: string;
  scheduled_at: string;
  [key: string]: Json;
};

/** booking_by_management_token result (RETURNS jsonb; see 20261120010000). */
export interface BookingByTokenResult {
  id: string;
  scheduled_at: string;
  status: string;
  customer_name: string | null;
  customer_email: string | null;
  party_size: number;
  notes: string | null;
  company_id: string;
  service_id: string | null;
  staff_id: string | null;
  confirm_deadline: string | null;
  service: {
    name: string | null;
    duration_minutes: number | null;
    cancellation_window_hours: number | null;
    min_notice_minutes: number | null;
    booking_window_days: number | null;
    is_event: boolean | null;
  } | null;
  staff: { display_name: string | null } | null;
  company: { name: string; slug: string; timezone: string | null };
}

/** The request identity a replay is compared against (A10 fingerprint). */
export type IdempotencyRequestIdentity = {
  serviceId: string;
  scheduledAt: string;
  partySize?: number | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  locationId?: string | null;
};

/**
 * The replay fingerprint is the full request identity (service + time +
 * party size + customer). Pure, so the ""-vs-NULL phone edge and the
 * comparison are unit-testable without the request context.
 */
export function isSameBookingFingerprint(
  replay: IdempotencyReplayRow,
  request: IdempotencyRequestIdentity,
): boolean {
  if (replay.service_id !== request.serviceId) return false;
  if (new Date(replay.scheduled_at).getTime() !== new Date(request.scheduledAt).getTime())
    return false;
  if ((replay.party_size ?? 1) !== (request.partySize ?? 1)) return false;
  if ((replay.customer_name ?? null) !== (request.customerName ?? null)) return false;
  if ((replay.customer_email ?? "").toLowerCase() !== (request.customerEmail ?? "").toLowerCase())
    return false;
  if (
    normalizeFingerprintPhone(replay.customer_phone) !==
    normalizeFingerprintPhone(request.customerPhone)
  )
    return false;
  // Location is part of the request identity when the caller chose
  // one (20261215120000); an unscoped retry still replays a booking
  // whose location was derived server-side.
  if (request.locationId && (replay.location_id ?? null) !== request.locationId) return false;
  return true;
}

export const createPublicBooking = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        // A15: the slug of the booking page the customer came through.
        // When supplied, the company must resolve from it — a mismatched
        // companyId is rejected. (The book page must start sending the
        // slug; until then the RPC's server-side re-validation is the
        // boundary and an absent slug keeps the old behaviour.)
        slug: z.string().min(1).optional(),
        serviceId: z.string().uuid(),
        staffId: z.string().uuid(),
        scheduledAt: z.string().min(10),
        customerName: z.string().min(1).max(120),
        customerEmail: z
          .string()
          .email()
          .optional()
          .or(z.literal("").transform(() => undefined)),
        customerPhone: z.string().max(40).optional(),
        notes: z.string().max(1000).optional(),
        partySize: z.number().int().min(1).max(500).optional(),
        questionAnswers: z.record(z.string(), z.any()).optional(),
        // Recurring: book this same slot N more times, every `repeatIntervalDays` days.
        repeatCount: z.number().int().min(0).max(52).optional(),
        repeatIntervalDays: z.number().int().min(1).max(180).optional(),
        // Phase 2.2: client-generated idempotency key (uuid). The same key
        // twice replays the original booking instead of erroring; a key
        // reused for a different service/time is a client error.
        idempotencyKey: z.string().uuid().optional(),
        // Location scope (20261215120000): optional explicit location
        // choice. Absent = derive from staff/service/sole location in
        // the admission core, exactly as the stamp trigger did.
        locationId: z.string().uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;

    // Phase 14 + hardening round (2026-11-27): layered rate limits for
    // booking creation. The client IP comes from trusted-proxy
    // resolution — the previous code keyed on the raw X-Forwarded-For
    // header, so a caller could reset its identity at will by changing
    // a spoofable header.
    //   1. per IP:      10 / hour (the original Phase 14 layer);
    //   2. per tenant:  300 / hour across all IPs, so distributed spam
    //      against one company's calendar stays bounded;
    //   3. per email+tenant: 10 / hour, mirroring the admission RPC's
    //      own per-email-per-company cap (20261125050000).
    const ip = await trustedClientIp();
    const rl = await rateLimit({
      bucket: "booking.create",
      key: ip,
      limit: 10,
      windowSec: 3600,
      tier: "ANONYMOUS",
      tenantId: data.companyId,
    });
    if (!rl.ok) throw new Error("Too many booking attempts. Please try again later.");
    const tenantRl = await rateLimit({
      bucket: "booking.create.tenant",
      key: data.companyId,
      limit: 300,
      windowSec: 3600,
      tier: "ANONYMOUS",
      tenantId: data.companyId,
      failureMode: "closed",
    });
    if (!tenantRl.ok) throw new Error("Too many booking attempts. Please try again later.");
    if (data.customerEmail) {
      const emailRl = await rateLimit({
        bucket: "booking.create.email",
        key: `${data.companyId}|${data.customerEmail.toLowerCase()}`,
        limit: 10,
        windowSec: 3600,
        tier: "ANONYMOUS",
        tenantId: data.companyId,
        failureMode: "closed",
      });
      if (!emailRl.ok) throw new Error("Too many booking attempts. Please try again later.");
    }

    // A5: there is no TS monthly quota check any more. The old
    // checkBookingQuota always returned true (hardcoded zeros) and
    // enforceQuota(..., "bookings_per_month") was never called. The
    // single monthly enforcement is the plan check inside the admission
    // RPC (under the quota lock); a company with no subscription row —
    // or a plan with no limit — is unlimited by decision.

    // Phase 15: Blocklist check — silent rejection (cal.com pattern)
    // A blocklist hit throws a generic error so the booking is not created,
    // no notification is sent, and the host calendar is unaffected.
    if (data.customerEmail) {
      const { checkBlocklist } = await import("@/lib/blocklist.server");
      const ua = getRequestHeader("user-agent");
      const blocklistHit = await checkBlocklist(sb, data.companyId, data.customerEmail, {
        ip,
        userAgent: ua,
      });
      if (blocklistHit.hit) {
        throw new Error("Booking could not be completed. Please try again later.");
      }
    }

    const { data: company } = await sb
      .from("companies")
      .select("id, slug, is_published, confirm_deadline_hours, timezone")
      .eq("id", data.companyId)
      .maybeSingle();
    if (!company || !company.is_published) throw new Error("Company not available for booking.");

    // A15: bind the client-supplied companyId to the booking-page slug
    // when the caller supplies one. The RPC re-validates the company
    // server-side regardless; this is defence in depth against a
    // companyId swapped under a page the customer came through.
    if (data.slug !== undefined && company.slug !== data.slug) {
      throw new Error("Company not available for booking.");
    }

    const { data: svc } = await sb
      .from("services")
      .select(
        "id, duration_minutes, buffer_before_min, buffer_after_min, capacity, is_event, event_start_at, event_end_at, allow_group, max_party_size, min_notice_minutes, booking_window_days, assignment_mode, assigned_staff_ids, daily_booking_cap, weekly_booking_cap, booking_questions",
      )
      .eq("id", data.serviceId)
      .eq("company_id", data.companyId)
      .maybeSingle();
    if (!svc) throw new Error("Service not available.");
    const { data: st } = await sb
      .from("staff_members")
      .select("id")
      .eq("id", data.staffId)
      .eq("company_id", data.companyId)
      .maybeSingle();
    if (!st) throw new Error("Staff member not available.");

    // Audit F8: in `single` mode the assigned-staff list means "only
    // these staff". When the service names staff, any other staff member
    // of the company cannot be booked for it. An empty list means "any
    // staff of the company". Round-robin / collective handle the team
    // list further below; the evaluator enforces the same rule in
    // 20261125040000 so slot discovery and admission cannot drift.
    const assignedTeam: string[] = Array.isArray(svc.assigned_staff_ids)
      ? svc.assigned_staff_ids
      : [];
    if (
      svc.assignment_mode === "single" &&
      assignedTeam.length > 0 &&
      !assignedTeam.includes(data.staffId)
    ) {
      throw new Error("This staff member is not assigned to the selected service.");
    }

    // Phase 2.2 idempotency: a retry carrying the same key replays the
    // original booking instead of erroring on overlap with itself (the
    // overlap pre-check below is what made retries fail — 1.2 proved it).
    // The lookup RPC is keyed by (company, key) and returns only the
    // booking's id, time, and service; possession of the key authorizes
    // it, as with a management token. A key reused for a different
    // service or time is a client error. The admission RPC re-checks
    // under its advisory lock, so a race between this lookup and
    // admission still admits exactly one booking.
    const requestedAt = svc.is_event && svc.event_start_at ? svc.event_start_at : data.scheduledAt;
    // A10: the replay fingerprint is the full request identity (service
    // + time + party size + customer), and a key older than
    // IDEMPOTENCY_KEY_TTL_HOURS no longer replays — the admission RPC
    // enforces the same rules under its lock; this lookup only lets a
    // retry skip the overlap pre-check below. An expired key falls
    // through to the RPC, which raises 'Idempotency key expired.'
    if (data.idempotencyKey) {
      const { data: replayRaw } = await sb.rpc("find_booking_by_idempotency_key", {
        _company_id: data.companyId,
        _idempotency_key: data.idempotencyKey,
      });
      // find_booking_by_idempotency_key RETURNS jsonb; the row carries
      // the fingerprint fields plus id/created_at (see IdempotencyReplayResult).
      const replay = replayRaw as unknown as IdempotencyReplayResult | null;
      if (replay?.id) {
        const createdAt = new Date(replay.created_at).getTime();
        const isExpired =
          Number.isFinite(createdAt) &&
          Date.now() - createdAt > IDEMPOTENCY_KEY_TTL_HOURS * 3_600_000;
        if (!isExpired) {
          if (
            !isSameBookingFingerprint(replay, {
              serviceId: data.serviceId,
              scheduledAt: requestedAt,
              partySize: data.partySize,
              customerName: data.customerName,
              customerEmail: data.customerEmail,
              customerPhone: data.customerPhone,
              locationId: data.locationId ?? null,
            })
          ) {
            throw new Error("This idempotency key was already used for a different booking.");
          }
          const replayState = await readAdmittedBookingState(replay.id);
          return {
            id: replay.id,
            scheduled_at: replay.scheduled_at,
            status: replayState?.status,
            confirm_deadline: replayState?.confirm_deadline ?? null,
          };
        }
      }
    }

    const partySize = data.partySize ?? 1;
    const capacity = Math.max(1, svc.capacity ?? 1);
    const maxParty = svc.allow_group ? Math.max(1, svc.max_party_size ?? 1) : 1;
    if (partySize > maxParty) throw new Error(`Party size exceeds maximum (${maxParty}).`);
    if (partySize > capacity) throw new Error(`Party size exceeds capacity (${capacity}).`);

    // Validate required booking questions. Stored questions use `key`
    // (see booking-questions.ts); the helper normalizes the legacy `id`
    // shape so rows written either way keep working.
    const answers = data.questionAnswers ?? {};
    const missingQuestions = missingRequiredQuestionLabels(svc.booking_questions, answers);
    if (missingQuestions.length > 0) {
      throw new Error(`Please answer: ${missingQuestions[0]}`);
    }

    // Events: lock the scheduled time to the event's fixed start; ignore client clock.
    const scheduledAt = svc.is_event && svc.event_start_at ? svc.event_start_at : data.scheduledAt;
    const slotStart = new Date(scheduledAt).getTime();
    if (Number.isNaN(slotStart)) throw new Error("Invalid scheduled time.");
    if (slotStart < Date.now()) throw new Error("Cannot book in the past.");
    if (!svc.is_event) {
      const minNoticeMs = (svc.min_notice_minutes ?? 0) * 60_000;
      const windowMs = (svc.booking_window_days ?? 60) * 86_400_000;
      if (slotStart < Date.now() + minNoticeMs) {
        throw new Error(
          `Bookings require at least ${Math.ceil(minNoticeMs / 60_000)} minutes notice.`,
        );
      }
      if (slotStart > Date.now() + windowMs) {
        throw new Error(
          `Bookings can only be made up to ${svc.booking_window_days} days in advance.`,
        );
      }
    }
    const duration =
      svc.is_event && svc.event_end_at
        ? Math.max(5, Math.round((new Date(svc.event_end_at).getTime() - slotStart) / 60_000))
        : svc.duration_minutes;
    const slotEnd = slotStart + duration * 60_000;

    // Pre-check windows in the COMPANY timezone (G7/G9): the holiday date,
    // the daily-cap day, and the weekly-cap week are the evaluator's
    // company-local date and Monday week — never UTC. The time-off check
    // uses the buffered (occupied) window, exactly as the evaluator does.
    // These checks only give a specific message; admission re-decides.
    const precheck = bookingPrecheckWindows(
      company?.timezone ?? "UTC",
      slotStart,
      duration,
      svc.buffer_before_min ?? 0,
      svc.buffer_after_min ?? 0,
    );

    // A12: team assignment runs BEFORE the overlap pre-check. The old
    // order checked overlap against the requested staff and only then
    // picked the round-robin member, so a round-robin booking was
    // rejected as "slot already full" when the requested member was busy
    // even though a teammate was free (the RPC would have admitted it).
    // The holiday / time-off / overlap pre-checks below use the resolved
    // primary staff member; the RPC re-decides everything.
    const newStart = Date.parse(precheck.bufferedStartIso);
    const newEnd = Date.parse(precheck.bufferedEndIso);
    let assignedStaffIds: string[] = [data.staffId];
    let primaryStaffId = data.staffId;
    const team: string[] = Array.isArray(svc.assigned_staff_ids) ? svc.assigned_staff_ids : [];
    if (svc.assignment_mode === "round_robin" && team.length > 0) {
      const { data: rrStaffId } = await sb.rpc("booking_round_robin_staff", {
        _company_id: data.companyId,
        _team: team,
      });
      primaryStaffId = rrStaffId ?? data.staffId;
      assignedStaffIds = [primaryStaffId];
    } else if (svc.assignment_mode === "collective" && team.length > 0) {
      const { data: hasClash } = await sb.rpc("booking_team_has_clash", {
        _company_id: data.companyId,
        _team: team,
        _slot_start: new Date(newStart).toISOString(),
        _slot_end: new Date(newEnd).toISOString(),
        // SQL takes `_exclude_booking_id uuid DEFAULT NULL`; the
        // generated Args wrongly require a string.
        _exclude_booking_id: null,
      } as never);
      if (hasClash) {
        throw new Error("One or more team members are not available at that time.");
      }
      assignedStaffIds = team;
      primaryStaffId = team[0];
    }

    // Holiday + time-off checks only apply to non-event services (events are fixed).
    if (!svc.is_event) {
      const { data: hol } = await sb
        .from("company_holidays")
        .select("id")
        .eq("company_id", data.companyId)
        .eq("holiday_date", precheck.localDate)
        .maybeSingle();
      if (hol) throw new Error("That date is closed.");
      const { data: off } = await sb
        .from("staff_time_off")
        .select("id")
        .eq("staff_id", primaryStaffId)
        .lt("starts_at", precheck.bufferedEndIso)
        .gt("ends_at", precheck.bufferedStartIso)
        .maybeSingle();
      if (off) throw new Error("Staff unavailable at that time.");
    }

    // Capacity overlap on the same staff / event. Uses an RLS-safe RPC that
    // returns only aggregate party size, never another tenant/customer row.
    const { data: overlapPartyRaw, error: overlapErr } = await sb.rpc("booking_overlap_party", {
      _company_id: data.companyId,
      _service_id: data.serviceId,
      _staff_id: primaryStaffId,
      _slot_start: new Date(slotStart).toISOString(),
      _slot_end: new Date(slotEnd).toISOString(),
      _buffer_before_minutes: svc.buffer_before_min ?? 0,
      _buffer_after_minutes: svc.buffer_after_min ?? 0,
      _is_event: Boolean(svc.is_event),
      // SQL takes `_exclude_booking_id uuid DEFAULT NULL`; the
      // generated Args wrongly require a string.
      _exclude_booking_id: null,
    } as never);
    if (overlapErr) throw overlapErr;
    const overlapParty = Number(overlapPartyRaw ?? 0);
    if (overlapParty + partySize > capacity) {
      throw new Error(svc.is_event ? "This event is sold out." : "That slot is already full.");
    }

    // Daily / weekly caps per service, counted on the company-local day and
    // Monday week (the evaluator's windows — see bookingPrecheckWindows).
    if (svc.daily_booking_cap || svc.weekly_booking_cap) {
      if (svc.daily_booking_cap) {
        const { data: cnt } = await sb.rpc("count_service_bookings", {
          _service_id: data.serviceId,
          _from: precheck.dayFromIso,
          _to: precheck.dayToIso,
        });
        if ((cnt ?? 0) >= svc.daily_booking_cap)
          throw new Error("Daily booking limit reached for this service.");
      }
      if (svc.weekly_booking_cap) {
        const { data: cnt } = await sb.rpc("count_service_bookings", {
          _service_id: data.serviceId,
          _from: precheck.weekFromIso,
          _to: precheck.weekToIso,
        });
        if ((cnt ?? 0) >= svc.weekly_booking_cap)
          throw new Error("Weekly booking limit reached for this service.");
      }
    }

    let customerAccountId: string | null = null;
    if (context.userId && data.customerEmail) {
      try {
        // G3: mint/link ONLY on a verified email — the same guard the
        // bind backfill uses (customer.functions.ts). Verification is
        // resolved from the user record (resolveVerifiedEmail): the
        // GoTrue JWT never carries a verified-email claim, so reading
        // it from the claims was always false and auto-link never
        // fired. An unverified email must never claim someone else's
        // booking history.
        const { email: userEmail, emailVerified } = await resolveVerifiedEmail(
          sb,
          (context.claims as { email?: string } | null)?.email,
        );
        if (
          userEmail &&
          emailVerified &&
          userEmail.toLowerCase() === data.customerEmail.toLowerCase()
        ) {
          // Refuse to mint a customer row if user is owner/staff of this tenant.
          const [{ data: mem }, { data: own }] = await Promise.all([
            sb
              .from("company_members")
              .select("user_id")
              .eq("company_id", data.companyId)
              .eq("user_id", context.userId)
              .maybeSingle(),
            sb
              .from("companies")
              .select("id")
              .eq("id", data.companyId)
              .eq("owner_id", context.userId)
              .maybeSingle(),
          ]);
          if (!mem && !own) {
            const { data: acct } = await sb
              .from("customer_accounts")
              .upsert(
                { user_id: context.userId, company_id: data.companyId, email: data.customerEmail },
                { onConflict: "user_id,company_id" },
              )
              .select("id")
              .single();
            customerAccountId = acct?.id ?? null;
          }
        }
      } catch {
        /* non-fatal: booking continues as guest */
      }
    }

    // The database function is the authoritative admission boundary. It holds
    // transaction-scoped advisory locks, re-checks quota/availability/capacity,
    // and inserts the booking in the same transaction.
    // Phase 2.2: the confirm deadline travels with the booking. Default
    // 24h before the appointment (per-company override), never sooner
    // than now + 60m grace for bookings made inside the window.
    const confirmConfig = getConfirmReleaseConfig(company);
    const confirmDeadline = computeConfirmDeadline(scheduledAt, confirmConfig.confirmDeadlineHours);
    // A9: a series is admitted by ONE RPC (create_public_booking_series),
    // which admits the parent + siblings sequentially in one transaction,
    // links each sibling to the parent at insert, and returns a
    // per-sibling outcome — no more parallel best-effort siblings with
    // silent partial failure and a separate linkage UPDATE. A rejected
    // sibling is reported in created.recurrence.siblings; the parent is
    // returned regardless. Events never repeat.
    const repeatCount = !svc.is_event ? Math.min(52, Math.max(0, data.repeatCount ?? 0)) : 0;
    const repeatInterval = Math.min(180, Math.max(1, data.repeatIntervalDays ?? 7));
    const admissionArgs = {
      _company_id: data.companyId,
      _service_id: data.serviceId,
      _staff_id: primaryStaffId,
      _assigned_staff_ids: assignedStaffIds,
      _scheduled_at: scheduledAt,
      _customer_name: data.customerName,
      _customer_email: data.customerEmail ?? null,
      _customer_phone: data.customerPhone ?? null,
      _notes: data.notes ?? null,
      _party_size: partySize,
      _question_answers: answers,
      _customer_account_id: customerAccountId,
      _idempotency_key: data.idempotencyKey ?? null,
      _confirm_deadline: confirmDeadline.toISOString(),
      _location_id: data.locationId ?? null,
    };
    // create_public_booking_serialized / _series are absent from the
    // generated Functions union (stale generated types); both RETURN
    // jsonb (see 20260825190000_p3_authoritative_availability.sql).
    const { data: createdRaw, error: admissionError } = await sb.rpc(
      (repeatCount > 0
        ? "create_public_booking_series"
        : "create_public_booking_serialized") as never,
      (repeatCount > 0
        ? {
            ...admissionArgs,
            _repeat_count: repeatCount,
            _repeat_interval_days: repeatInterval,
          }
        : admissionArgs) as never,
    );
    const created = createdRaw as unknown as AdmittedBookingResult | null;
    if (admissionError) throw admissionError;
    if (!created?.id) throw new Error("Booking admission did not return a booking id.");

    // Phase 7: the booking transaction emits a durable, redacted
    // `delivery_disabled` intent through the database trigger.
    // Phase 2.2: this boundary now also plans the reminder waves
    // (including the confirm request + nudge) for the admitted booking.
    // Planning is best-effort and non-fatal — it never fails a booking
    // that was already admitted, and the rows are idempotent, so a later
    // pass can re-plan. It still performs no provider dispatch, calendar
    // write-back, webhook fan-out, or background scheduling.
    try {
      const { planReminderWaves } = await import("@/lib/reminder-orchestration");
      await planReminderWaves(created.id);
    } catch (e) {
      console.error("[2.2] planReminderWaves failed for booking", created.id, e);
    }
    const admittedState = await readAdmittedBookingState(created.id);
    return {
      ...created,
      status: admittedState?.status ?? "pending",
      confirm_deadline: admittedState?.confirm_deadline ?? confirmDeadline.toISOString(),
    };
  });

/** Customer-initiated cancellation. Enforces the service's cancellation window. */
export const cancelPublicBooking = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        customerEmail: z.string().email(),
        reason: z.string().max(500).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: result, error } = await sb.rpc("cancel_booking_by_customer", {
      _booking_id: data.bookingId,
      _customer_email: data.customerEmail,
      // SQL takes `_reason text DEFAULT NULL` (20261125052000); the
      // generated Args wrongly require a string.
      _reason: data.reason ?? null,
    } as never);
    if (error) {
      // Phase 13: audit cross-tenant probing or email-mismatch attempts.
      // We don't have companyId here yet (the RPC failed), so we log what we have.
      const isMismatch = error.message?.includes("Email does not match");
      void logSecurityEvent(sb, {
        tenantId: "00000000-0000-0000-0000-000000000000", // system-level audit
        event: isMismatch
          ? SECURITY_EVENTS.BOOKING_EMAIL_MISMATCH
          : SECURITY_EVENTS.BOOKING_FOREIGN_UUID,
        severity: SECURITY_SEVERITY.WARNING,
        payload: { bookingId: data.bookingId, error: error.message },
      });
      throw error;
    }
    return { ok: true };
  });

/** Look up a booking by its private management token (no email required). */
export const getBookingByToken = createServerFn({ method: "GET" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) => z.object({ token: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: b, error } = await sb.rpc("booking_by_management_token", {
      _token: data.token,
    });
    if (error) {
      void logSecurityEvent(sb, {
        tenantId: "00000000-0000-0000-0000-000000000000",
        event: SECURITY_EVENTS.BOOKING_FOREIGN_UUID,
        severity: SECURITY_SEVERITY.INFO,
        payload: { token: data.token, error: error.message },
      });
      throw error;
    }
    return (b ?? null) as unknown as BookingByTokenResult | null;
  });

/** Cancel a booking using its management token (enforces cancellation window). */
export const cancelByToken = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), reason: z.string().max(500).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: result, error } = await sb.rpc("cancel_booking_by_management_token", {
      _token: data.token,
      // SQL takes `_reason text DEFAULT NULL` (20261125052000); the
      // generated Args wrongly require a string.
      _reason: data.reason ?? null,
    } as never);
    if (error) throw error;
    // cancel_booking_by_management_token RETURNS jsonb.
    const cancelData = result as unknown as { fee?: number } | null;
    return { ok: true, fee: cancelData?.fee ?? 0 };
  });

/**
 * Confirm a pending booking using its management token (Phase 2.2).
 * Link-based confirmation: the manage-booking page POSTs the token.
 * Idempotent — confirming an already-confirmed booking replays ok.
 * A booking past its confirm deadline is released by the sweep instead;
 * confirming it returns the deadline error from the RPC.
 */
export const confirmBookingByToken = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) => z.object({ token: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    // A3: the confirm RPC takes the booking's current version so a
    // concurrent operator transition (which bumps the version) conflicts
    // instead of being silently overwritten. The version is read
    // server-side just before the call, so no client change is needed;
    // an unknown token still falls through to the RPC's own error.
    let expectedVersion: number | null = null;
    try {
      const { data: lookupRaw } = await sb.rpc("booking_by_management_token", {
        _token: data.token,
      });
      // booking_by_management_token RETURNS jsonb.
      const lookup = lookupRaw as unknown as { operation_version?: number } | null;
      if (typeof lookup?.operation_version === "number") {
        expectedVersion = lookup.operation_version;
      }
    } catch {
      /* non-fatal: the RPC decides */
    }
    const { data: result, error } = await sb.rpc("confirm_booking_by_management_token", {
      _token: data.token,
      _expected_version: expectedVersion,
    });
    if (error) {
      if (error.code === "40001" || error.code === "PT409")
        throw new Error("BOOKING_VERSION_CONFLICT");
      throw error;
    }
    // confirm_booking_by_management_token RETURNS jsonb.
    const confirmData = result as unknown as { already_confirmed?: boolean } | null;
    return { ok: true, alreadyConfirmed: confirmData?.already_confirmed ?? false };
  });

/**
 * Reschedule a booking using its management token. The RPC re-validates
 * capacity + notice + window, staff availability through the authoritative
 * evaluator, daily/weekly caps, and plan quota (Finding 14), recomputes
 * the confirm deadline from the new time, demotes a confirmed booking to
 * pending, and writes a customer_token lifecycle event (Finding 12).
 */
export const rescheduleByToken = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), scheduledAt: z.string().min(10) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const newStart = new Date(data.scheduledAt).getTime();
    if (Number.isNaN(newStart)) throw new Error("Invalid time.");
    const sb = context.supabase;
    // A3: same version discipline as confirm — read server-side, pass
    // to the RPC, surface a conflict instead of overwriting an operator
    // transition that landed in between.
    let expectedVersion: number | null = null;
    try {
      const { data: lookupRaw } = await sb.rpc("booking_by_management_token", {
        _token: data.token,
      });
      // booking_by_management_token RETURNS jsonb.
      const lookup = lookupRaw as unknown as { operation_version?: number } | null;
      if (typeof lookup?.operation_version === "number") {
        expectedVersion = lookup.operation_version;
      }
    } catch {
      /* non-fatal: the RPC decides */
    }
    const { data: result, error } = await sb.rpc("reschedule_booking_by_management_token", {
      _token: data.token,
      _scheduled_at: new Date(newStart).toISOString(),
      _expected_version: expectedVersion,
    });
    if (error) {
      if (error.code === "40001" || error.code === "PT409")
        throw new Error("BOOKING_VERSION_CONFLICT");
      throw error;
    }
    // reschedule_booking_by_management_token RETURNS jsonb.
    const rescheduleData = result as unknown as {
      booking_id?: string;
      scheduled_at?: string;
      confirm_deadline?: string | null;
    } | null;
    // A14 (with A2): the RPC recomputed the confirm deadline for the new
    // time; the reminder waves were planned against the old time and
    // deadline, so drop the still-pending ones and re-plan. Best-effort
    // and non-fatal — it never fails a reschedule that already moved.
    if (rescheduleData?.booking_id) {
      try {
        const { replanReminderWaves } = await import("@/lib/reminder-orchestration");
        await replanReminderWaves(rescheduleData.booking_id);
      } catch (e) {
        console.error("[2.2] replanReminderWaves failed for booking", rescheduleData.booking_id, e);
      }
    }
    return {
      ok: true,
      scheduledAt: rescheduleData?.scheduled_at ?? new Date(newStart).toISOString(),
      confirmDeadline: rescheduleData?.confirm_deadline ?? null,
      confirm_deadline: rescheduleData?.confirm_deadline ?? null,
    };
  });

/**
 * Offered reschedule slots for the customer manage-booking picker
 * (WS11, 2026-11-28). The booking is resolved FROM THE TOKEN by the
 * SECURITY DEFINER reschedule_offered_slots_by_management_token —
 * no client-supplied company/service/staff values exist in this
 * contract — and the returned set is the parity set the token
 * mutation itself validates against (the booking's own occupancy
 * excluded; every assignee checked), so the picker no longer
 * under-offers against reschedule_booking_by_management_token the
 * way the generic public getAvailableSlots did. An invalid, foreign
 * or non-reschedulable booking's token returns an empty list —
 * indistinguishable, no enumeration, timestamps only.
 */
export const getRescheduleSlotsByToken = createServerFn({ method: "GET" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), date: CompanyLocalDateSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    // Layered public rate limits (hardening-round pattern): per IP,
    // then per token with fail-closed semantics — the token is a
    // bearer credential and this read must never become an
    // enumeration oracle when the limiter's stores are down.
    // WS12: these wrapper limits bind wrapper callers only; the RPC
    // additionally enforces a database-side per-token cap
    // (120/hour, migration 20261128110000) that binds direct
    // PostgREST callers, who have no trustworthy client IP here.
    const ip = await trustedClientIp();
    const ipRl = await rateLimit({
      bucket: "booking.reschedule.slots.ip",
      key: ip,
      limit: 300,
      windowSec: 3600,
      tier: "ANONYMOUS",
    });
    if (!ipRl.ok) throw new Error("Too many requests. Please try again later.");
    const tokenRl = await rateLimit({
      bucket: "booking.reschedule.slots.token",
      key: data.token,
      limit: 120,
      windowSec: 3600,
      tier: "ANONYMOUS",
      failureMode: "closed",
    });
    if (!tokenRl.ok) throw new Error("Too many requests. Please try again later.");

    // reschedule_offered_slots_by_management_token is absent from the
    // generated Functions union (stale generated types).
    const { data: rows, error } = await sb.rpc(
      "reschedule_offered_slots_by_management_token" as never,
      {
        _token: data.token,
        _local_date: data.date,
      } as never,
    );
    if (error) throw new Error("BOOKING_SLOTS_UNAVAILABLE");
    const list = (rows ?? []) as { start_at: string }[];
    return { slots: list.map((row) => row.start_at) };
  });

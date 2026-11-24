import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { attachOptionalSupabaseContext } from "@/lib/optional-auth-middleware";
import { rateLimit } from "@/lib/rate-limit.server";
import { checkBookingQuota } from "@/lib/tenant-quotas.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";
import { CompanyLocalDateSchema } from "./availability-contract";
import { queryAuthoritativeSlots } from "./availability-authority.server";
import { bookingPrecheckWindows } from "./booking-precheck-windows";
import { computeConfirmDeadline, getConfirmReleaseConfig } from "./confirm-release-config";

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

    const [{ data: services }, { data: staff }] = await Promise.all([
      sb
        .from("services")
        .select(
          "id, name, description, duration_minutes, price_cents, buffer_before_min, buffer_after_min, capacity, is_recurring, recurrence_rule, cancellation_window_hours, is_event, event_start_at, event_end_at, allow_group, max_party_size",
        )
        .eq("company_id", company.id)
        .eq("is_active", true)
        .order("sort_order"),
      sb
        .from("staff_members")
        .select("id, display_name, title")
        .eq("company_id", company.id)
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
      services: services ?? [],
      staff: staff ?? [],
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
    });
  });

export const createPublicBooking = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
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
        questionAnswers: z.record(z.any()).optional(),
        // Recurring: book this same slot N more times, every `repeatIntervalDays` days.
        repeatCount: z.number().int().min(0).max(52).optional(),
        repeatIntervalDays: z.number().int().min(1).max(180).optional(),
        // Phase 2.2: client-generated idempotency key (uuid). The same key
        // twice replays the original booking instead of erroring; a key
        // reused for a different service/time is a client error.
        idempotencyKey: z.string().uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;

    // Phase 14: Rate limit booking creation (ANONYMOUS tier, 10 per hour per IP)
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for") ??
      getRequestHeader("x-real-ip") ??
      "unknown";
    const rl = await rateLimit({
      bucket: "booking.create",
      key: ip,
      limit: 10,
      windowSec: 3600,
      tier: "ANONYMOUS",
      tenantId: data.companyId,
    });
    if (!rl.ok) throw new Error("Too many booking attempts. Please try again later.");

    // Phase 14: Check tenant monthly quota
    await checkBookingQuota(data.companyId);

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
      .select("id, is_published, confirm_deadline_hours, timezone")
      .eq("id", data.companyId)
      .maybeSingle();
    if (!company || !company.is_published) throw new Error("Company not available for booking.");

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
    const requestedAt =
      svc.is_event && svc.event_start_at ? svc.event_start_at : data.scheduledAt;
    if (data.idempotencyKey) {
      const { data: replay } = await (sb as any).rpc("find_booking_by_idempotency_key", {
        _company_id: data.companyId,
        _idempotency_key: data.idempotencyKey,
      });
      if (replay?.id) {
        if (
          replay.service_id !== data.serviceId ||
          new Date(replay.scheduled_at).getTime() !== new Date(requestedAt).getTime()
        ) {
          throw new Error("This idempotency key was already used for a different booking.");
        }
        return { id: replay.id, scheduled_at: replay.scheduled_at };
      }
    }

    const partySize = data.partySize ?? 1;
    const capacity = Math.max(1, svc.capacity ?? 1);
    const maxParty = svc.allow_group ? Math.max(1, svc.max_party_size ?? 1) : 1;
    if (partySize > maxParty) throw new Error(`Party size exceeds maximum (${maxParty}).`);
    if (partySize > capacity) throw new Error(`Party size exceeds capacity (${capacity}).`);

    // Validate required booking questions
    const questions = Array.isArray(svc.booking_questions) ? (svc.booking_questions as any[]) : [];
    const answers = data.questionAnswers ?? {};
    for (const q of questions) {
      const visible = !q.visibleIf || answers[q.visibleIf.questionId] === q.visibleIf.equals;
      if (
        visible &&
        q.required &&
        (answers[q.id] === undefined || answers[q.id] === "" || answers[q.id] === null)
      ) {
        throw new Error(`Please answer: ${q.label}`);
      }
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
      (company as any)?.timezone ?? "UTC",
      slotStart,
      duration,
      svc.buffer_before_min ?? 0,
      svc.buffer_after_min ?? 0,
    );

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
        .eq("staff_id", data.staffId)
        .lt("starts_at", precheck.bufferedEndIso)
        .gt("ends_at", precheck.bufferedStartIso)
        .maybeSingle();
      if (off) throw new Error("Staff unavailable at that time.");
    }

    // Capacity overlap on the same staff / event. Uses an RLS-safe RPC that
    // returns only aggregate party size, never another tenant/customer row.
    const newStart = Date.parse(precheck.bufferedStartIso);
    const newEnd = Date.parse(precheck.bufferedEndIso);
    const { data: overlapPartyRaw, error: overlapErr } = await (sb as any).rpc(
      "booking_overlap_party",
      {
        _company_id: data.companyId,
        _service_id: data.serviceId,
        _staff_id: data.staffId,
        _slot_start: new Date(slotStart).toISOString(),
        _slot_end: new Date(slotEnd).toISOString(),
        _buffer_before_minutes: svc.buffer_before_min ?? 0,
        _buffer_after_minutes: svc.buffer_after_min ?? 0,
        _is_event: Boolean(svc.is_event),
        _exclude_booking_id: null,
      },
    );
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

    // Team assignment: round-robin picks least-loaded; collective requires all free.
    let assignedStaffIds: string[] = [data.staffId];
    let primaryStaffId = data.staffId;
    const team: string[] = Array.isArray(svc.assigned_staff_ids) ? svc.assigned_staff_ids : [];
    if (svc.assignment_mode === "round_robin" && team.length > 0) {
      const { data: rrStaffId } = await (sb as any).rpc("booking_round_robin_staff", {
        _company_id: data.companyId,
        _team: team,
      });
      primaryStaffId = rrStaffId ?? data.staffId;
      assignedStaffIds = [primaryStaffId];
    } else if (svc.assignment_mode === "collective" && team.length > 0) {
      const { data: hasClash } = await (sb as any).rpc("booking_team_has_clash", {
        _company_id: data.companyId,
        _team: team,
        _slot_start: new Date(newStart).toISOString(),
        _slot_end: new Date(newEnd).toISOString(),
        _exclude_booking_id: null,
      });
      if (hasClash) {
        throw new Error("One or more team members are not available at that time.");
      }
      assignedStaffIds = team;
      primaryStaffId = team[0];
    }

    let customerAccountId: string | null = null;
    if (context.userId && data.customerEmail) {
      try {
        // G3: mint/link ONLY on a verified email — the same guard the
        // bind backfill uses (customer.functions.ts). The claim IS
        // available here (this handler already reads context.claims),
        // so no weaker equivalent is needed: an unverified
        // claims email must never claim someone else's booking history.
        const claims = context.claims as { email?: string; email_verified?: boolean } | null;
        const userEmail = typeof claims?.email === "string" ? claims.email : null;
        const emailVerified = claims?.email_verified === true;
        if (userEmail && emailVerified && userEmail.toLowerCase() === data.customerEmail.toLowerCase()) {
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
    const confirmDeadline = computeConfirmDeadline(
      scheduledAt,
      confirmConfig.confirmDeadlineHours,
    );
    const { data: created, error: admissionError } = await (sb as any).rpc(
      "create_public_booking_serialized",
      {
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
      },
    );
    if (admissionError) throw admissionError;
    if (!created?.id) throw new Error("Booking admission did not return a booking id.");

    // Recurring siblings (best-effort; skip failures so the primary booking still confirms).
    const repeatCount = !svc.is_event ? Math.min(52, Math.max(0, data.repeatCount ?? 0)) : 0;
    const repeatInterval = Math.min(180, Math.max(1, data.repeatIntervalDays ?? 7));
    if (created && repeatCount > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const siblingPromises = Array.from({ length: repeatCount }, (_, index) => {
        const i = index + 1;
        return (async () => {
          // Phase 2.2: siblings get derived idempotency keys (a retry of
          // the parent replays the parent; siblings are keyed per
          // recurrence so a repeated parent request never duplicates
          // them) and their own confirm deadlines.
          const siblingAt = new Date(slotStart + i * repeatInterval * 86_400_000).toISOString();
          const { data: sibling, error: siblingError } = await (sb as any).rpc(
            "create_public_booking_serialized",
            {
              _company_id: data.companyId,
              _service_id: data.serviceId,
              _staff_id: primaryStaffId,
              _assigned_staff_ids: assignedStaffIds,
              _scheduled_at: siblingAt,
              _customer_name: data.customerName,
              _customer_email: data.customerEmail ?? null,
              _customer_phone: data.customerPhone ?? null,
              _notes: data.notes ?? null,
              _party_size: partySize,
              _question_answers: answers,
              _customer_account_id: customerAccountId,
              _idempotency_key: data.idempotencyKey
                ? `${data.idempotencyKey}:recurrence:${i}`
                : null,
              _confirm_deadline: computeConfirmDeadline(
                siblingAt,
                confirmConfig.confirmDeadlineHours,
              ).toISOString(),
            },
          );
          // A recurrence must not bypass capacity/quota checks. Preserve the
          // documented best-effort behavior by skipping only an unavailable
          // sibling after its own serialized admission has rejected it.
          if (!siblingError && sibling?.id) {
            await (supabaseAdmin as any)
              .from("bookings")
              .update({ recurrence_parent_id: created.id, recurrence_index: i })
              .eq("id", sibling.id);
          }
        })();
      });

      await Promise.all(siblingPromises);
    }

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
    return created;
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
    const { data: result, error } = await (sb as any).rpc("cancel_booking_by_customer", {
      _booking_id: data.bookingId,
      _customer_email: data.customerEmail,
      _reason: data.reason ?? null,
    });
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
    const { data: b, error } = await (sb as any).rpc("booking_by_management_token", {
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
    return b ?? null;
  });

/** Cancel a booking using its management token (enforces cancellation window). */
export const cancelByToken = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), reason: z.string().max(500).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: result, error } = await (sb as any).rpc("cancel_booking_by_management_token", {
      _token: data.token,
      _reason: data.reason ?? null,
    });
    if (error) throw error;
    return { ok: true, fee: result?.fee ?? 0 };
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
    const { data: result, error } = await (sb as any).rpc("confirm_booking_by_management_token", {
      _token: data.token,
    });
    if (error) throw error;
    return { ok: true, alreadyConfirmed: result?.already_confirmed ?? false };
  });

/** Reschedule a booking using its management token. Re-validates capacity + notice. */
export const rescheduleByToken = createServerFn({ method: "POST" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), scheduledAt: z.string().min(10) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const newStart = new Date(data.scheduledAt).getTime();
    if (Number.isNaN(newStart)) throw new Error("Invalid time.");
    const sb = context.supabase;
    const { data: result, error } = await (sb as any).rpc(
      "reschedule_booking_by_management_token",
      {
        _token: data.token,
        _scheduled_at: new Date(newStart).toISOString(),
      },
    );
    if (error) throw error;
    return { ok: true };
  });

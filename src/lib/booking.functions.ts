import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

/** Public booking config: services + staff + availability for a slug. */
export const getBookingConfig = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: company } = await sb
      .from("companies")
      .select("id, slug, name, accent_color, is_published, timezone")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (!company) return null;

    const [{ data: services }, { data: staff }, { data: availability }] = await Promise.all([
      sb.from("services")
        .select(
          "id, name, description, duration_minutes, price_cents, buffer_before_min, buffer_after_min, capacity, is_recurring, recurrence_rule, cancellation_window_hours, is_event, event_start_at, event_end_at, allow_group, max_party_size",
        )
        .eq("company_id", company.id).eq("is_active", true).order("sort_order"),
      sb.from("staff_members").select("id, display_name, title")
        .eq("company_id", company.id).order("sort_order"),
      sb.from("staff_availability").select("staff_id, weekday, start_time, end_time"),
    ]);


    const staffIds = new Set((staff ?? []).map((s) => s.id));
    return {
      company,
      services: services ?? [],
      staff: staff ?? [],
      availability: (availability ?? []).filter((a) => staffIds.has(a.staff_id)),
    };
  });

/** Compute available start times (ISO) for a staff member on a given local date. */
export const getAvailableSlots = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) =>
    z.object({
      companyId: z.string().uuid(),
      staffId: z.string().uuid(),
      serviceId: z.string().uuid(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD (company-local day)
      partySize: z.number().int().min(1).max(50).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const sb = publicClient();
    const partySize = data.partySize ?? 1;

    const [{ data: company }, { data: service }, { data: avail }, { data: bookings }, { data: holidays }, { data: timeOff }] = await Promise.all([
      sb.from("companies").select("timezone").eq("id", data.companyId).maybeSingle(),
      sb.from("services")
        .select("duration_minutes, buffer_before_min, buffer_after_min, capacity, min_notice_minutes, booking_window_days")
        .eq("id", data.serviceId).maybeSingle(),
      sb.from("staff_availability").select("weekday, start_time, end_time").eq("staff_id", data.staffId),
      sb.from("bookings")
        .select("scheduled_at, party_size, service:services(duration_minutes, buffer_before_min, buffer_after_min)")
        .eq("staff_id", data.staffId).neq("status", "cancelled")
        .gte("scheduled_at", `${data.date}T00:00:00.000Z`)
        .lt("scheduled_at", `${data.date}T23:59:59.999Z`),
      sb.from("company_holidays").select("holiday_date")
        .eq("company_id", data.companyId).eq("holiday_date", data.date),
      sb.from("staff_time_off").select("starts_at, ends_at")
        .eq("staff_id", data.staffId)
        .gte("ends_at", `${data.date}T00:00:00.000Z`)
        .lt("starts_at", `${data.date}T23:59:59.999Z`),
    ]);
    if (!service) return [];
    if ((holidays ?? []).length > 0) return [];

    const tz = (company?.timezone as string | undefined) || "UTC";
    const duration = service.duration_minutes;
    const bufBefore = service.buffer_before_min ?? 0;
    const bufAfter = service.buffer_after_min ?? 0;
    const capacity = Math.max(1, service.capacity ?? 1);
    const minNoticeMs = (service.min_notice_minutes ?? 0) * 60_000;
    const windowMs = (service.booking_window_days ?? 60) * 86_400_000;
    const earliest = Date.now() + minNoticeMs;
    const latest = Date.now() + windowMs;
    const [y, m, d] = data.date.split("-").map(Number);

    // weekday in the company's timezone for the given local date
    const weekdayName = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" })
      .format(new Date(Date.UTC(y, m - 1, d, 12, 0)));
    const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const weekday = weekdayMap[weekdayName] ?? new Date(Date.UTC(y, m - 1, d)).getUTCDay();

    const windows = (avail ?? []).filter((w) => w.weekday === weekday);
    if (windows.length === 0) return [];

    // Wall-clock (y,m,d,hh,mm) in `tz` → UTC epoch ms
    const tzOffsetMs = (when: Date): number => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hour12: false,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).formatToParts(when);
      const p: Record<string, string> = {};
      for (const x of parts) if (x.type !== "literal") p[x.type] = x.value;
      const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour === 24 ? 0 : +p.hour, +p.minute, +p.second);
      return asUtc - when.getTime();
    };
    const zonedToUtcMs = (hh: number, mm: number): number => {
      const guess = Date.UTC(y, m - 1, d, hh, mm);
      const offset = tzOffsetMs(new Date(guess));
      return guess - offset;
    };

    // Existing bookings → blocking intervals expanded by their own service buffers.
    // Track party_size per interval so capacity-based services allow stacking.
    type Block = { start: number; end: number; party: number };
    const blocks: Block[] = (bookings ?? []).map((b: any) => {
      const start = new Date(b.scheduled_at).getTime();
      const dur = (b.service?.duration_minutes ?? 30) * 60_000;
      const bb = (b.service?.buffer_before_min ?? 0) * 60_000;
      const ba = (b.service?.buffer_after_min ?? 0) * 60_000;
      return { start: start - bb, end: start + dur + ba, party: b.party_size ?? 1 };
    });

    // Staff time-off intervals fully block (party = capacity to force exclusion)
    const offBlocks: Block[] = (timeOff ?? []).map((t: any) => ({
      start: new Date(t.starts_at).getTime(),
      end: new Date(t.ends_at).getTime(),
      party: capacity,
    }));

    const allBlocks = [...blocks, ...offBlocks];
    const slots: string[] = [];
    const step = 15;
    for (const w of windows) {
      const [sh, sm] = w.start_time.split(":").map(Number);
      const [eh, em] = w.end_time.split(":").map(Number);
      const winStart = zonedToUtcMs(sh, sm);
      const winEnd = zonedToUtcMs(eh, em);
      for (let t = winStart; t + duration * 60_000 <= winEnd; t += step * 60_000) {
        const slotStart = t - bufBefore * 60_000;
        const slotEnd = t + duration * 60_000 + bufAfter * 60_000;
        // Sum overlapping party sizes; reject if + this party exceeds capacity.
        const overlappingParty = allBlocks.reduce(
          (acc, b) => (slotStart < b.end && slotEnd > b.start ? acc + b.party : acc),
          0,
        );
        if (overlappingParty + partySize <= capacity && t >= earliest && t <= latest) {
          slots.push(new Date(t).toISOString());
        }
      }
    }
    return slots;
  });

export const createPublicBooking = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({
      companyId: z.string().uuid(),
      serviceId: z.string().uuid(),
      staffId: z.string().uuid(),
      scheduledAt: z.string().min(10),
      customerName: z.string().min(1).max(120),
      customerEmail: z.string().email().optional().or(z.literal("").transform(() => undefined)),
      customerPhone: z.string().max(40).optional(),
      notes: z.string().max(1000).optional(),
      partySize: z.number().int().min(1).max(500).optional(),
      questionAnswers: z.record(z.any()).optional(),
      // Recurring: book this same slot N more times, every `repeatIntervalDays` days.
      repeatCount: z.number().int().min(0).max(52).optional(),
      repeatIntervalDays: z.number().int().min(1).max(180).optional(),
    }).parse(data),

  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: company } = await supabaseAdmin
      .from("companies").select("id, is_published").eq("id", data.companyId).maybeSingle();
    if (!company || !company.is_published) throw new Error("Company not available for booking.");
    const { data: svc } = await supabaseAdmin
      .from("services")
      .select("id, duration_minutes, buffer_before_min, buffer_after_min, capacity, is_event, event_start_at, event_end_at, allow_group, max_party_size, min_notice_minutes, booking_window_days, assignment_mode, assigned_staff_ids, daily_booking_cap, weekly_booking_cap, booking_questions")
      .eq("id", data.serviceId).eq("company_id", data.companyId).maybeSingle();
    if (!svc) throw new Error("Service not available.");
    const { data: st } = await supabaseAdmin
      .from("staff_members").select("id").eq("id", data.staffId).eq("company_id", data.companyId).maybeSingle();
    if (!st) throw new Error("Staff member not available.");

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
      if (visible && q.required && (answers[q.id] === undefined || answers[q.id] === "" || answers[q.id] === null)) {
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
        throw new Error(`Bookings require at least ${Math.ceil(minNoticeMs / 60_000)} minutes notice.`);
      }
      if (slotStart > Date.now() + windowMs) {
        throw new Error(`Bookings can only be made up to ${svc.booking_window_days} days in advance.`);
      }
    }
    const duration = svc.is_event && svc.event_end_at
      ? Math.max(5, Math.round((new Date(svc.event_end_at).getTime() - slotStart) / 60_000))
      : svc.duration_minutes;
    const slotEnd = slotStart + duration * 60_000;

    // Holiday + time-off checks only apply to non-event services (events are fixed).
    if (!svc.is_event) {
      const dateStr = new Date(slotStart).toISOString().slice(0, 10);
      const { data: hol } = await supabaseAdmin
        .from("company_holidays").select("id")
        .eq("company_id", data.companyId).eq("holiday_date", dateStr).maybeSingle();
      if (hol) throw new Error("That date is closed.");
      const { data: off } = await supabaseAdmin
        .from("staff_time_off").select("id")
        .eq("staff_id", data.staffId)
        .lt("starts_at", new Date(slotEnd).toISOString())
        .gt("ends_at", new Date(slotStart).toISOString())
        .maybeSingle();
      if (off) throw new Error("Staff unavailable at that time.");
    }

    // Capacity overlap on the same staff / event
    const dayStart = new Date(slotStart); dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(slotStart); dayEnd.setUTCHours(23, 59, 59, 999);
    const existingQuery = svc.is_event
      ? supabaseAdmin.from("bookings")
          .select("scheduled_at, party_size, service:services(duration_minutes, buffer_before_min, buffer_after_min)")
          .eq("service_id", data.serviceId).neq("status", "cancelled")
      : supabaseAdmin.from("bookings")
          .select("scheduled_at, party_size, service:services(duration_minutes, buffer_before_min, buffer_after_min)")
          .eq("staff_id", data.staffId).neq("status", "cancelled")
          .gte("scheduled_at", dayStart.toISOString())
          .lt("scheduled_at", dayEnd.toISOString());
    const { data: existing } = await existingQuery;
    const newStart = slotStart - (svc.buffer_before_min ?? 0) * 60_000;
    const newEnd = slotEnd + (svc.buffer_after_min ?? 0) * 60_000;
    let overlapParty = 0;
    for (const b of existing ?? []) {
      const bs = new Date(b.scheduled_at).getTime();
      const bDur = (b.service as any)?.duration_minutes ?? 30;
      const bb = ((b.service as any)?.buffer_before_min ?? 0) * 60_000;
      const ba = ((b.service as any)?.buffer_after_min ?? 0) * 60_000;
      const bStart = bs - bb;
      const bEnd = bs + bDur * 60_000 + ba;
      if (newStart < bEnd && newEnd > bStart) overlapParty += (b as any).party_size ?? 1;
    }
    if (overlapParty + partySize > capacity) {
      throw new Error(svc.is_event ? "This event is sold out." : "That slot is already full.");
    }

    // Daily / weekly caps per service
    if (svc.daily_booking_cap || svc.weekly_booking_cap) {
      const d = new Date(slotStart);
      if (svc.daily_booking_cap) {
        const ds = new Date(d); ds.setUTCHours(0, 0, 0, 0);
        const de = new Date(ds.getTime() + 86_400_000);
        const { data: cnt } = await supabaseAdmin.rpc("count_service_bookings", {
          _service_id: data.serviceId, _from: ds.toISOString(), _to: de.toISOString(),
        });
        if ((cnt ?? 0) >= svc.daily_booking_cap) throw new Error("Daily booking limit reached for this service.");
      }
      if (svc.weekly_booking_cap) {
        const ws = new Date(d); ws.setUTCHours(0, 0, 0, 0);
        ws.setUTCDate(ws.getUTCDate() - ws.getUTCDay());
        const we = new Date(ws.getTime() + 7 * 86_400_000);
        const { data: cnt } = await supabaseAdmin.rpc("count_service_bookings", {
          _service_id: data.serviceId, _from: ws.toISOString(), _to: we.toISOString(),
        });
        if ((cnt ?? 0) >= svc.weekly_booking_cap) throw new Error("Weekly booking limit reached for this service.");
      }
    }

    // Team assignment: round-robin picks least-loaded; collective requires all free.
    let assignedStaffIds: string[] = [data.staffId];
    let primaryStaffId = data.staffId;
    const team: string[] = Array.isArray(svc.assigned_staff_ids) ? svc.assigned_staff_ids : [];
    if (svc.assignment_mode === "round_robin" && team.length > 0) {
      const { data: loads } = await supabaseAdmin
        .from("bookings").select("staff_id")
        .in("staff_id", team).neq("status", "cancelled")
        .gte("scheduled_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
      const counts: Record<string, number> = Object.fromEntries(team.map((id) => [id, 0]));
      for (const row of loads ?? []) counts[(row as any).staff_id] = (counts[(row as any).staff_id] ?? 0) + 1;
      primaryStaffId = team.slice().sort((a, b) => (counts[a] ?? 0) - (counts[b] ?? 0))[0] ?? data.staffId;
      assignedStaffIds = [primaryStaffId];
    } else if (svc.assignment_mode === "collective" && team.length > 0) {
      const { data: clash } = await supabaseAdmin.from("bookings")
        .select("staff_id, scheduled_at, service:services(duration_minutes)")
        .in("staff_id", team).neq("status", "cancelled")
        .gte("scheduled_at", dayStart.toISOString())
        .lt("scheduled_at", dayEnd.toISOString());
      for (const b of clash ?? []) {
        const bs = new Date(b.scheduled_at).getTime();
        const bDur = ((b as any).service?.duration_minutes ?? 30) * 60_000;
        if (newStart < bs + bDur && newEnd > bs) {
          throw new Error("One or more team members are not available at that time.");
        }
      }
      assignedStaffIds = team;
      primaryStaffId = team[0];
    }

    const baseRow = {
      company_id: data.companyId,
      service_id: data.serviceId,
      staff_id: primaryStaffId,
      assigned_staff_ids: assignedStaffIds,
      question_answers: answers,
      customer_name: data.customerName,
      customer_email: data.customerEmail ?? null,
      customer_phone: data.customerPhone ?? null,
      notes: data.notes ?? null,
      party_size: partySize,
      status: "pending" as const,
    };

    const { data: created, error } = await supabaseAdmin
      .from("bookings")
      .insert({ ...baseRow, scheduled_at: scheduledAt, recurrence_index: 0 })
      .select("id, scheduled_at")
      .single();
    if (error) throw error;

    // Recurring siblings (best-effort; skip failures so the primary booking still confirms).
    const repeatCount = !svc.is_event ? Math.min(52, Math.max(0, data.repeatCount ?? 0)) : 0;
    const repeatInterval = Math.min(180, Math.max(1, data.repeatIntervalDays ?? 7));
    if (created && repeatCount > 0) {
      const siblings = [];
      for (let i = 1; i <= repeatCount; i++) {
        siblings.push({
          ...baseRow,
          scheduled_at: new Date(slotStart + i * repeatInterval * 86_400_000).toISOString(),
          recurrence_parent_id: created.id,
          recurrence_index: i,
        });
      }
      await supabaseAdmin.from("bookings").insert(siblings);
    }

    if (created) {
      // If the booker is signed in, bind this booking (and back-fill any
      // historical guest bookings on the same email) to their customer_account
      // for this tenant. Best-effort — failures here must not break booking.
      try {
        const { getRequestHeader } = await import("@tanstack/react-start/server");
        const auth = getRequestHeader("authorization") ?? getRequestHeader("Authorization");
        const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
        if (token && data.customerEmail) {
          const { data: u } = await supabaseAdmin.auth.getUser(token);
          if (u?.user?.id && (u.user.email ?? "").toLowerCase() === data.customerEmail.toLowerCase()) {
            // Refuse to mint a customer row if user is owner/staff of this tenant.
            const [{ data: mem }, { data: own }] = await Promise.all([
              supabaseAdmin.from("company_members").select("user_id")
                .eq("company_id", data.companyId).eq("user_id", u.user.id).maybeSingle(),
              supabaseAdmin.from("companies").select("id")
                .eq("id", data.companyId).eq("owner_id", u.user.id).maybeSingle(),
            ]);
            if (!mem && !own) {
              const { data: acct } = await supabaseAdmin.from("customer_accounts")
                .upsert(
                  { user_id: u.user.id, company_id: data.companyId, email: data.customerEmail },
                  { onConflict: "user_id,company_id" },
                )
                .select("id").single();
              if (acct?.id) {
                await supabaseAdmin.from("bookings")
                  .update({ customer_account_id: acct.id })
                  .eq("id", created.id);
                if ((u.user as any).email_confirmed_at) {
                  await supabaseAdmin.from("bookings")
                    .update({ customer_account_id: acct.id })
                    .eq("company_id", data.companyId)
                    .eq("customer_email", data.customerEmail)
                    .is("customer_account_id", null);
                }
              }
            }
          }
        }
      } catch { /* non-fatal */ }

      const { dispatchBookingNotification } = await import("./notifications.functions");
      await dispatchBookingNotification(created.id, "booking_confirmed");
      await dispatchBookingNotification(created.id, "staff_notify");
      const { pushBookingToCalendar } = await import("./calendar.functions");
      await pushBookingToCalendar(created.id);
    }
    return created;
  });


/** Customer-initiated cancellation. Enforces the service's cancellation window. */
export const cancelPublicBooking = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({
      bookingId: z.string().uuid(),
      customerEmail: z.string().email(),
      reason: z.string().max(500).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select("id, scheduled_at, status, customer_email, service:services(cancellation_window_hours)")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (!b) throw new Error("Booking not found.");
    if (b.status === "cancelled") return { ok: true };
    if ((b.customer_email ?? "").toLowerCase() !== data.customerEmail.toLowerCase()) {
      throw new Error("Email does not match booking.");
    }
    const windowHours = (b.service as any)?.cancellation_window_hours ?? 24;
    const cutoffMs = new Date(b.scheduled_at).getTime() - windowHours * 3_600_000;
    if (Date.now() > cutoffMs) {
      throw new Error(`Cancellations must be made at least ${windowHours}h in advance.`);
    }
    const { error } = await supabaseAdmin
      .from("bookings")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancel_reason: data.reason ?? null })
      .eq("id", data.bookingId);
    if (error) throw error;
    const { dispatchBookingNotification } = await import("./notifications.functions");
    await dispatchBookingNotification(data.bookingId, "booking_cancelled");
    const { removeBookingFromCalendar } = await import("./calendar.functions");
    await removeBookingFromCalendar(data.bookingId);
    return { ok: true };
  });

/** Look up a booking by its private management token (no email required). */
export const getBookingByToken = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ token: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, scheduled_at, status, customer_name, customer_email, party_size, notes, company_id, service_id, staff_id, " +
          "service:services(name, duration_minutes, cancellation_window_hours, min_notice_minutes, booking_window_days, is_event), " +
          "staff:staff_members(display_name), " +
          "company:companies(name, slug, timezone)",
      )
      .eq("management_token", data.token)
      .maybeSingle();
    if (!b) return null;
    return b;
  });

/** Cancel a booking using its management token (enforces cancellation window). */
export const cancelByToken = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), reason: z.string().max(500).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select("id, scheduled_at, status, service:services(cancellation_window_hours, cancellation_cutoff_hours, allow_self_cancel, cancellation_fee_cents)")
      .eq("management_token", data.token)
      .maybeSingle();
    if (!b) throw new Error("Booking not found.");
    if (b.status === "cancelled") return { ok: true, fee: 0 };
    const svc = (b.service as any) ?? {};
    if (svc.allow_self_cancel === false) throw new Error("Self-cancellation is disabled for this service.");
    const windowHours = svc.cancellation_cutoff_hours ?? svc.cancellation_window_hours ?? 24;
    const cutoff = new Date(b.scheduled_at).getTime() - windowHours * 3_600_000;
    const lateFee = Date.now() > cutoff ? (svc.cancellation_fee_cents ?? 0) : 0;
    if (Date.now() > cutoff && lateFee === 0) {
      throw new Error(`Cancellations must be made at least ${windowHours}h in advance.`);
    }
    const { error } = await supabaseAdmin
      .from("bookings")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancel_reason: data.reason ?? null })
      .eq("id", b.id);
    if (error) throw error;
    const { dispatchBookingNotification } = await import("./notifications.functions");
    await dispatchBookingNotification(b.id, "booking_cancelled");
    const { removeBookingFromCalendar } = await import("./calendar.functions");
    await removeBookingFromCalendar(b.id);
    return { ok: true, fee: lateFee };
  });

/** Reschedule a booking using its management token. Re-validates capacity + notice. */
export const rescheduleByToken = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().uuid(), scheduledAt: z.string().min(10) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: bRaw } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, scheduled_at, status, company_id, service_id, staff_id, party_size, " +
          "service:services(duration_minutes, buffer_before_min, buffer_after_min, capacity, cancellation_window_hours, cancellation_cutoff_hours, reschedule_cutoff_hours, allow_self_reschedule, min_notice_minutes, booking_window_days, is_event)",
      )
      .eq("management_token", data.token)
      .maybeSingle();
    const b: any = bRaw;
    if (!b) throw new Error("Booking not found.");
    if (b.status === "cancelled") throw new Error("Cancelled bookings cannot be rescheduled.");
    const svc: any = b.service;
    if (svc?.is_event) throw new Error("Events cannot be rescheduled.");
    if (svc?.allow_self_reschedule === false) throw new Error("Self-reschedule is disabled for this service.");

    const windowHours = svc?.reschedule_cutoff_hours ?? svc?.cancellation_window_hours ?? 24;
    if (Date.now() > new Date(b.scheduled_at).getTime() - windowHours * 3_600_000) {
      throw new Error(`Changes must be made at least ${windowHours}h in advance.`);
    }
    const newStart = new Date(data.scheduledAt).getTime();
    if (Number.isNaN(newStart)) throw new Error("Invalid time.");
    const minNoticeMs = (svc?.min_notice_minutes ?? 0) * 60_000;
    const windowMs = (svc?.booking_window_days ?? 60) * 86_400_000;
    if (newStart < Date.now() + minNoticeMs) throw new Error("Too close to the new time.");
    if (newStart > Date.now() + windowMs) throw new Error("Outside the booking window.");

    // Capacity overlap on the same staff (exclude this booking).
    const dayStart = new Date(newStart); dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(newStart); dayEnd.setUTCHours(23, 59, 59, 999);
    const { data: existing } = await supabaseAdmin
      .from("bookings")
      .select("id, scheduled_at, party_size, service:services(duration_minutes, buffer_before_min, buffer_after_min)")
      .eq("staff_id", b.staff_id).neq("status", "cancelled")
      .gte("scheduled_at", dayStart.toISOString())
      .lt("scheduled_at", dayEnd.toISOString());
    const dur = svc?.duration_minutes ?? 30;
    const bb = (svc?.buffer_before_min ?? 0) * 60_000;
    const ba = (svc?.buffer_after_min ?? 0) * 60_000;
    const capacity = Math.max(1, svc?.capacity ?? 1);
    const partySize = b.party_size ?? 1;
    const ns = newStart - bb;
    const ne = newStart + dur * 60_000 + ba;
    let overlap = 0;
    for (const x of existing ?? []) {
      if (x.id === b.id) continue;
      const xs = new Date(x.scheduled_at).getTime();
      const xb = ((x.service as any)?.buffer_before_min ?? 0) * 60_000;
      const xa = ((x.service as any)?.buffer_after_min ?? 0) * 60_000;
      const xd = (x.service as any)?.duration_minutes ?? 30;
      if (ns < xs + xd * 60_000 + xa && ne > xs - xb) overlap += x.party_size ?? 1;
    }
    if (overlap + partySize > capacity) throw new Error("That slot is already full.");

    const { error } = await supabaseAdmin
      .from("bookings")
      .update({ scheduled_at: new Date(newStart).toISOString(), status: "pending" })
      .eq("id", b.id);
    if (error) throw error;
    const { dispatchBookingNotification } = await import("./notifications.functions");
    await dispatchBookingNotification(b.id, "booking_confirmed");
    const { pushBookingToCalendar } = await import("./calendar.functions");
    await pushBookingToCalendar(b.id);
    return { ok: true };
  });


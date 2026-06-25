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
        .select("duration_minutes, buffer_before_min, buffer_after_min, capacity")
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
        if (overlappingParty + partySize <= capacity && t > Date.now()) {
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
      partySize: z.number().int().min(1).max(50).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    // Use admin client for the insert: anon RLS allows INSERT but not SELECT-back.
    // We still enforce all integrity/capacity checks here.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: company } = await supabaseAdmin
      .from("companies").select("id, is_published").eq("id", data.companyId).maybeSingle();
    if (!company || !company.is_published) throw new Error("Company not available for booking.");
    const { data: svc } = await supabaseAdmin
      .from("services")
      .select("id, duration_minutes, buffer_before_min, buffer_after_min, capacity")
      .eq("id", data.serviceId).eq("company_id", data.companyId).maybeSingle();
    if (!svc) throw new Error("Service not available.");
    const { data: st } = await supabaseAdmin
      .from("staff_members").select("id").eq("id", data.staffId).eq("company_id", data.companyId).maybeSingle();
    if (!st) throw new Error("Staff member not available.");

    const partySize = data.partySize ?? 1;
    const capacity = Math.max(1, svc.capacity ?? 1);
    if (partySize > capacity) throw new Error(`Party size exceeds capacity (${capacity}).`);

    // Capacity-aware overlap check at the requested timestamp.
    const slotStart = new Date(data.scheduledAt).getTime();
    if (Number.isNaN(slotStart)) throw new Error("Invalid scheduled time.");
    if (slotStart < Date.now()) throw new Error("Cannot book in the past.");
    const slotEnd = slotStart + svc.duration_minutes * 60_000;

    // Holiday check
    const dateStr = new Date(slotStart).toISOString().slice(0, 10);
    const { data: hol } = await supabaseAdmin
      .from("company_holidays").select("id")
      .eq("company_id", data.companyId).eq("holiday_date", dateStr).maybeSingle();
    if (hol) throw new Error("That date is closed.");

    // Staff time-off
    const { data: off } = await supabaseAdmin
      .from("staff_time_off").select("id")
      .eq("staff_id", data.staffId)
      .lt("starts_at", new Date(slotEnd).toISOString())
      .gt("ends_at", new Date(slotStart).toISOString())
      .maybeSingle();
    if (off) throw new Error("Staff unavailable at that time.");

    // Capacity overlap on the same staff
    const dayStart = new Date(slotStart); dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(slotStart); dayEnd.setUTCHours(23, 59, 59, 999);
    const { data: existing } = await supabaseAdmin
      .from("bookings")
      .select("scheduled_at, party_size, service:services(duration_minutes, buffer_before_min, buffer_after_min)")
      .eq("staff_id", data.staffId).neq("status", "cancelled")
      .gte("scheduled_at", dayStart.toISOString())
      .lt("scheduled_at", dayEnd.toISOString());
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
      throw new Error("That slot is already full.");
    }

    const { data: created, error } = await supabaseAdmin
      .from("bookings")
      .insert({
        company_id: data.companyId,
        service_id: data.serviceId,
        staff_id: data.staffId,
        scheduled_at: data.scheduledAt,
        customer_name: data.customerName,
        customer_email: data.customerEmail ?? null,
        customer_phone: data.customerPhone ?? null,
        notes: data.notes ?? null,
        party_size: partySize,
        status: "pending",
      })
      .select("id, scheduled_at")
      .single();
    if (error) throw error;
    if (created) {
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

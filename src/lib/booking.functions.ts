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
      .select("id, slug, name, accent_color, is_published")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (!company) return null;

    const [{ data: services }, { data: staff }, { data: availability }] = await Promise.all([
      sb.from("services").select("id, name, description, duration_minutes, price_cents")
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
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD (UTC day)
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const sb = publicClient();
    const [{ data: company }, { data: service }, { data: avail }, { data: bookings }] = await Promise.all([
      sb.from("companies").select("timezone").eq("id", data.companyId).maybeSingle(),
      sb.from("services").select("duration_minutes").eq("id", data.serviceId).maybeSingle(),
      sb.from("staff_availability").select("weekday, start_time, end_time").eq("staff_id", data.staffId),
      sb.from("bookings").select("scheduled_at, service:services(duration_minutes)")
        .eq("staff_id", data.staffId).neq("status", "cancelled")
        .gte("scheduled_at", `${data.date}T00:00:00.000Z`)
        .lt("scheduled_at", `${data.date}T23:59:59.999Z`),
    ]);
    if (!service) return [];

    const tz = (company?.timezone as string | undefined) || "UTC";
    const duration = service.duration_minutes;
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

    const taken = (bookings ?? []).map((b: any) => {
      const start = new Date(b.scheduled_at).getTime();
      const dur = (b.service?.duration_minutes ?? 30) * 60_000;
      return { start, end: start + dur };
    });

    const slots: string[] = [];
    const step = 15;
    for (const w of windows) {
      const [sh, sm] = w.start_time.split(":").map(Number);
      const [eh, em] = w.end_time.split(":").map(Number);
      const winStart = zonedToUtcMs(sh, sm);
      const winEnd = zonedToUtcMs(eh, em);
      for (let t = winStart; t + duration * 60_000 <= winEnd; t += step * 60_000) {
        const slotEnd = t + duration * 60_000;
        const overlaps = taken.some((b) => t < b.end && slotEnd > b.start);
        if (!overlaps && t > Date.now()) slots.push(new Date(t).toISOString());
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
    }).parse(data),
  )
  .handler(async ({ data }) => {
    // Use admin client for the insert: anon RLS allows INSERT but not SELECT-back,
    // and PostgREST's representation read would fail with "violates RLS" otherwise.
    // We still enforce the same checks (published company + matching service/staff) here.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: company } = await supabaseAdmin
      .from("companies").select("id, is_published").eq("id", data.companyId).maybeSingle();
    if (!company || !company.is_published) throw new Error("Company not available for booking.");
    const { data: svc } = await supabaseAdmin
      .from("services").select("id").eq("id", data.serviceId).eq("company_id", data.companyId).maybeSingle();
    if (!svc) throw new Error("Service not available.");
    const { data: st } = await supabaseAdmin
      .from("staff_members").select("id").eq("id", data.staffId).eq("company_id", data.companyId).maybeSingle();
    if (!st) throw new Error("Staff member not available.");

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
        status: "pending",
      })
      .select("id, scheduled_at")
      .single();
    if (error) throw error;
    return created;
  });


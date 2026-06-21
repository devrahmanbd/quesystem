import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function redirectUri() {
  const base = process.env.PUBLIC_APP_URL || process.env.SITE_URL || "";
  return `${base.replace(/\/$/, "")}/api/public/oauth/google/callback`;
}

async function ownerCompanyId(supabase: any, userId: string): Promise<string> {
  const { data } = await supabase.from("companies").select("id").eq("owner_id", userId).maybeSingle();
  if (!data) throw new Error("No company found.");
  return data.id;
}

export const startGoogleCalendarConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    // verify staff belongs to my company
    const { data: staff } = await context.supabase
      .from("staff_members").select("id").eq("id", data.staffId).eq("company_id", companyId).maybeSingle();
    if (!staff) throw new Error("Staff not found.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const state = crypto.randomUUID();
    await supabaseAdmin.from("oauth_state").insert({
      state, user_id: context.userId, staff_id: data.staffId,
    });
    const { googleAuthUrl } = await import("./calendar.server");
    return { url: googleAuthUrl(state, redirectUri()) };
  });

export const disconnectGoogleCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("staff_calendar_connections")
      .delete()
      .eq("staff_id", data.staffId)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });

export const listStaffCalendarConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("staff_calendar_connections")
      .select("staff_id, google_email, calendar_id, last_sync_at, updated_at")
      .eq("company_id", companyId);
    if (error) throw error;
    return data ?? [];
  });

/** Best-effort push of a booking to the staff member's Google Calendar. */
export async function pushBookingToCalendar(bookingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select("id, staff_id, scheduled_at, customer_name, customer_email, notes, google_event_id, service:services(name, duration_minutes), company:companies(timezone)")
      .eq("id", bookingId)
      .maybeSingle();
    if (!b || !b.staff_id) return;
    const { data: conn } = await supabaseAdmin
      .from("staff_calendar_connections")
      .select("*")
      .eq("staff_id", b.staff_id)
      .maybeSingle();
    if (!conn) return;

    const { refreshAccessToken, gcalCreateEvent, gcalDeleteEvent } = await import("./calendar.server");
    // Always refresh — simpler than tracking expiry precisely
    const { access_token, expires_in } = await refreshAccessToken(conn.refresh_token);
    await supabaseAdmin
      .from("staff_calendar_connections")
      .update({
        access_token,
        token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
      })
      .eq("id", conn.id);

    const duration = (b.service as any)?.duration_minutes ?? 60;
    const start = new Date(b.scheduled_at);
    const end = new Date(start.getTime() + duration * 60_000);
    const tz = (b.company as any)?.timezone ?? "UTC";

    if (b.google_event_id) {
      await gcalDeleteEvent(access_token, conn.calendar_id, b.google_event_id);
    }
    const ev = await gcalCreateEvent(access_token, conn.calendar_id, {
      summary: `${(b.service as any)?.name ?? "Booking"} — ${b.customer_name}`,
      description: b.notes ?? "",
      start: { dateTime: start.toISOString(), timeZone: tz },
      end: { dateTime: end.toISOString(), timeZone: tz },
      attendees: b.customer_email ? [{ email: b.customer_email, displayName: b.customer_name }] : undefined,
    });
    await supabaseAdmin
      .from("bookings")
      .update({ google_event_id: ev.id, google_calendar_id: conn.calendar_id })
      .eq("id", b.id);
  } catch (err) {
    console.error("pushBookingToCalendar failed", err);
  }
}

export async function removeBookingFromCalendar(bookingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select("id, staff_id, google_event_id, google_calendar_id")
      .eq("id", bookingId)
      .maybeSingle();
    if (!b?.google_event_id || !b.staff_id) return;
    const { data: conn } = await supabaseAdmin
      .from("staff_calendar_connections")
      .select("*")
      .eq("staff_id", b.staff_id)
      .maybeSingle();
    if (!conn) return;
    const { refreshAccessToken, gcalDeleteEvent } = await import("./calendar.server");
    const { access_token } = await refreshAccessToken(conn.refresh_token);
    await gcalDeleteEvent(access_token, b.google_calendar_id ?? conn.calendar_id, b.google_event_id);
    await supabaseAdmin
      .from("bookings")
      .update({ google_event_id: null })
      .eq("id", b.id);
  } catch (err) {
    console.error("removeBookingFromCalendar failed", err);
  }
}

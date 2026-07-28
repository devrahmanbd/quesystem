import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function redirectUri() {
  const base = process.env.PUBLIC_APP_URL || process.env.SITE_URL || "";
  return `${base.replace(/\/$/, "")}/api/public/oauth/google/callback`;
}

async function ownerCompanyId(supabase: any, userId: string): Promise<string> {
  const { data } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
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
      .from("staff_members")
      .select("id")
      .eq("id", data.staffId)
      .eq("company_id", companyId)
      .maybeSingle();
    if (!staff) throw new Error("Staff not found.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const state = crypto.randomUUID();
    await supabaseAdmin.from("oauth_state").insert({
      state,
      user_id: context.userId,
      staff_id: data.staffId,
    });
    const { googleAuthUrl } = await import("./calendar.server");
    return { url: await googleAuthUrl(state, redirectUri()) };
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
      .select(
        "staff_id, google_email, calendar_id, last_sync_at, sync_status, last_sync_error, last_sync_event_count, updated_at",
      )
      .eq("company_id", companyId);
    if (error) throw error;
    return data ?? [];
  });

// ─── External (iCal / CalDAV) feeds — pull only ───────────────────────────────

export const listExternalFeeds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("external_calendar_feeds")
      .select(
        "id, staff_id, label, kind, url, sync_status, last_sync_at, last_sync_error, last_event_count, writable, caldav_home",
      )
      .eq("company_id", companyId)
      .order("created_at");
    if (error) throw error;
    return data ?? [];
  });

const feedInput = z.object({
  staffId: z.string().uuid(),
  label: z.string().min(1).max(80),
  kind: z.enum(["ical", "caldav"]).default("ical"),
  url: z.string().min(8).max(2000),
  username: z.string().max(200).optional().nullable(),
  password: z.string().max(500).optional().nullable(),
  writable: z.boolean().default(false),
  caldav_home: z.string().max(2000).optional().nullable(),
});

export const addExternalFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => feedInput.parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data: row, error } = await context.supabase
      .from("external_calendar_feeds")
      .insert({
        company_id: companyId,
        staff_id: data.staffId,
        label: data.label,
        kind: data.kind,
        url: data.url,
        username: data.username ?? null,
        password: data.password ?? null,
        writable: data.kind === "caldav" ? data.writable : false,
        caldav_home: data.caldav_home ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const removeExternalFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("external_calendar_feeds")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });

export const syncExternalFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: feed } = await supabaseAdmin
      .from("external_calendar_feeds")
      .select("*")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .maybeSingle();
    if (!feed) throw new Error("Feed not found");
    await supabaseAdmin
      .from("external_calendar_feeds")
      .update({ sync_status: "syncing", last_sync_error: null })
      .eq("id", feed.id);
    try {
      const { fetchIcalFeed, parseIcal } = await import("./ical-parser.server");
      const { body } = await fetchIcalFeed(feed.url, {
        username: feed.username ?? undefined,
        password: feed.password ?? undefined,
      });
      const events = parseIcal(body);
      const busy = events.map((e) => ({
        start: e.startUtc,
        end: e.endUtc,
        title: e.summary ?? null,
      }));
      await supabaseAdmin
        .from("external_calendar_feeds")
        .update({
          busy_blocks: busy,
          sync_status: "ok",
          last_sync_at: new Date().toISOString(),
          last_event_count: events.length,
          last_sync_error: null,
        })
        .eq("id", feed.id);
      return { ok: true, count: events.length };
    } catch (err: any) {
      await supabaseAdmin
        .from("external_calendar_feeds")
        .update({
          sync_status: "error",
          last_sync_at: new Date().toISOString(),
          last_sync_error: String(err?.message ?? err).slice(0, 500),
        })
        .eq("id", feed.id);
      throw err;
    }
  });

export const syncGoogleCalendarNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: conn } = await supabaseAdmin
      .from("staff_calendar_connections")
      .select("*")
      .eq("staff_id", data.staffId)
      .eq("company_id", companyId)
      .maybeSingle();
    if (!conn) throw new Error("Not connected");
    await supabaseAdmin
      .from("staff_calendar_connections")
      .update({ sync_status: "syncing", last_sync_error: null })
      .eq("id", conn.id);
    try {
      const { refreshAccessToken, gcalListEvents } = await import("./calendar.server");
      const { access_token, expires_in } = await refreshAccessToken(conn.refresh_token);
      let result = await gcalListEvents(access_token, conn.calendar_id, {
        syncToken: conn.sync_token ?? undefined,
        timeMin: conn.sync_token ? undefined : new Date().toISOString(),
      });
      if ((result as any).invalidSync) {
        result = await gcalListEvents(access_token, conn.calendar_id, {
          timeMin: new Date().toISOString(),
        });
      }
      const r = result as any;
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          access_token,
          token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
          sync_token: r.nextSyncToken ?? conn.sync_token,
          sync_status: "ok",
          last_sync_at: new Date().toISOString(),
          last_sync_event_count: (r.items ?? []).length,
          last_sync_error: null,
        })
        .eq("id", conn.id);
      return { ok: true, count: (r.items ?? []).length };
    } catch (err: any) {
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          sync_status: "error",
          last_sync_at: new Date().toISOString(),
          last_sync_error: String(err?.message ?? err).slice(0, 500),
        })
        .eq("id", conn.id);
      throw err;
    }
  });

/** Best-effort push of a booking to the staff member's Google Calendar. */
export async function pushBookingToCalendar(bookingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, staff_id, scheduled_at, customer_name, customer_email, notes, google_event_id, service:services(name, duration_minutes), company:companies(timezone)",
      )
      .eq("id", bookingId)
      .maybeSingle();
    if (!b || !b.staff_id) return;
    const { data: conn } = await supabaseAdmin
      .from("staff_calendar_connections")
      .select("*")
      .eq("staff_id", b.staff_id)
      .maybeSingle();
    if (!conn) return;

    const duration = (b.service as any)?.duration_minutes ?? 60;
    const start = new Date(b.scheduled_at);
    const end = new Date(start.getTime() + duration * 60_000);
    const tz = (b.company as any)?.timezone ?? "UTC";
    const summary = `${(b.service as any)?.name ?? "Booking"} — ${b.customer_name}`;

    if (conn.provider === "microsoft") {
      const { msftRefresh, msftCreateEvent, msftDeleteEvent } =
        await import("./calendar-msft.server");
      const { access_token, expires_in, refresh_token } = await msftRefresh(conn.refresh_token);
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          access_token,
          refresh_token: refresh_token ?? conn.refresh_token,
          token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
        })
        .eq("id", conn.id);
      if (b.google_event_id) {
        try {
          await msftDeleteEvent(access_token, b.google_event_id);
        } catch {
          /* ignore */
        }
      }
      const ev = await msftCreateEvent(access_token, {
        subject: summary,
        bodyText: b.notes ?? "",
        start: { dateTime: start.toISOString(), timeZone: tz },
        end: { dateTime: end.toISOString(), timeZone: tz },
        attendees: b.customer_email
          ? [
              {
                emailAddress: { address: b.customer_email, name: b.customer_name },
                type: "required",
              },
            ]
          : undefined,
      });
      await supabaseAdmin
        .from("bookings")
        .update({ google_event_id: ev.id, google_calendar_id: conn.calendar_id ?? "outlook" })
        .eq("id", b.id);
      return;
    }

    const { refreshAccessToken, gcalCreateEvent, gcalDeleteEvent } =
      await import("./calendar.server");
    // Always refresh — simpler than tracking expiry precisely
    const { access_token, expires_in } = await refreshAccessToken(conn.refresh_token);
    await supabaseAdmin
      .from("staff_calendar_connections")
      .update({
        access_token,
        token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
      })
      .eq("id", conn.id);

    if (b.google_event_id) {
      await gcalDeleteEvent(access_token, conn.calendar_id, b.google_event_id);
    }
    const ev = await gcalCreateEvent(access_token, conn.calendar_id, {
      summary,
      description: b.notes ?? "",
      start: { dateTime: start.toISOString(), timeZone: tz },
      end: { dateTime: end.toISOString(), timeZone: tz },
      attendees: b.customer_email
        ? [{ email: b.customer_email, displayName: b.customer_name }]
        : undefined,
    });
    await supabaseAdmin
      .from("bookings")
      .update({ google_event_id: ev.id, google_calendar_id: conn.calendar_id })
      .eq("id", b.id);

    // Best-effort CalDAV write-back to writable feeds for this staff
    try {
      const { pushBookingToCalDAVFeeds } = await import("./caldav.server");
      await pushBookingToCalDAVFeeds(b.id);
    } catch (e) {
      console.error("caldav push failed", e);
    }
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
    await gcalDeleteEvent(
      access_token,
      b.google_calendar_id ?? conn.calendar_id,
      b.google_event_id,
    );
    await supabaseAdmin.from("bookings").update({ google_event_id: null }).eq("id", b.id);
  } catch (err) {
    console.error("removeBookingFromCalendar failed", err);
  }
}

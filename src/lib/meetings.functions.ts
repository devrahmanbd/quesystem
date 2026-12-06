import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function ownerCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data } = await supabase
    .from("companies")
    .select("id, timezone")
    .eq("owner_id", userId)
    .maybeSingle();
  if (!data) throw new Error("No company found.");
  return data.id;
}

export const listMeetings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("meetings")
      .select("*, host:staff_members(id, display_name)")
      .eq("company_id", companyId)
      .order("scheduled_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data ?? [];
  });

const createInput = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  scheduledAt: z.string().min(1),
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(8 * 60)
    .default(30),
  provider: z.enum(["google_meet", "zoom", "manual"]).default("manual"),
  hostStaffId: z.string().uuid().optional().nullable(),
  joinUrl: z.string().url().optional().nullable(),
  attendees: z
    .array(z.object({ email: z.string().email(), name: z.string().max(120).optional() }))
    .default([]),
});

export const createMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => createInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: company } = await context.supabase
      .from("companies")
      .select("id, timezone")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) throw new Error("No company found.");
    const tz = company.timezone ?? "UTC";

    const start = new Date(data.scheduledAt);
    const end = new Date(start.getTime() + data.durationMinutes * 60_000);

    let joinUrl: string | null = data.joinUrl ?? null;
    let gcalEventId: string | null = null;
    let gcalCalendarId: string | null = null;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.provider === "google_meet") {
      if (!data.hostStaffId) throw new Error("Select a host with Google Calendar connected.");
      const { data: conn } = await supabaseAdmin
        .from("staff_calendar_connections")
        .select("*")
        .eq("staff_id", data.hostStaffId)
        .maybeSingle();
      if (!conn?.refresh_token) throw new Error("Host has no Google Calendar connection.");
      const { refreshAccessToken, gcalCreateEvent } = await import("./calendar.server");
      const { access_token, expires_in } = await refreshAccessToken(conn.refresh_token);
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          access_token,
          token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
        })
        .eq("id", conn.id);
      const ev = await gcalCreateEvent(
        access_token,
        conn.calendar_id,
        {
          summary: data.title,
          description: data.description ?? "",
          start: { dateTime: start.toISOString(), timeZone: tz },
          end: { dateTime: end.toISOString(), timeZone: tz },
          attendees: data.attendees.map((a) => ({ email: a.email, displayName: a.name })),
          conferenceData: {
            createRequest: {
              requestId: crypto.randomUUID(),
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        },
        { conferenceDataVersion: 1, sendUpdates: "all" },
      );
      gcalEventId = ev.id;
      gcalCalendarId = conn.calendar_id;
      joinUrl =
        ev.hangoutLink ??
        ev.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri ??
        null;
    } else if (data.provider === "zoom") {
      const { getPlatformSetting } = await import("./platform-settings.server");
      const [accId, cid, sec] = await Promise.all([
        getPlatformSetting("ZOOM_ACCOUNT_ID"),
        getPlatformSetting("ZOOM_CLIENT_ID"),
        getPlatformSetting("ZOOM_CLIENT_SECRET"),
      ]);
      if (!accId || !cid || !sec)
        throw new Error("Zoom credentials not configured in platform settings.");
      const { zoomGetAccessToken, zoomCreateMeeting } = await import("./calendar.server");
      const { access_token } = await zoomGetAccessToken(accId, cid, sec);
      const zm = await zoomCreateMeeting(access_token, {
        topic: data.title,
        start_time: start.toISOString(),
        duration: data.durationMinutes,
        timezone: tz,
        agenda: data.description ?? undefined,
      });
      joinUrl = zm.join_url;
    }

    const { data: row, error } = await context.supabase
      .from("meetings")
      .insert({
        company_id: company.id,
        host_staff_id: data.hostStaffId ?? null,
        created_by: context.userId,
        title: data.title,
        description: data.description ?? null,
        scheduled_at: start.toISOString(),
        duration_minutes: data.durationMinutes,
        provider: data.provider,
        join_url: joinUrl,
        gcal_event_id: gcalEventId,
        gcal_calendar_id: gcalCalendarId,
        attendees: data.attendees,
      })
      .select()
      .single();
    if (error) throw error;
    return row;
  });

export const cancelMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data: m } = await context.supabase
      .from("meetings")
      .select("*")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .maybeSingle();
    if (!m) throw new Error("Meeting not found.");

    if (m.gcal_event_id && m.host_staff_id) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: conn } = await supabaseAdmin
          .from("staff_calendar_connections")
          .select("*")
          .eq("staff_id", m.host_staff_id)
          .maybeSingle();
        if (conn?.refresh_token) {
          const { refreshAccessToken, gcalDeleteEvent } = await import("./calendar.server");
          const { access_token } = await refreshAccessToken(conn.refresh_token);
          await gcalDeleteEvent(
            access_token,
            m.gcal_calendar_id ?? conn.calendar_id,
            m.gcal_event_id,
          );
        }
      } catch (e) {
        console.error("cancel gcal failed", e);
      }
    }

    const { error } = await context.supabase
      .from("meetings")
      .update({ status: "cancelled" })
      .eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

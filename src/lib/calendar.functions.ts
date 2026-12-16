import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { companyDayBoundsForDate } from "./decision-deck";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Provider busy import (G4): how far ahead a connected Google/Microsoft
 * calendar blocks QUE slots. Manual syncs replace the whole window, so the
 * horizon bounds both the API query and the stored rows; rows older than
 * 7 days stop blocking (evaluator staleness rule, 20261125040000).
 */
const PROVIDER_BUSY_HORIZON_DAYS = 180;

type ProviderBusyBlock = {
  source_event_id: string;
  starts_at: string;
  ends_at: string;
  title: string | null;
};

/** Replace one staff member's rows for one provider with a fresh sync. */
async function replaceProviderBusyBlocks(
  supabaseAdmin: SupabaseClient<Database>,
  opts: {
    companyId: string;
    staffId: string;
    provider: "google" | "microsoft";
    blocks: ProviderBusyBlock[];
  },
): Promise<number> {
  const { error: delError } = await supabaseAdmin
    .from("staff_calendar_busy_blocks")
    .delete()
    .eq("company_id", opts.companyId)
    .eq("staff_id", opts.staffId)
    .eq("provider", opts.provider);
  if (delError) throw delError;
  let written = 0;
  for (let i = 0; i < opts.blocks.length; i += 500) {
    const rows = opts.blocks.slice(i, i + 500).map((b) => ({
      company_id: opts.companyId,
      staff_id: opts.staffId,
      provider: opts.provider,
      source_event_id: b.source_event_id,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      title: b.title,
    }));
    const { error } = await supabaseAdmin.from("staff_calendar_busy_blocks").insert(rows);
    if (error) throw error;
    written += rows.length;
  }
  return written;
}

function redirectUri() {
  const base = process.env.PUBLIC_APP_URL || process.env.SITE_URL || "";
  return `${base.replace(/\/$/, "")}/api/public/oauth/google/callback`;
}

async function ownerCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (!data) throw new Error("No company found.");
  return data.id;
}

export const startGoogleCalendarConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("external_calendar_feeds")
      .select("id, staff_id, label, kind, sync_status, last_sync_at, last_event_count, writable")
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => feedInput.parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { data: staff, error: staffError } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("id", data.staffId)
      .maybeSingle();
    if (staffError || !staff) throw new Error("Staff not found.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { sealCalendarConnection } = await import("./calendar-feed-connection.server");
    const feedId = crypto.randomUUID();
    const connection = sealCalendarConnection(
      {
        url: data.url,
        home: data.caldav_home || null,
        username: data.username || null,
        password: data.password || null,
      },
      { companyId, feedId },
    );
    const { error } = await supabaseAdmin.from("external_calendar_feeds").insert({
      id: feedId,
      company_id: companyId,
      staff_id: staff.id,
      label: data.label,
      kind: data.kind,
      connection_ciphertext: connection,
      writable: data.kind === "caldav" && data.writable,
    });
    if (error) throw new Error("Calendar feed could not be connected.");
    return { ok: true };
  });

export const removeExternalFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: feed } = await supabaseAdmin
      .from("external_calendar_feeds")
      .select("id,kind,connection_ciphertext")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .maybeSingle();
    if (!feed) throw new Error("Feed not found");
    const { openCalendarConnection } = await import("./calendar-feed-connection.server");
    const connection = openCalendarConnection(feed.connection_ciphertext, {
      companyId,
      feedId: feed.id,
    });
    const { error: markError } = await supabaseAdmin
      .from("external_calendar_feeds")
      .update({ sync_status: "syncing", last_sync_error: null })
      .eq("id", feed.id)
      .eq("company_id", companyId);
    if (markError) throw new Error("Calendar feed could not be synced.");
    try {
      // CalDAV feeds are read through a calendar-query REPORT (G20): a plain
      // GET on a CalDAV collection does not serve events, so the iCal path
      // silently yielded nothing for kind='caldav'. iCal feeds keep the GET.
      let events: Array<{
        startUtc: string;
        endUtc: string;
        summary?: string;
      }>;
      if (feed.kind === "caldav") {
        if (!connection.username || !connection.password) {
          throw new Error("CalDAV feed needs a username and password.");
        }
        const { caldavFetchEvents } = await import("./caldav.server");
        events = await caldavFetchEvents({
          collectionUrl: connection.home || connection.url,
          username: connection.username,
          password: connection.password,
          timeMin: new Date(Date.now() - 86_400_000),
          timeMax: new Date(Date.now() + 180 * 86_400_000),
        });
      } else {
        const { fetchIcalFeed, parseIcal } = await import("./ical-parser.server");
        const { body } = await fetchIcalFeed(connection.url, {
          username: connection.username ?? undefined,
          password: connection.password ?? undefined,
        });
        events = parseIcal(body);
      }
      const busy = events.map((e) => ({
        start: e.startUtc,
        end: e.endUtc,
        title: e.summary ?? null,
      }));
      const { error: saveError } = await supabaseAdmin
        .from("external_calendar_feeds")
        .update({
          busy_blocks: busy,
          sync_status: "ok",
          last_sync_at: new Date().toISOString(),
          last_event_count: events.length,
          last_sync_error: null,
        })
        .eq("id", feed.id)
        .eq("company_id", companyId);
      if (saveError) throw new Error("Calendar feed result could not be saved.");
      return { ok: true, count: events.length };
    } catch {
      await supabaseAdmin
        .from("external_calendar_feeds")
        .update({
          sync_status: "error",
          last_sync_at: new Date().toISOString(),
          last_sync_error: "Calendar feed could not be synced.",
        })
        .eq("id", feed.id);
      throw new Error("Calendar feed could not be synced.");
    }
  });

/**
 * Map one Google Calendar event to a busy block, or null when it must not
 * block a slot: cancelled, transparent ("free"), or without a usable time.
 * Timed events carry RFC 3339 offsets, so they map directly. All-day events
 * carry calendar dates only; they block the whole company-local day(s)
 * (end.date is exclusive in Google, so its midnight is the block end).
 */
export function googleEventToBusyBlock(
  item: {
    id: string;
    status: string;
    transparency?: string;
    start?: { dateTime?: string; date?: string; timeZone?: string };
    end?: { dateTime?: string; date?: string; timeZone?: string };
    summary?: string;
  },
  timezone: string,
): ProviderBusyBlock | null {
  if (!item || item.status === "cancelled" || item.transparency === "transparent") return null;
  const start = item.start;
  const end = item.end;
  if (!start || !end) return null;
  if (typeof start.date === "string") {
    const startBounds = companyDayBoundsForDate(timezone, start.date);
    const endBounds =
      typeof end.date === "string" ? companyDayBoundsForDate(timezone, end.date) : null;
    return {
      source_event_id: item.id,
      starts_at: startBounds.startIso,
      ends_at: endBounds ? endBounds.startIso : startBounds.endIso,
      title: item.summary ?? null,
    };
  }
  if (typeof start.dateTime === "string" && typeof end.dateTime === "string") {
    const s = new Date(start.dateTime);
    const e = new Date(end.dateTime);
    if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime()) || e <= s) return null;
    return {
      source_event_id: item.id,
      starts_at: s.toISOString(),
      ends_at: e.toISOString(),
      title: item.summary ?? null,
    };
  }
  return null;
}

export const syncGoogleCalendarNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: conn } = await supabaseAdmin
      .from("staff_calendar_connections")
      .select("*")
      .eq("staff_id", data.staffId)
      .eq("company_id", companyId)
      .eq("provider", "google")
      .maybeSingle();
    if (!conn) throw new Error("Not connected");
    await supabaseAdmin
      .from("staff_calendar_connections")
      .update({ sync_status: "syncing", last_sync_error: null })
      .eq("id", conn.id);
    try {
      const { data: companyRow } = await supabaseAdmin
        .from("companies")
        .select("timezone")
        .eq("id", companyId)
        .maybeSingle();
      const timezone = companyRow?.timezone ?? "UTC";
      const { refreshAccessToken, gcalListEvents } = await import("./calendar.server");
      const { access_token, expires_in } = await refreshAccessToken(conn.refresh_token);
      // G4: a connected calendar must actually block slots. The listed events
      // used to update only tokens/counts on the connection row; they now
      // replace the staff member's Google busy blocks, which the evaluator
      // reads. This is a FULL-WINDOW list, not the incremental syncToken:
      // an incremental delta cannot rebuild the table after deletions, and
      // this sync is a manual owner action. The stored sync_token is left
      // untouched (nothing reads it anymore).
      const timeMin = new Date().toISOString();
      const timeMax = new Date(Date.now() + PROVIDER_BUSY_HORIZON_DAYS * 86_400_000).toISOString();
      const items: Array<{
        id: string;
        status: string;
        transparency?: string;
        start?: { dateTime?: string; date?: string; timeZone?: string };
        end?: { dateTime?: string; date?: string; timeZone?: string };
        summary?: string;
      }> = [];
      let pageToken: string | undefined;
      for (let page = 0; page < 5; page++) {
        const result = await gcalListEvents(access_token, conn.calendar_id, {
          timeMin,
          timeMax,
          pageToken,
        });
        if ("invalidSync" in result) break;
        items.push(...((result.items ?? []) as typeof items));
        pageToken = result.nextPageToken ?? undefined;
        if (!pageToken) break;
      }
      const blocks = items
        .map((item) => googleEventToBusyBlock(item, timezone))
        .filter((b): b is ProviderBusyBlock => b !== null);
      const written = await replaceProviderBusyBlocks(supabaseAdmin, {
        companyId,
        staffId: data.staffId,
        provider: "google",
        blocks,
      });
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          access_token,
          token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
          sync_status: "ok",
          last_sync_at: new Date().toISOString(),
          last_sync_event_count: written,
          last_sync_error: null,
        })
        .eq("id", conn.id);
      return { ok: true, count: written };
    } catch (err) {
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          sync_status: "error",
          last_sync_at: new Date().toISOString(),
          last_sync_error: String(err instanceof Error ? err.message : err).slice(0, 500),
        })
        .eq("id", conn.id);
      throw err;
    }
  });

/**
 * Map one Microsoft Graph calendar event to a busy block, or null when it
 * must not block a slot: cancelled, or without a usable time. Graph
 * dateTime values are read as UTC (msftListEvents pins them with
 * Prefer: outlook.timezone="UTC"); a value without an offset is treated
 * as UTC. All-day events arrive as midnight-to-midnight UTC, the same
 * approximation the iCal path uses, so isAllDay needs no separate branch.
 * Extracted from syncMicrosoftCalendarNow so the mapping is unit-testable
 * (D-AV2); the handler behaviour is unchanged.
 */
export function microsoftEventToBusyBlock(
  ev:
    | {
        id: string;
        subject?: string;
        isCancelled?: boolean;
        isAllDay?: boolean;
        start: { dateTime: string };
        end: { dateTime: string };
      }
    | null
    | undefined,
): ProviderBusyBlock | null {
  if (!ev || ev.isCancelled) return null;
  const startRaw = ev.start?.dateTime;
  const endRaw = ev.end?.dateTime;
  if (typeof startRaw !== "string" || typeof endRaw !== "string") return null;
  const asUtc = (v: string): string => (/([zZ]|[+-]\d{2}:?\d{2})$/.test(v) ? v : `${v}Z`);
  const s = new Date(asUtc(startRaw));
  const e = new Date(asUtc(endRaw));
  if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime()) || e <= s) return null;
  return {
    source_event_id: ev.id,
    starts_at: s.toISOString(),
    ends_at: e.toISOString(),
    title: ev.subject ?? null,
  };
}

/**
 * Microsoft equivalent of syncGoogleCalendarNow (G4): refresh the Graph
 * token, list the calendar view for the busy horizon, and replace the staff
 * member's Microsoft busy blocks. Graph dateTime values are read as UTC
 * (msftListEvents pins them with Prefer: outlook.timezone="UTC"); all-day
 * events arrive as midnight-to-midnight UTC, the same approximation the
 * iCal path uses. There is no scheduled re-sync: like Google, this is a
 * manual owner action until an owner-approved timer/worker exists.
 */
export const syncMicrosoftCalendarNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const companyId = await ownerCompanyId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: conn } = await supabaseAdmin
      .from("staff_calendar_connections")
      .select("*")
      .eq("staff_id", data.staffId)
      .eq("company_id", companyId)
      .eq("provider", "microsoft")
      .maybeSingle();
    if (!conn) throw new Error("Not connected");
    await supabaseAdmin
      .from("staff_calendar_connections")
      .update({ sync_status: "syncing", last_sync_error: null })
      .eq("id", conn.id);
    try {
      const { msftRefresh, msftListEvents } = await import("./calendar-msft.server");
      const { access_token, expires_in, refresh_token } = await msftRefresh(conn.refresh_token);
      const from = new Date().toISOString();
      const to = new Date(Date.now() + PROVIDER_BUSY_HORIZON_DAYS * 86_400_000).toISOString();
      const { value } = await msftListEvents(access_token, from, to);
      const blocks: ProviderBusyBlock[] = [];
      for (const ev of value ?? []) {
        const block = microsoftEventToBusyBlock(ev);
        if (block) blocks.push(block);
      }
      const written = await replaceProviderBusyBlocks(supabaseAdmin, {
        companyId,
        staffId: data.staffId,
        provider: "microsoft",
        blocks,
      });
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          access_token,
          ...(refresh_token ? { refresh_token } : {}),
          token_expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
          sync_status: "ok",
          last_sync_at: new Date().toISOString(),
          last_sync_event_count: written,
          last_sync_error: null,
        })
        .eq("id", conn.id);
      return { ok: true, count: written };
    } catch (err) {
      await supabaseAdmin
        .from("staff_calendar_connections")
        .update({
          sync_status: "error",
          last_sync_at: new Date().toISOString(),
          last_sync_error: String(err instanceof Error ? err.message : err).slice(0, 500),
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

    const duration = b.service?.duration_minutes ?? 60;
    const start = new Date(b.scheduled_at);
    const end = new Date(start.getTime() + duration * 60_000);
    const tz = b.company?.timezone ?? "UTC";
    const summary = `${b.service?.name ?? "Booking"} — ${b.customer_name}`;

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

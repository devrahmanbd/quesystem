// @ts-nocheck
/**
 * Minimal CalDAV write-back support.
 * Pushes a single VEVENT to a CalDAV collection URL via HTTP PUT.
 * Works with iCloud (app-specific password), Fastmail, Nextcloud, Radicale.
 */

import {
  assertNoRedirect,
  createTimeoutSignal,
  publicOutboundError,
  validateOutboundUrl,
} from "./server-url-policy";

function basicAuth(username: string, password: string) {
  // btoa is available on the workerd runtime
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b = (globalThis as any).btoa ?? ((s: string) => Buffer.from(s).toString("base64"));
  return `Basic ${b(`${username}:${password}`)}`;
}

function ts(d: Date) {
  // RFC5545 UTC: 19980119T070000Z
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function escapeText(t: string) {
  return t.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function buildIcs(opts: {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description?: string;
  location?: string;
  organizerEmail?: string;
  attendeeEmail?: string;
}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//QUE//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${opts.uid}`,
    `DTSTAMP:${ts(new Date())}`,
    `DTSTART:${ts(opts.start)}`,
    `DTEND:${ts(opts.end)}`,
    `SUMMARY:${escapeText(opts.summary)}`,
  ];
  if (opts.description) lines.push(`DESCRIPTION:${escapeText(opts.description)}`);
  if (opts.location) lines.push(`LOCATION:${escapeText(opts.location)}`);
  if (opts.organizerEmail) lines.push(`ORGANIZER:mailto:${opts.organizerEmail}`);
  if (opts.attendeeEmail) lines.push(`ATTENDEE;RSVP=TRUE:mailto:${opts.attendeeEmail}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export async function caldavPutEvent(opts: {
  collectionUrl: string;
  username: string;
  password: string;
  uid: string;
  ics: string;
}) {
  try {
    const collection = await validateOutboundUrl(opts.collectionUrl, "calendar");
    const url = new URL(`${collection.toString().replace(/\/$/, "")}/${encodeURIComponent(opts.uid)}.ics`);
    const r = await fetch(url, {
      method: "PUT",
      redirect: "manual",
      signal: createTimeoutSignal(),
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        Authorization: basicAuth(opts.username, opts.password),
        "If-None-Match": "*",
      },
      body: opts.ics,
    });
    assertNoRedirect(r, "CalDAV PUT");
    if (!r.ok && r.status !== 204 && r.status !== 201 && r.status !== 412) {
      throw new Error(`CalDAV PUT returned HTTP ${r.status}`);
    }
    return { url: url.toString(), status: r.status };
  } catch (error) {
    throw publicOutboundError(error);
  }
}

export async function caldavDeleteEvent(opts: {
  collectionUrl: string;
  username: string;
  password: string;
  uid: string;
}) {
  try {
    const collection = await validateOutboundUrl(opts.collectionUrl, "calendar");
    const url = new URL(`${collection.toString().replace(/\/$/, "")}/${encodeURIComponent(opts.uid)}.ics`);
    const r = await fetch(url, {
      method: "DELETE",
      redirect: "manual",
      signal: createTimeoutSignal(),
      headers: { Authorization: basicAuth(opts.username, opts.password) },
    });
    assertNoRedirect(r, "CalDAV DELETE");
    if (!r.ok && r.status !== 404 && r.status !== 204) {
      throw new Error(`CalDAV DELETE returned HTTP ${r.status}`);
    }
    return { ok: true };
  } catch (error) {
    throw publicOutboundError(error);
  }
}

/**
 * Push a confirmed booking to every CalDAV feed marked writable for the host staff.
 * Called best-effort from notifications/booking confirmation paths.
 */
export async function pushBookingToCalDAVFeeds(bookingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, staff_id, scheduled_at, customer_name, customer_email, notes, service:services(name, duration_minutes), company:companies(name)",
      )
      .eq("id", bookingId)
      .maybeSingle();
    if (!b?.staff_id) return;
    const { data: feeds } = await supabaseAdmin
      .from("external_calendar_feeds")
      .select("*")
      .eq("staff_id", b.staff_id)
      .eq("kind", "caldav")
      .eq("writable", true);
    if (!feeds?.length) return;
    const duration = (b.service as any)?.duration_minutes ?? 60;
    const start = new Date(b.scheduled_at);
    const end = new Date(start.getTime() + duration * 60_000);
    const ics = buildIcs({
      uid: `booking-${b.id}@que`,
      start,
      end,
      summary: `${(b.service as any)?.name ?? "Booking"} — ${b.customer_name}`,
      description: b.notes ?? "",
      attendeeEmail: b.customer_email ?? undefined,
    });
    for (const f of feeds as any[]) {
      const collection = f.caldav_home || f.url;
      if (!f.username || !f.password) continue;
      try {
        await caldavPutEvent({
          collectionUrl: collection,
          username: f.username,
          password: f.password,
          uid: `booking-${b.id}`,
          ics,
        });
      } catch (err) {
        console.error("CalDAV push failed", f.id, err);
      }
    }
  } catch (err) {
    console.error("pushBookingToCalDAVFeeds failed", err);
  }
}

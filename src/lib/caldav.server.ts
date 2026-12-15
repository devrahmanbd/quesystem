/**
 * Minimal CalDAV write-back support.
 * Pushes a single VEVENT to a CalDAV collection URL via HTTP PUT.
 * Works with iCloud (app-specific password), Fastmail, Nextcloud, Radicale.
 */

import {
  assertNoRedirect,
  createTimeoutSignal,
  publicOutboundError,
  readResponseTextBounded,
  validateOutboundUrl,
} from "./server-url-policy";
import type { IcalEvent } from "./ical-parser.server";

function basicAuth(username: string, password: string) {
  // btoa is available on the workerd runtime
  const b = globalThis.btoa ?? ((s: string) => Buffer.from(s).toString("base64"));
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
    const url = new URL(
      `${collection.toString().replace(/\/$/, "")}/${encodeURIComponent(opts.uid)}.ics`,
    );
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
    const url = new URL(
      `${collection.toString().replace(/\/$/, "")}/${encodeURIComponent(opts.uid)}.ics`,
    );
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
        "id, company_id, staff_id, scheduled_at, customer_name, customer_email, notes, service:services(name, duration_minutes), company:companies(name)",
      )
      .eq("id", bookingId)
      .maybeSingle();
    if (!b?.staff_id) return;
    const { data: feeds } = await supabaseAdmin
      .from("external_calendar_feeds")
      .select("id,connection_ciphertext")
      .eq("company_id", b.company_id)
      .eq("staff_id", b.staff_id)
      .eq("kind", "caldav")
      .eq("writable", true);
    if (!feeds?.length) return;
    const duration = b.service?.duration_minutes ?? 60;
    const start = new Date(b.scheduled_at);
    const end = new Date(start.getTime() + duration * 60_000);
    const ics = buildIcs({
      uid: `booking-${b.id}@que`,
      start,
      end,
      summary: `${b.service?.name ?? "Booking"} — ${b.customer_name}`,
      description: b.notes ?? "",
      attendeeEmail: b.customer_email ?? undefined,
    });
    const { openCalendarConnection } = await import("./calendar-feed-connection.server");
    for (const f of feeds) {
      try {
        const connection = openCalendarConnection(f.connection_ciphertext, {
          companyId: b.company_id,
          feedId: f.id,
        });
        if (!connection.username || !connection.password) continue;
        await caldavPutEvent({
          collectionUrl: connection.home || connection.url,
          username: connection.username,
          password: connection.password,
          uid: `booking-${b.id}`,
          ics,
        });
      } catch {
        console.error("CalDAV push failed", f.id);
      }
    }
  } catch {
    console.error("pushBookingToCalDAVFeeds failed");
  }
}

/**
 * CalDAV busy import (read path — previously missing: syncExternalFeed ran
 * kind='caldav' feeds through the plain iCal GET, which CalDAV collections
 * do not serve, so CalDAV busy time never arrived).
 *
 * Issues a calendar-query REPORT with a time-range filter against the feed's
 * collection URL and parses the returned VEVENTs with the shared iCal
 * parser. Servers differ in namespace prefixes, so calendar-data elements
 * are matched by local name and their XML-escaped bodies are decoded before
 * parsing. A non-2xx response (e.g. the URL is a plain .ics file, not a
 * CalDAV collection) throws, so the sync surfaces as an error instead of
 * silently yielding no busy blocks.
 */

function toCalDavTime(date: Date): string {
  // RFC 5545 UTC basic format: 20261124T000000Z.
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&amp;/g, "&");
}

/** Extract every <*:calendar-data> body from a multistatus REPORT response. */
export function extractCalDavCalendarData(xml: string): string[] {
  const out: string[] = [];
  const re = /(?:<[^:>\s]+:)?calendar-data[^>]*>([\s\S]*?)<\/(?:[^:>\s]+:)?calendar-data>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const body = decodeXmlEntities(m[1]).trim();
    if (body) out.push(body);
  }
  return out;
}

export async function caldavFetchEvents(opts: {
  collectionUrl: string;
  username: string;
  password: string;
  timeMin: Date;
  timeMax: Date;
}): Promise<IcalEvent[]> {
  const collection = await validateOutboundUrl(opts.collectionUrl, "calendar");
  const body =
    `<?xml version="1.0" encoding="utf-8" ?>` +
    `<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">` +
    `<D:prop><D:getetag/><C:calendar-data/></D:prop>` +
    `<C:filter><C:comp-filter name="VCALENDAR"><C:comp-filter name="VEVENT">` +
    `<C:time-range start="${toCalDavTime(opts.timeMin)}" end="${toCalDavTime(opts.timeMax)}"/>` +
    `</C:comp-filter></C:comp-filter></C:filter>` +
    `</C:calendar-query>`;
  try {
    const r = await fetch(collection, {
      method: "REPORT",
      redirect: "manual",
      signal: createTimeoutSignal(),
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        Depth: "1",
        Authorization: basicAuth(opts.username, opts.password),
      },
      body,
    });
    assertNoRedirect(r, "CalDAV REPORT");
    if (!r.ok) {
      throw new Error(`CalDAV REPORT returned HTTP ${r.status}`);
    }
    const { parseIcal } = await import("./ical-parser.server");
    const xml = await readResponseTextBounded(r, "CalDAV REPORT");
    const events: IcalEvent[] = [];
    for (const data of extractCalDavCalendarData(xml)) {
      events.push(...parseIcal(data));
    }
    return events;
  } catch (error) {
    throw publicOutboundError(error);
  }
}

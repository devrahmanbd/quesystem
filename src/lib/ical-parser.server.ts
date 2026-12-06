// Minimal iCalendar (RFC 5545) parser — pull-only.
// Extracts VEVENT start/end as ISO strings for busy-blocking.
import {
  assertNoRedirect,
  createTimeoutSignal,
  publicOutboundError,
  readResponseTextBounded,
  validateOutboundUrl,
} from "./server-url-policy";

export type IcalEvent = {
  uid: string;
  summary?: string;
  startUtc: string;
  endUtc: string;
  allDay: boolean;
};

function unfold(raw: string): string[] {
  // RFC 5545: lines starting with space/tab are continuations of previous line.
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && out.length) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

function parseIcsDate(
  value: string,
  params: Record<string, string>,
): { iso: string; allDay: boolean } {
  // Forms: 20251225, 20251225T130000Z, 20251225T130000 (+TZID param)
  const allDay = /^\d{8}$/.test(value);
  if (allDay) {
    const y = value.slice(0, 4),
      m = value.slice(4, 6),
      d = value.slice(6, 8);
    return { iso: new Date(`${y}-${m}-${d}T00:00:00Z`).toISOString(), allDay: true };
  }
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return { iso: new Date().toISOString(), allDay: false };
  const [, y, mo, d, h, mi, s, z] = m;
  // If no Z and no TZID, treat as UTC (best-effort; full VTIMEZONE resolution skipped).
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${z === "Z" || !params.TZID ? "Z" : "Z"}`;
  return { iso: new Date(iso).toISOString(), allDay: false };
}

function splitProp(
  line: string,
): { name: string; params: Record<string, string>; value: string } | null {
  const colon = line.indexOf(":");
  if (colon === -1) return null;
  const left = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const [name, ...paramParts] = left.split(";");
  const params: Record<string, string> = {};
  for (const p of paramParts) {
    const eq = p.indexOf("=");
    if (eq !== -1) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1);
  }
  return { name: name.toUpperCase(), params, value };
}

export function parseIcal(raw: string, opts?: { horizonDays?: number }): IcalEvent[] {
  const horizon = opts?.horizonDays ?? 180;
  const minTime = Date.now() - 24 * 3600 * 1000;
  const maxTime = Date.now() + horizon * 86_400 * 1000;
  const events: IcalEvent[] = [];
  const lines = unfold(raw);
  let cur:
    | (Partial<IcalEvent> & {
        _start?: { iso: string; allDay: boolean };
        _end?: { iso: string; allDay: boolean };
      })
    | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      cur = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (cur && cur._start && cur._end && cur.uid) {
        const startMs = Date.parse(cur._start.iso);
        const endMs = Date.parse(cur._end.iso);
        if (endMs >= minTime && startMs <= maxTime) {
          events.push({
            uid: cur.uid,
            summary: cur.summary,
            startUtc: cur._start.iso,
            endUtc: cur._end.iso,
            allDay: cur._start.allDay,
          });
        }
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const prop = splitProp(line);
    if (!prop) continue;
    switch (prop.name) {
      case "UID":
        cur.uid = prop.value;
        break;
      case "SUMMARY":
        cur.summary = prop.value;
        break;
      case "DTSTART":
        cur._start = parseIcsDate(prop.value, prop.params);
        break;
      case "DTEND":
        cur._end = parseIcsDate(prop.value, prop.params);
        break;
    }
  }
  return events;
}

export async function fetchIcalFeed(url: string, auth?: { username?: string; password?: string }) {
  try {
    const safeUrl = await validateOutboundUrl(url, "calendar");
    const headers: Record<string, string> = { Accept: "text/calendar, text/plain;q=0.9" };
    if (auth?.username) {
      const token = Buffer.from(`${auth.username}:${auth.password ?? ""}`).toString("base64");
      headers.Authorization = `Basic ${token}`;
    }
    const res = await fetch(safeUrl, {
      headers,
      redirect: "manual",
      signal: createTimeoutSignal(),
    });
    assertNoRedirect(res, "Calendar feed");
    if (!res.ok) throw new Error(`Calendar feed returned HTTP ${res.status}`);
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (
      contentType &&
      !contentType.includes("text/calendar") &&
      !contentType.includes("text/plain")
    ) {
      throw new Error("Calendar feed returned an unsupported content type");
    }
    return {
      body: await readResponseTextBounded(res, "Calendar feed"),
      etag: res.headers.get("etag"),
    };
  } catch (error) {
    throw publicOutboundError(error);
  }
}

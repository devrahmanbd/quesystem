/**
 * CalDAV busy import (G20): a calendar-query REPORT against a CalDAV
 * collection, with the returned VEVENTs parsed by the shared iCal parser.
 * Servers differ in namespace prefixes and escape calendar-data bodies, so
 * the extractor is tested against both shapes. The fetch is stubbed: the
 * outbound-URL policy would reject the fixture host (no DNS), so the
 * policy module is mocked to a pass-through. Fixture event dates are
 * relative to now — parseIcal drops events outside [now − 24h, now + 180d].
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server-url-policy", () => ({
  OutboundUrlPolicyError: class OutboundUrlPolicyError extends Error {
    constructor(
      message: string,
      public code: string,
    ) {
      super(message);
    }
  },
  validateOutboundUrl: async (raw: string) => new URL(raw),
  createTimeoutSignal: () => AbortSignal.timeout(5000),
  assertNoRedirect: () => undefined,
  readResponseTextBounded: async (response: Response) => response.text(),
  publicOutboundError: (error: unknown) => error as Error,
}));

import { caldavFetchEvents, extractCalDavCalendarData } from "@/lib/caldav.server";

function basicUtc(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

const day1Start = new Date(Date.now() + 2 * 86_400_000);
const day1End = new Date(day1Start.getTime() + 60 * 60_000);
const day2Start = new Date(Date.now() + 3 * 86_400_000);
const day2End = new Date(day2Start.getTime() + 30 * 60_000);

function ics(uid: string, start: Date, end: Date, summary: string): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTART:${basicUtc(start)}`,
    `DTEND:${basicUtc(end)}`,
    `SUMMARY:${summary}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("&#13;&#10;");
}

const MULTISTATUS = `<?xml version="1.0" encoding="utf-8" ?>
<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:response>
    <D:href>/cal/evt-1.ics</D:href>
    <D:propstat><D:prop>
      <C:calendar-data>${ics("evt-1", day1Start, day1End, "Team meeting")}</C:calendar-data>
    </D:prop></D:propstat>
  </D:response>
  <D:response>
    <D:href>/cal/evt-2.ics</D:href>
    <D:propstat><D:prop>
      <calendar-data>${ics("evt-2", day2Start, day2End, "One to one")}</calendar-data>
    </D:prop></D:propstat>
  </D:response>
</D:multistatus>`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("extractCalDavCalendarData", () => {
  it("extracts prefixed and unprefixed calendar-data bodies, entities decoded", () => {
    const bodies = extractCalDavCalendarData(MULTISTATUS);
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toContain("UID:evt-1");
    expect(bodies[0]).toContain("SUMMARY:Team meeting");
    expect(bodies[1]).toContain("UID:evt-2");
    expect(bodies[0]).not.toContain("&#13;");
  });

  it("returns no bodies when the response carries no events", () => {
    expect(extractCalDavCalendarData(`<D:multistatus xmlns:D="DAV:"></D:multistatus>`)).toEqual([]);
  });
});

describe("caldavFetchEvents", () => {
  it("REPORTs a time-range query and parses the returned VEVENTs", async () => {
    // The SUT REPORTs with Record headers and a string body (see caldav.server.ts),
    // so the observed init is that exact shape, not generic RequestInit.
    type ReportInit = RequestInit & {
      headers: Record<string, string>;
      body: string;
    };
    const seen: Array<{ url: string | URL; init: ReportInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init: ReportInit) => {
        seen.push({ url, init });
        return new Response(MULTISTATUS, {
          status: 207,
          headers: { "Content-Type": "application/xml" },
        });
      }),
    );
    const timeMin = new Date(Date.now() - 86_400_000);
    const timeMax = new Date(Date.now() + 180 * 86_400_000);
    const events = await caldavFetchEvents({
      collectionUrl: "https://cal.example.invalid/cal/",
      username: "user",
      password: "pass",
      timeMin,
      timeMax,
    });
    expect(seen).toHaveLength(1);
    expect(seen[0].init.method).toBe("REPORT");
    expect(seen[0].init.headers.Depth).toBe("1");
    expect(seen[0].init.body).toContain(basicUtc(timeMin));
    expect(seen[0].init.body).toContain(basicUtc(timeMax));
    expect(events.map((e) => e.uid)).toEqual(["evt-1", "evt-2"]);
    // iCalendar carries second precision, so the parsed instants are the
    // fixture instants truncated to whole seconds.
    const toSecond = (d: Date): string =>
      new Date(Math.floor(d.getTime() / 1000) * 1000).toISOString();
    expect(events[0].startUtc).toBe(toSecond(day1Start));
    expect(events[0].endUtc).toBe(toSecond(day1End));
  });

  it("throws instead of silently yielding nothing on a non-2xx response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not found", { status: 404 })),
    );
    await expect(
      caldavFetchEvents({
        collectionUrl: "https://cal.example.invalid/cal/",
        username: "user",
        password: "pass",
        timeMin: new Date(Date.now() - 86_400_000),
        timeMax: new Date(Date.now() + 180 * 86_400_000),
      }),
    ).rejects.toThrow("CalDAV REPORT returned HTTP 404");
  });
});

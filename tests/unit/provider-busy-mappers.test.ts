/**
 * Provider busy mappers (D-AV2): the Google and Microsoft event -> busy
 * block mapping is the only part of the G4 busy import that had no test
 * (only the CalDAV path was covered, in caldav-fetch.test.ts). The
 * evaluator side is proven in the disposable DB; these tests pin the
 * mapping only: timed events, all-day events, cancelled/transparent
 * skipping, and UTC pinning.
 *
 * Pagination is NOT a mapper concern: the page loops live in the sync
 * handlers (Google: syncGoogleCalendarNow, up to 5 pages via gcalListEvents
 * pageToken; Microsoft: msftListEvents, up to 5 pages) and in
 * calendar-msft.server.ts, not in these per-event functions.
 */
import { describe, expect, it } from "vitest";
import {
  googleEventToBusyBlock,
  microsoftEventToBusyBlock,
} from "@/lib/calendar.functions";

describe("googleEventToBusyBlock", () => {
  it("maps a timed event by its RFC 3339 instants", () => {
    const block = googleEventToBusyBlock(
      {
        id: "g1",
        status: "confirmed",
        start: { dateTime: "2026-11-28T14:00:00-05:00" },
        end: { dateTime: "2026-11-28T15:30:00-05:00" },
        summary: "Dentist",
      },
      "America/Toronto",
    );
    expect(block).toEqual({
      source_event_id: "g1",
      starts_at: "2026-11-28T19:00:00.000Z",
      ends_at: "2026-11-28T20:30:00.000Z",
      title: "Dentist",
    });
  });

  it("maps a timed event with a Z suffix and a missing summary", () => {
    const block = googleEventToBusyBlock(
      {
        id: "g2",
        status: "confirmed",
        start: { dateTime: "2026-11-28T19:00:00Z" },
        end: { dateTime: "2026-11-28T20:00:00Z" },
      },
      "America/Toronto",
    );
    expect(block).toEqual({
      source_event_id: "g2",
      starts_at: "2026-11-28T19:00:00.000Z",
      ends_at: "2026-11-28T20:00:00.000Z",
      title: null,
    });
  });

  it("blocks the whole company-local day for a single-day all-day event", () => {
    // Google end.date is exclusive: 2026-11-28 all-day ends 2026-11-29.
    // Toronto is EST (UTC-5) on 2026-11-28, after the fall-back.
    const block = googleEventToBusyBlock(
      {
        id: "g3",
        status: "confirmed",
        start: { date: "2026-11-28" },
        end: { date: "2026-11-29" },
        summary: "Holiday",
      },
      "America/Toronto",
    );
    expect(block).toEqual({
      source_event_id: "g3",
      starts_at: "2026-11-28T05:00:00.000Z",
      ends_at: "2026-11-29T05:00:00.000Z",
      title: "Holiday",
    });
  });

  it("blocks every company-local day of a multi-day all-day event", () => {
    const block = googleEventToBusyBlock(
      {
        id: "g4",
        status: "confirmed",
        start: { date: "2026-11-28" },
        end: { date: "2026-12-01" },
      },
      "America/Toronto",
    );
    expect(block).toEqual({
      source_event_id: "g4",
      starts_at: "2026-11-28T05:00:00.000Z",
      ends_at: "2026-12-01T05:00:00.000Z",
      title: null,
    });
  });

  it("ends a dateless-end all-day event at the end of its start day", () => {
    const block = googleEventToBusyBlock(
      {
        id: "g5",
        status: "confirmed",
        start: { date: "2026-11-28" },
        end: {},
      },
      "America/Toronto",
    );
    expect(block).toEqual({
      source_event_id: "g5",
      starts_at: "2026-11-28T05:00:00.000Z",
      ends_at: "2026-11-29T05:00:00.000Z",
      title: null,
    });
  });

  it("uses UTC day bounds when the company timezone is UTC", () => {
    const block = googleEventToBusyBlock(
      {
        id: "g6",
        status: "confirmed",
        start: { date: "2026-11-28" },
        end: { date: "2026-11-29" },
      },
      "UTC",
    );
    expect(block).toEqual({
      source_event_id: "g6",
      starts_at: "2026-11-28T00:00:00.000Z",
      ends_at: "2026-11-29T00:00:00.000Z",
      title: null,
    });
  });

  it("skips cancelled events", () => {
    expect(
      googleEventToBusyBlock(
        {
          id: "g7",
          status: "cancelled",
          start: { dateTime: "2026-11-28T19:00:00Z" },
          end: { dateTime: "2026-11-28T20:00:00Z" },
        },
        "UTC",
      ),
    ).toBeNull();
  });

  it("skips transparent (free) events", () => {
    expect(
      googleEventToBusyBlock(
        {
          id: "g8",
          status: "confirmed",
          transparency: "transparent",
          start: { dateTime: "2026-11-28T19:00:00Z" },
          end: { dateTime: "2026-11-28T20:00:00Z" },
        },
        "UTC",
      ),
    ).toBeNull();
  });

  it("keeps opaque events", () => {
    expect(
      googleEventToBusyBlock(
        {
          id: "g9",
          status: "confirmed",
          transparency: "opaque",
          start: { dateTime: "2026-11-28T19:00:00Z" },
          end: { dateTime: "2026-11-28T20:00:00Z" },
        },
        "UTC",
      ),
    ).not.toBeNull();
  });

  it("returns null without a usable time", () => {
    const base = {
      id: "g10",
      status: "confirmed",
      summary: "No time",
    };
    expect(googleEventToBusyBlock({ ...base }, "UTC")).toBeNull();
    expect(
      googleEventToBusyBlock(
        { ...base, start: { dateTime: "2026-11-28T19:00:00Z" } },
        "UTC",
      ),
    ).toBeNull();
    expect(
      googleEventToBusyBlock(
        { ...base, start: { dateTime: "not-a-date" }, end: { dateTime: "2026-11-28T20:00:00Z" } },
        "UTC",
      ),
    ).toBeNull();
  });

  it("returns null when the event ends at or before it starts", () => {
    expect(
      googleEventToBusyBlock(
        {
          id: "g11",
          status: "confirmed",
          start: { dateTime: "2026-11-28T20:00:00Z" },
          end: { dateTime: "2026-11-28T19:00:00Z" },
        },
        "UTC",
      ),
    ).toBeNull();
    expect(
      googleEventToBusyBlock(
        {
          id: "g12",
          status: "confirmed",
          start: { dateTime: "2026-11-28T19:00:00Z" },
          end: { dateTime: "2026-11-28T19:00:00Z" },
        },
        "UTC",
      ),
    ).toBeNull();
  });
});

describe("microsoftEventToBusyBlock", () => {
  it("maps a timed event with a Z suffix", () => {
    const block = microsoftEventToBusyBlock({
      id: "m1",
      subject: "Team sync",
      start: { dateTime: "2026-11-28T19:00:00Z" },
      end: { dateTime: "2026-11-28T20:00:00Z" },
    });
    expect(block).toEqual({
      source_event_id: "m1",
      starts_at: "2026-11-28T19:00:00.000Z",
      ends_at: "2026-11-28T20:00:00.000Z",
      title: "Team sync",
    });
  });

  it("pins an offset-less dateTime to UTC", () => {
    // Graph returns dateTime pinned to UTC by msftListEvents
    // (Prefer: outlook.timezone="UTC"); a bare value is read as UTC.
    const block = microsoftEventToBusyBlock({
      id: "m2",
      start: { dateTime: "2026-11-28T14:00:00" },
      end: { dateTime: "2026-11-28T15:00:00" },
    });
    expect(block).toEqual({
      source_event_id: "m2",
      starts_at: "2026-11-28T14:00:00.000Z",
      ends_at: "2026-11-28T15:00:00.000Z",
      title: null,
    });
  });

  it("converts an explicit offset to the same UTC instant", () => {
    const block = microsoftEventToBusyBlock({
      id: "m3",
      start: { dateTime: "2026-11-28T19:30:00+05:30" },
      end: { dateTime: "2026-11-28T20:30:00+05:30" },
    });
    expect(block).toEqual({
      source_event_id: "m3",
      starts_at: "2026-11-28T14:00:00.000Z",
      ends_at: "2026-11-28T15:00:00.000Z",
      title: null,
    });
  });

  it("maps a midnight-to-midnight all-day event as UTC", () => {
    const block = microsoftEventToBusyBlock({
      id: "m4",
      subject: "Day off",
      isAllDay: true,
      start: { dateTime: "2026-11-28T00:00:00" },
      end: { dateTime: "2026-11-29T00:00:00" },
    });
    expect(block).toEqual({
      source_event_id: "m4",
      starts_at: "2026-11-28T00:00:00.000Z",
      ends_at: "2026-11-29T00:00:00.000Z",
      title: "Day off",
    });
  });

  it("skips cancelled events", () => {
    expect(
      microsoftEventToBusyBlock({
        id: "m5",
        isCancelled: true,
        start: { dateTime: "2026-11-28T19:00:00Z" },
        end: { dateTime: "2026-11-28T20:00:00Z" },
      }),
    ).toBeNull();
  });

  it("returns null for a missing event or a missing time", () => {
    expect(microsoftEventToBusyBlock(null)).toBeNull();
    expect(microsoftEventToBusyBlock(undefined)).toBeNull();
    expect(
      microsoftEventToBusyBlock({
        id: "m6",
        start: { dateTime: "2026-11-28T19:00:00Z" },
        end: undefined as unknown as { dateTime: string },
      }),
    ).toBeNull();
    expect(
      microsoftEventToBusyBlock({
        id: "m7",
        start: undefined as unknown as { dateTime: string },
        end: { dateTime: "2026-11-28T20:00:00Z" },
      }),
    ).toBeNull();
  });

  it("returns null for an invalid time or an event that ends at or before it starts", () => {
    expect(
      microsoftEventToBusyBlock({
        id: "m8",
        start: { dateTime: "not-a-date" },
        end: { dateTime: "2026-11-28T20:00:00Z" },
      }),
    ).toBeNull();
    expect(
      microsoftEventToBusyBlock({
        id: "m9",
        start: { dateTime: "2026-11-28T20:00:00Z" },
        end: { dateTime: "2026-11-28T19:00:00Z" },
      }),
    ).toBeNull();
    expect(
      microsoftEventToBusyBlock({
        id: "m10",
        start: { dateTime: "2026-11-28T19:00:00Z" },
        end: { dateTime: "2026-11-28T19:00:00Z" },
      }),
    ).toBeNull();
  });
});

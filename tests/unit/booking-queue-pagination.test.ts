/**
 * Booking queue pagination — listMyBookings keyset walk
 * (src/lib/bookings.functions.ts, queue-reliability fix 2026-12-04).
 *
 * The defect: the queue ordered by scheduled_at DESC and applied a
 * hard 100 cap with no pagination, so the rows returned were the 100
 * bookings with the LATEST scheduled_at company-wide. Whenever a
 * company held more than 100 bookings scheduled further out, the
 * soonest actionable bookings never reached the Bookings page.
 *
 * These tests are constructed so the OLD semantics fail them: the
 * fixture set below has 170 bookings of which only 60 are near-term;
 * a DESC+100 read returns 100 far-future rows and ZERO near-term
 * rows. The new walk (scheduled_at ASC, id ASC tiebreaker, keyset
 * cursor) must reach every row exactly once, in deterministic order,
 * in bounded pages. The pure helpers carry the walk semantics; the
 * handler's SQL shape is pinned at the end (the live walk against
 * staging is proven by the Phase 01 queue verification).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BOOKING_QUEUE_MAX_PAGE,
  bookingQueueCursorOf,
  bookingQueueInputSchema,
  compareBookingQueueRows,
  bookingQueueCursorFilter,
  deriveBookingQueuePage,
  isBookingRowAfterCursor,
} from "@/lib/bookings.functions";

interface QRow {
  id: string;
  scheduled_at: string;
  status: string;
}

const DAY = 24 * 3600_000;
const BASE = Date.UTC(2027, 0, 10, 9, 0, 0); // fixed reference instant
const iso = (ms: number) => new Date(ms).toISOString();
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/**
 * 170 rows, ids assigned in scrambled order so id order never matches
 * insertion order:
 *  - 60 near-term rows (day +1 .. +7), 30 of them sharing ONE timestamp;
 *  - 35 far singles (day +31 .. +65);
 *  - 30 rows sharing ONE far timestamp (day +70) — positioned so a
 *    100-row page boundary falls INSIDE the shared-timestamp group;
 *  - 45 far rows (day +71 .. +90).
 */
function buildFixtureRows(): QRow[] {
  const rows: QRow[] = [];
  let n = 0;
  const push = (scheduledMs: number, status: string) => {
    n += 1;
    rows.push({ id: uuid((n * 37) % 211), scheduled_at: iso(scheduledMs), status });
  };
  const sharedNear = BASE + 1 * DAY;
  for (let i = 0; i < 30; i++) push(sharedNear, i % 2 ? "pending" : "confirmed");
  for (let d = 2; d <= 7; d++) {
    for (let i = 0; i < 4; i++) push(BASE + d * DAY + i * 3600_000, "pending");
    push(BASE + d * DAY + 5 * 3600_000, "confirmed");
  }
  for (let d = 31; d <= 65; d++) push(BASE + d * DAY, "confirmed");
  const sharedFar = BASE + 70 * DAY;
  for (let i = 0; i < 30; i++) push(sharedFar, "confirmed");
  for (let d = 71; d <= 90; d++) {
    push(BASE + d * DAY, "completed");
    push(BASE + d * DAY + 3600_000, "cancelled");
    if (d % 4 === 0) push(BASE + d * DAY + 2 * 3600_000, "no_show");
  }
  return rows;
}

const rows = buildFixtureRows();
const NEAR_TERM_MS = BASE + 7 * DAY + 6 * 3600_000;
const nearTerm = rows.filter((r) => Date.parse(r.scheduled_at) <= NEAR_TERM_MS);
const sharedFarTs = iso(BASE + 70 * DAY);
const sharedFar = rows.filter((r) => r.scheduled_at === sharedFarTs);

/** The pre-fix read, simulated faithfully: scheduled_at DESC, cap 100. */
function oldBehaviourPage(all: QRow[]): QRow[] {
  return [...all]
    .sort((a, b) =>
      a.scheduled_at < b.scheduled_at ? 1 : a.scheduled_at > b.scheduled_at ? -1 : 0,
    )
    .slice(0, 100);
}

/** The new read, simulated with the exported pure semantics: total
 * order + keyset cursor + limit+1 page derivation, exactly as the
 * handler composes them over PostgREST. */
function walkQueue(all: QRow[], limit: number): { pages: QRow[][]; walked: QRow[] } {
  const sorted = [...all].sort(compareBookingQueueRows);
  const pages: QRow[][] = [];
  let cursor: { scheduled_at: string; id: string } | null = null;
  for (let guard = 0; guard < 50; guard++) {
    const candidates = cursor ? sorted.filter((r) => isBookingRowAfterCursor(r, cursor)) : sorted;
    const { pageRows, nextCursor } = deriveBookingQueuePage(candidates.slice(0, limit + 1), limit);
    pages.push(pageRows);
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  return { pages, walked: pages.flat() };
}

describe("booking queue pagination — fixture sanity", () => {
  it("builds more than 150 bookings with a near-term minority", () => {
    expect(rows.length).toBeGreaterThan(150);
    expect(nearTerm.length).toBeGreaterThan(0);
    expect(nearTerm.length).toBeLessThan(100);
    expect(sharedFar.length).toBe(30);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });

  it("the OLD desc+cap read drops every near-term booking (the defect)", () => {
    const page = oldBehaviourPage(rows);
    expect(page.length).toBe(100);
    const pageIds = new Set(page.map((r) => r.id));
    const droppedNearTerm = nearTerm.filter((r) => !pageIds.has(r.id));
    // With 115+ rows scheduled further out, the old page is entirely
    // far-future rows: the soonest actionable bookings are gone.
    expect(droppedNearTerm.length).toBe(nearTerm.length);
  });
});

describe("booking queue pagination — the keyset walk", () => {
  it("reaches every booking exactly once, in total order, at page size 100", () => {
    const { pages, walked } = walkQueue(rows, 100);
    expect(pages.map((p) => p.length)).toEqual([100, rows.length - 100]);
    expect(walked.length).toBe(rows.length);
    expect(new Set(walked.map((r) => r.id)).size).toBe(rows.length);
    expect(new Set(walked.map((r) => r.id))).toEqual(new Set(rows.map((r) => r.id)));
    // Total order across the whole walk.
    const resorted = [...walked].sort(compareBookingQueueRows);
    expect(walked.map((r) => r.id)).toEqual(resorted.map((r) => r.id));
    // Every near-term booking is in the FIRST page (soonest first).
    const firstPageIds = new Set(pages[0].map((r) => r.id));
    for (const r of nearTerm) expect(firstPageIds.has(r.id)).toBe(true);
  });

  it("reaches every booking exactly once at a smaller page size", () => {
    const { pages, walked } = walkQueue(rows, 40);
    expect(pages.map((p) => p.length)).toEqual([40, 40, 40, 40, rows.length - 160]);
    expect(new Set(walked.map((r) => r.id)).size).toBe(rows.length);
  });

  it("is deterministic: a differently-shuffled input walks identically", () => {
    const shuffled = [...rows].reverse();
    const a = walkQueue(rows, 100).walked.map((r) => r.id);
    const b = walkQueue(shuffled, 100).walked.map((r) => r.id);
    expect(b).toEqual(a);
  });

  it("splits a shared-timestamp group across a page boundary by id, losing none", () => {
    const { pages, walked } = walkQueue(rows, 100);
    const walkedShared = walked.filter((r) => r.scheduled_at === sharedFarTs);
    expect(walkedShared.length).toBe(30);
    expect(new Set(walkedShared.map((r) => r.id)).size).toBe(30);
    // The group straddles the boundary: part in page 1, rest in page 2,
    // always in ascending id order.
    const inFirst = pages[0].filter((r) => r.scheduled_at === sharedFarTs);
    const inSecond = pages[1].filter((r) => r.scheduled_at === sharedFarTs);
    expect(inFirst.length).toBeGreaterThan(0);
    expect(inSecond.length).toBeGreaterThan(0);
    expect(inFirst.length + inSecond.length).toBe(30);
    const ids = walkedShared.map((r) => r.id);
    expect(ids).toEqual([...ids].sort());
    // The cursor after page 1 is the last row of page 1, and the first
    // row of page 2 sorts strictly after it.
    const cursor = bookingQueueCursorOf(pages[0][pages[0].length - 1]);
    expect(isBookingRowAfterCursor(pages[1][0], cursor)).toBe(true);
    expect(isBookingRowAfterCursor(pages[0][pages[0].length - 1], cursor)).toBe(false);
  });

  it("an exact multiple of the page size ends without a phantom page", () => {
    const twoHundred = rows.slice(0, 200 - (200 - rows.length)).concat(
      // pad deterministically to exactly 200 rows
      Array.from({ length: 200 - rows.length }, (_, i) => ({
        id: uuid(900 + i),
        scheduled_at: iso(BASE + (100 + i) * DAY),
        status: "confirmed",
      })),
    );
    expect(twoHundred.length).toBe(200);
    const { pages, walked } = walkQueue(twoHundred, 100);
    expect(pages.map((p) => p.length)).toEqual([100, 100]);
    expect(walked.length).toBe(200);
  });

  it("deriveBookingQueuePage: lookahead decides nextCursor exactly", () => {
    const three = rows.slice(0, 3);
    expect(deriveBookingQueuePage(three, 100).nextCursor).toBeNull();
    const { pageRows, nextCursor } = deriveBookingQueuePage(rows.slice(0, 101), 100);
    expect(pageRows.length).toBe(100);
    expect(nextCursor).toEqual(bookingQueueCursorOf(pageRows[99]));
  });
});

describe("booking queue pagination — input contract", () => {
  it("defaults to one bounded page and accepts a cursor", () => {
    expect(BOOKING_QUEUE_MAX_PAGE).toBe(100);
    const parsed = bookingQueueInputSchema.parse({});
    expect(parsed.limit).toBe(100);
    expect(parsed.cursor).toBeUndefined();
    const withCursor = bookingQueueInputSchema.parse({
      limit: 25,
      cursor: { scheduled_at: iso(BASE), id: uuid(7) },
    });
    expect(withCursor.limit).toBe(25);
    expect(withCursor.cursor?.id).toBe(uuid(7));
  });

  it("accepts typed queue filters and rejects malformed scope values", () => {
    const filters = {
      day: "2026-12-04",
      status: "confirmed",
      serviceId: uuid(1),
      professionalId: uuid(2),
      locationId: "unassigned",
    };
    expect(bookingQueueInputSchema.parse(filters)).toMatchObject(filters);
    expect(bookingQueueInputSchema.safeParse({ day: "2026-02-30" }).success).toBe(false);
    expect(bookingQueueInputSchema.safeParse({ status: "unknown" }).success).toBe(false);
    expect(bookingQueueInputSchema.safeParse({ professionalId: "arbitrary-scope" }).success).toBe(
      false,
    );
    expect(bookingQueueInputSchema.safeParse({ locationId: uuid(3) }).success).toBe(true);
  });

  it("rejects unbounded or malformed pages", () => {
    expect(() => bookingQueueInputSchema.parse({ limit: 101 })).toThrow();
    expect(() => bookingQueueInputSchema.parse({ limit: 0 })).toThrow();
    expect(() =>
      bookingQueueInputSchema.parse({ cursor: { scheduled_at: iso(BASE), id: "not-a-uuid" } }),
    ).toThrow();
    expect(() =>
      bookingQueueInputSchema.parse({ cursor: { scheduled_at: "invalid", id: uuid(7) } }),
    ).toThrow();
  });
});

describe("booking queue pagination — handler source pins", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../src/lib/bookings.functions.ts"),
    "utf8",
  );
  const handler = source.slice(
    source.indexOf("export const listMyBookings"),
    source.indexOf("export const listBookingsInRange"),
  );

  it("orders the queue ASC by (scheduled_at, id) — never the old DESC cap", () => {
    expect(handler).toContain('.order("scheduled_at", { ascending: true })');
    expect(handler).toContain('.order("id", { ascending: true })');
    expect(handler).not.toContain("ascending: false");
  });

  it("applies the keyset predicate in the query and fetches one lookahead row", () => {
    expect(handler).toContain("bookingQueueCursorFilter(input.cursor)");
    expect(handler).toContain(".limit(input.limit + 1)");
    expect(handler).not.toContain(".limit(input.limit)");
    expect(handler).toContain("deriveBookingQueuePage");
    expect(handler).toContain('count: "exact"');
    const helper = source.slice(
      source.indexOf("export function bookingQueueCursorFilter"),
      source.indexOf("export function deriveBookingQueuePage"),
    );
    expect(helper).toContain("scheduled_at.gt.");
    expect(helper).toContain("id.gt.");
    expect(helper).toContain("toISOString()");
  });

  it("cursor filter canonicalizes the timestamp (no raw +offset reaches PostgREST)", () => {
    const filter = bookingQueueCursorFilter({
      scheduled_at: "2027-01-06T10:44:00+00:00",
      id: "7d0604fc-c903-442f-bd69-3fb87a1af170",
    });
    expect(filter).not.toContain("+");
    expect(filter).toBe(
      "scheduled_at.gt.2027-01-06T10:44:00.000Z," +
        "and(scheduled_at.eq.2027-01-06T10:44:00.000Z,id.gt.7d0604fc-c903-442f-bd69-3fb87a1af170)",
    );
  });

  it("preserves the PostgreSQL microseconds that locate the page boundary", () => {
    const filter = bookingQueueCursorFilter({
      scheduled_at: "2027-01-06T12:44:00.123456+02:00",
      id: uuid(7),
    });
    expect(filter).toBe(
      "scheduled_at.gt.2027-01-06T10:44:00.123456Z," +
        `and(scheduled_at.eq.2027-01-06T10:44:00.123456Z,id.gt.${uuid(7)})`,
    );
  });

  it("keeps the permission gate, admin read and D7 mask (preserved behaviors)", () => {
    expect(handler).toContain("can_view_booking_queue");
    expect(handler).toContain("resolveBookingNameScope");
    expect(handler).toContain("maskBookingRowsForViewer");
    expect(handler).toContain("attachAssignedStaff");
  });
});

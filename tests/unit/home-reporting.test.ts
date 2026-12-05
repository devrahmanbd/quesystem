/**
 * Home reporting — booking buckets + daily net settled revenue (contract 1.0.0).
 *
 * Known-value fixtures, no live DB. Every number below is hand-computed
 * from the fixture rows in this file (or, for the Acme block, from the
 * live staging seed measured 2026-11-25: 26 Acme bookings, 2 pending /
 * 6 confirmed / 18 cancelled, 0 completed, 0 no_show — reconciled in
 * `buildReportingWindows` + `bucketBookings` against the DB ground truth
 * in home-reporting-evidence.md).
 *
 * What is pinned here:
 *  - windows are N x one-day company-local bounds (never now - N x 24h),
 *    including a 25-hour DST fall-back day and a 23-hour spring-forward day;
 *  - a booking within an hour of local midnight lands in the correct local
 *    day; window edges are [start, end) — start inclusive, end exclusive;
 *  - bucketing compares instants numerically, so PostgREST offset-format
 *    timestamps (e.g. `+00:00`) bucket identically to `.000Z` — including a
 *    booking exactly on a window start (D-R1 regression pin);
 *  - the 5-status breakdown keeps terminal statuses in the cohort; each
 *    recurring occurrence counts as an appointment;
 *  - revenue aggregation filters to kind IN ('earning','refund') AND
 *    booking_id IS NOT NULL, nets earnings + refunds per currency per
 *    receipt date, and never fabricates a zero for an unavailable source;
 *  - authorization: owner allowed; staff denied; a staff member holding a
 *    custom role denied; a staff member holding wallet.view denied — proving
 *    even a custom-role holder gets no financials without reporting keys.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  REPORTING_CONTRACT_VERSION,
  aggregateSettledRevenue,
  assessRevenueSourceAvailability,
  authorizeReportingCaller,
  bucketBookings,
  buildBookingDemand,
  buildReportingWindows,
  emptyStatusBreakdown,
  type BookingBucketRow,
  type LedgerBucketRow,
} from "@/lib/reporting.functions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

// ---------------------------------------------------------------- windows

describe("reporting windows are N x one-day company-local bounds", () => {
  it("anchors 7/30-day current + previous windows on the reference date (UTC)", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    expect(w.current7).toEqual({
      label: "current7",
      startDate: "2026-11-19",
      endDate: "2026-11-25",
      startIso: "2026-11-19T00:00:00.000Z",
      endIso: "2026-11-26T00:00:00.000Z",
    });
    expect(w.previous7).toEqual({
      label: "previous7",
      startDate: "2026-11-12",
      endDate: "2026-11-18",
      startIso: "2026-11-12T00:00:00.000Z",
      endIso: "2026-11-19T00:00:00.000Z",
    });
    expect(w.current30).toEqual({
      label: "current30",
      startDate: "2026-10-27",
      endDate: "2026-11-25",
      startIso: "2026-10-27T00:00:00.000Z",
      endIso: "2026-11-26T00:00:00.000Z",
    });
    expect(w.previous30).toEqual({
      label: "previous30",
      startDate: "2026-09-27",
      endDate: "2026-10-26",
      startIso: "2026-09-27T00:00:00.000Z",
      endIso: "2026-10-27T00:00:00.000Z",
    });
    // Adjacent windows share exactly one boundary instant — no gap, no overlap.
    expect(w.previous7.endIso).toBe(w.current7.startIso);
    expect(w.previous30.endIso).toBe(w.current30.startIso);
  });

  it("a DST fall-back day is 25 hours long (America/Toronto, 2026-11-01)", () => {
    const w = buildReportingWindows("America/Toronto", "2026-11-01");
    // Nov 1 2026: clocks fall back 02:00 EDT -> 01:00 EST. Local midnight
    // Nov 1 is 04:00Z (UTC-4); local midnight Nov 2 is 05:00Z (UTC-5).
    expect(w.current7.endDate).toBe("2026-11-01");
    expect(w.current7.endIso).toBe("2026-11-02T05:00:00.000Z");
    const dayMs =
      new Date(w.current7.endIso).getTime() - new Date("2026-11-01T04:00:00.000Z").getTime();
    expect(dayMs).toBe(25 * 60 * 60 * 1000);
  });

  it("a DST spring-forward day is 23 hours long (America/Toronto, 2027-03-14)", () => {
    const w = buildReportingWindows("America/Toronto", "2027-03-14");
    // Mar 14 2027: clocks spring forward 02:00 EST -> 03:00 EDT. Local
    // midnight Mar 14 is 05:00Z (UTC-5); local midnight Mar 15 is 04:00Z.
    expect(w.current7.endDate).toBe("2027-03-14");
    expect(w.current7.endIso).toBe("2027-03-15T04:00:00.000Z");
    const dayMs =
      new Date(w.current7.endIso).getTime() - new Date("2027-03-14T05:00:00.000Z").getTime();
    expect(dayMs).toBe(23 * 60 * 60 * 1000);
  });

  it("falls back to UTC for an invalid timezone instead of throwing", () => {
    const w = buildReportingWindows("Not/AZone", "2026-11-25");
    expect(w.current7.startIso).toBe("2026-11-19T00:00:00.000Z");
    expect(w.current7.endIso).toBe("2026-11-26T00:00:00.000Z");
  });
});

// ---------------------------------------------------------------- buckets

const row = (status: string, scheduled_at: string): BookingBucketRow => ({
  status,
  scheduled_at,
});

describe("booking buckets count distinct appointments in the window", () => {
  it("breaks down all five statuses and keeps terminal statuses in the cohort", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    const rows = [
      row("pending", "2026-11-20T10:00:00.000Z"),
      row("confirmed", "2026-11-20T11:00:00.000Z"),
      row("completed", "2026-11-20T12:00:00.000Z"),
      row("cancelled", "2026-11-20T13:00:00.000Z"),
      row("no_show", "2026-11-20T14:00:00.000Z"),
      // Outside the current 7-day window: must not leak in.
      row("confirmed", "2026-11-18T10:00:00.000Z"),
      row("cancelled", "2026-11-26T10:00:00.000Z"),
    ];
    const bucket = bucketBookings(rows, w.current7);
    expect(bucket.total).toBe(5);
    expect(bucket.byStatus).toEqual({
      pending: 1,
      confirmed: 1,
      completed: 1,
      cancelled: 1,
      no_show: 1,
    });
    // The same rows in the previous 7-day window: only the Nov 18 booking.
    const prev = bucketBookings(rows, w.previous7);
    expect(prev.total).toBe(1);
    expect(prev.byStatus.confirmed).toBe(1);
  });

  it("window edges are [start, end): start inclusive, end exclusive", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    const rows = [
      row("confirmed", "2026-11-19T00:00:00.000Z"), // exactly the start: in
      row("confirmed", "2026-11-25T23:59:59.999Z"), // last ms of the end day: in
      row("confirmed", "2026-11-26T00:00:00.000Z"), // exactly the end: out
      row("confirmed", "2026-11-18T23:59:59.999Z"), // just before the start: out
    ];
    expect(bucketBookings(rows, w.current7).total).toBe(2);
  });

  it("buckets PostgREST offset-format timestamps by instant, not string order (D-R1)", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    // Live rows arrive from PostgREST in offset format
    // ("2026-11-20T10:00:00+00:00"); window bounds are .000Z. The same
    // [start, end) edges as the test above, in the live format.
    const rows = [
      row("confirmed", "2026-11-19T00:00:00+00:00"), // exactly the start: in
      row("confirmed", "2026-11-25T23:59:59+00:00"), // last minute of the end day: in
      row("confirmed", "2026-11-26T00:00:00+00:00"), // exactly the end: out
      row("confirmed", "2026-11-18T23:59:59+00:00"), // just before the start: out
      row("confirmed", "not-a-date"), // unparseable: skipped, never coerced in
    ];
    expect(bucketBookings(rows, w.current7).total).toBe(2);
    // The previous window takes only the Nov 18 row, in offset format.
    expect(bucketBookings(rows, w.previous7).total).toBe(1);
  });

  it("proves the old string comparison would have mis-bucketed the boundary row (D-R1)", () => {
    // The defect, stated as a fact about string order: '+' (0x2B) sorts
    // before '.' (0x2E), so the offset-format instant compares LESS than
    // the identical .000Z bound — a string comparison excluded the
    // boundary booking from its own window. The numeric comparison sees
    // the same instant.
    expect("2026-11-19T00:00:00+00:00" < "2026-11-19T00:00:00.000Z").toBe(true);
    expect(Date.parse("2026-11-19T00:00:00+00:00")).toBe(Date.parse("2026-11-19T00:00:00.000Z"));
    // And the bucket itself: the boundary row lands in its own window.
    const w = buildReportingWindows("UTC", "2026-11-25");
    expect(bucketBookings([row("confirmed", "2026-11-19T00:00:00+00:00")], w.current7).total).toBe(
      1,
    );
    expect(bucketBookings([row("confirmed", "2026-11-19T00:00:00+00:00")], w.previous7).total).toBe(
      0,
    );
  });

  it("a midnight-exact booking in offset format lands in its own Toronto day (D-R1)", () => {
    const w = buildReportingWindows("America/Toronto", "2027-03-14");
    // 2027-03-14T05:00:00+00:00 is 00:00 EDT Mar 14 — exactly the Mar 14
    // window start. In string order it sorts before the identical .000Z
    // bound, so the old comparison put it in Mar 13; by instant it is
    // Mar 14. The 04:59 row is 23:59 EST Mar 13.
    const mar13 = {
      label: "2027-03-13",
      startDate: "2027-03-13",
      endDate: "2027-03-13",
      startIso: "2027-03-13T05:00:00.000Z",
      endIso: "2027-03-14T05:00:00.000Z",
    };
    const rows = [
      row("cancelled", "2027-03-14T05:00:00+00:00"),
      row("cancelled", "2027-03-14T04:59:00+00:00"),
    ];
    expect(bucketBookings(rows, mar13).total).toBe(1);
    expect(bucketBookings(rows, w.current7).total).toBe(2);
  });

  it("each recurring occurrence counts as an appointment", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    // Two occurrences of one recurring series are two booking rows and
    // two appointments — the cohort counts rows, not series.
    const rows = [
      { status: "confirmed", scheduled_at: "2026-11-20T10:00:00.000Z", recurrence_parent_id: "r1" },
      { status: "confirmed", scheduled_at: "2026-11-21T10:00:00.000Z", recurrence_parent_id: "r1" },
    ];
    expect(bucketBookings(rows, w.current7).total).toBe(2);
  });

  it("a slot within an hour of local midnight lands in the correct local day", () => {
    const w = buildReportingWindows("America/Toronto", "2027-03-14");
    // 2027-03-14T04:00:00Z is 23:00 EST on Mar 13 (the live AV Verify
    // Toronto probe booking); 04:59Z is 23:59 EST Mar 13; 05:00Z is
    // 00:00 EDT Mar 14, after the spring-forward.
    const mar13 = {
      label: "2027-03-13",
      startDate: "2027-03-13",
      endDate: "2027-03-13",
      startIso: "2027-03-13T05:00:00.000Z",
      endIso: "2027-03-14T05:00:00.000Z",
    };
    const rows = [
      row("cancelled", "2027-03-14T04:00:00.000Z"),
      row("cancelled", "2027-03-14T04:59:00.000Z"),
      row("cancelled", "2027-03-14T05:00:00.000Z"),
    ];
    expect(bucketBookings(rows, mar13).total).toBe(2);
    // The 05:00Z row belongs to Mar 14, inside the current 7-day window.
    expect(bucketBookings(rows, w.current7).total).toBe(3);
  });

  it("unknown statuses and missing timestamps never inflate the count", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    const rows: BookingBucketRow[] = [
      row("declined", "2026-11-20T10:00:00.000Z"),
      { status: "confirmed", scheduled_at: null },
      { status: "confirmed", scheduled_at: 12345 },
    ];
    const bucket = bucketBookings(rows, w.current7);
    expect(bucket.total).toBe(0);
    expect(bucket.byStatus).toEqual(emptyStatusBreakdown());
  });

  it("reconciles to the live Acme seed (2026-11-25, UTC)", () => {
    const w = buildReportingWindows("UTC", "2026-11-25");
    // Every Acme booking, verbatim from the staging DB measured 2026-11-25.
    const acme: BookingBucketRow[] = [
      row("confirmed", "2026-11-18T20:37:59.575Z"), // Maya Chen
      row("cancelled", "2026-11-20T10:00:00.000Z"),
      row("confirmed", "2026-11-20T12:00:00.000Z"),
      row("cancelled", "2026-11-20T12:00:00.000Z"),
      row("cancelled", "2026-11-20T13:00:00.000Z"),
      row("confirmed", "2026-11-20T14:00:00.000Z"),
      row("cancelled", "2026-11-20T14:00:00.000Z"),
      row("cancelled", "2026-11-21T09:30:00.000Z"),
      row("confirmed", "2026-11-21T10:00:00.000Z"),
      row("confirmed", "2026-11-21T11:00:00.000Z"),
      row("confirmed", "2026-11-21T12:00:00.000Z"),
      row("cancelled", "2026-11-21T13:00:00.000Z"),
      row("cancelled", "2026-11-23T14:00:00.000Z"), // Nora Bennett
      row("cancelled", "2026-11-27T09:00:00.000Z"),
      row("cancelled", "2026-11-27T09:00:00.000Z"),
      row("cancelled", "2026-11-27T09:00:00.000Z"),
      row("cancelled", "2026-11-27T09:30:00.000Z"),
      row("cancelled", "2026-11-28T09:00:00.000Z"),
      row("cancelled", "2026-11-28T09:00:00.000Z"),
      row("cancelled", "2026-11-28T09:00:00.000Z"),
      row("cancelled", "2026-11-28T09:00:00.000Z"),
      row("cancelled", "2026-11-28T09:00:00.000Z"),
      row("cancelled", "2026-11-28T09:00:00.000Z"),
      row("cancelled", "2026-11-28T10:00:00.000Z"),
      row("pending", "2026-11-28T14:00:00.000Z"), // Mara Haddad
      row("pending", "2026-11-28T15:00:00.000Z"), // Felix Andrade
    ];
    expect(acme).toHaveLength(26);
    const current7 = bucketBookings(acme, w.current7);
    expect(current7.total).toBe(12);
    expect(current7.byStatus).toEqual({
      pending: 0,
      confirmed: 5,
      completed: 0,
      cancelled: 7,
      no_show: 0,
    });
    const previous7 = bucketBookings(acme, w.previous7);
    expect(previous7.total).toBe(1);
    expect(previous7.byStatus.confirmed).toBe(1);
    const current30 = bucketBookings(acme, w.current30);
    expect(current30.total).toBe(13);
    expect(current30.byStatus).toEqual({
      pending: 0,
      confirmed: 6,
      completed: 0,
      cancelled: 7,
      no_show: 0,
    });
    expect(bucketBookings(acme, w.previous30).total).toBe(0);
    // The three disjoint windows partition exactly the 13 non-future
    // rows; the 13 Nov 27/28 rows are future work, in no window yet.
    expect(
      bucketBookings(acme, w.current7).total +
        bucketBookings(acme, w.previous7).total +
        bucketBookings(acme, w.previous30).total,
    ).toBe(13);
  });
});

// ---------------------------------------------------------------- revenue

const ledger = (
  kind: string,
  amount_cents: unknown,
  currency: string,
  booking_id: unknown,
  created_at: unknown,
): LedgerBucketRow => ({ kind, amount_cents, currency, booking_id, created_at });

describe("daily net settled revenue aggregates the real ledger shape", () => {
  it("nets earnings minus refunds per currency per receipt date", () => {
    const rows = [
      ledger("earning", 10000, "usd", "b1", "2026-11-20T15:00:00.000Z"),
      ledger("refund", -2500, "usd", "b1", "2026-11-20T18:00:00.000Z"),
      ledger("earning", 5000, "usd", "b2", "2026-11-21T10:00:00.000Z"),
      ledger("earning", 8000, "cad", "b3", "2026-11-20T12:00:00.000Z"),
    ];
    expect(aggregateSettledRevenue(rows, "UTC")).toEqual([
      {
        currency: "cad",
        totalNetSettledCents: 8000,
        totalEarningsCents: 8000,
        totalRefundsCents: 0,
        days: [
          {
            date: "2026-11-20",
            netSettledCents: 8000,
            earningsCents: 8000,
            refundsCents: 0,
            rowCount: 1,
          },
        ],
      },
      {
        currency: "usd",
        totalNetSettledCents: 12500,
        totalEarningsCents: 15000,
        totalRefundsCents: -2500,
        days: [
          {
            date: "2026-11-20",
            netSettledCents: 7500,
            earningsCents: 10000,
            refundsCents: -2500,
            rowCount: 2,
          },
          {
            date: "2026-11-21",
            netSettledCents: 5000,
            earningsCents: 5000,
            refundsCents: 0,
            rowCount: 1,
          },
        ],
      },
    ]);
  });

  it("excludes domain_addon rows, booking-less rows, payouts, and bad rows", () => {
    const rows = [
      ledger("earning", 10000, "usd", "b1", "2026-11-20T15:00:00.000Z"),
      ledger("domain_addon", 99999, "usd", null, "2026-11-20T15:00:00.000Z"),
      ledger("domain_addon_credit", -5000, "usd", null, "2026-11-20T15:00:00.000Z"),
      ledger("earning", 7777, "usd", null, "2026-11-20T15:00:00.000Z"),
      ledger("payout", 3000, "usd", "b1", "2026-11-20T15:00:00.000Z"),
      ledger("adjustment", 1111, "usd", "b1", "2026-11-20T15:00:00.000Z"),
      ledger("earning", "bad", "usd", "b1", "2026-11-20T15:00:00.000Z"),
      ledger("earning", 1000, "usd", "b4", "not-a-date"),
      ledger("earning", 1000, "", "b4", "2026-11-20T15:00:00.000Z"),
    ];
    const result = aggregateSettledRevenue(rows, "UTC");
    expect(result).toHaveLength(1);
    expect(result[0].totalNetSettledCents).toBe(10000);
    expect(result[0].days).toHaveLength(1);
    expect(result[0].days[0].rowCount).toBe(1);
  });

  it("buckets receipt dates in the company timezone, not UTC", () => {
    const rows = [
      // 2026-11-20T04:30:00Z is 23:30 EST on Nov 19 in Toronto.
      ledger("earning", 4000, "usd", "b1", "2026-11-20T04:30:00.000Z"),
    ];
    const result = aggregateSettledRevenue(rows, "America/Toronto");
    expect(result[0].days[0].date).toBe("2026-11-19");
    expect(aggregateSettledRevenue(rows, "UTC")[0].days[0].date).toBe("2026-11-20");
  });

  it("an empty ledger aggregates to no currencies — never a fabricated zero", () => {
    expect(aggregateSettledRevenue([], "UTC")).toEqual([]);
  });
});

describe("revenue source availability is a source gate, not a row gate", () => {
  it("unavailable when payments are not enabled", () => {
    const result = assessRevenueSourceAvailability({
      paymentsEnabled: false,
      paymentAccountCount: 1,
    });
    expect(result.available).toBe(false);
    expect(result.reason).toMatch(/not enabled/);
  });

  it("unavailable when no payment account is connected", () => {
    const result = assessRevenueSourceAvailability({
      paymentsEnabled: true,
      paymentAccountCount: 0,
    });
    expect(result.available).toBe(false);
    expect(result.reason).toMatch(/No payment account/);
  });

  it("available only when payments are enabled AND an account is connected", () => {
    expect(
      assessRevenueSourceAvailability({ paymentsEnabled: true, paymentAccountCount: 1 }).available,
    ).toBe(true);
  });
});

// ------------------------------------------------------------- authorization

describe("authorization: owner-only, with explicit denial (resolution (b))", () => {
  it("allows the owner", () => {
    expect(
      authorizeReportingCaller({ isOwner: true, holdsCustomRole: false, reportingKeys: [] }),
    ).toEqual({ allowed: true, denialReason: null });
  });

  it("denies staff with an explicit denial, not empty data", () => {
    const result = authorizeReportingCaller({
      isOwner: false,
      holdsCustomRole: false,
      reportingKeys: [],
    });
    expect(result.allowed).toBe(false);
    expect(result.denialReason).toMatch(/owner-only/);
    expect(result.denialReason).toMatch(/no reporting\.\* permission key exists yet/);
  });

  it("denies a staff member holding a custom role — the delegated-manager case", () => {
    // The delegated-manager-shaped identity: staff + custom role, no
    // reporting grant. A custom role grants nothing for reporting in this
    // round, so the denial must hold exactly as for plain staff.
    const result = authorizeReportingCaller({
      isOwner: false,
      holdsCustomRole: true,
      reportingKeys: [],
    });
    expect(result.allowed).toBe(false);
    expect(result.denialReason).toMatch(/owner-only/);
  });

  it("denies a staff member holding wallet.view — it is not a reporting grant", () => {
    const result = authorizeReportingCaller({
      isOwner: false,
      holdsCustomRole: true,
      reportingKeys: ["wallet.view", "analytics.view", "bookings.view"],
    });
    expect(result.allowed).toBe(false);
  });
});

// ------------------------------------------------------------------ contract

describe("home reporting contract (source-level pins)", () => {
  it("is versioned and resolves the company via the owner resolver only", () => {
    expect(REPORTING_CONTRACT_VERSION).toBe("1.0.0");
    const source = read("src/lib/reporting.functions.ts");
    expect(source).toContain("requireSupabaseAuth");
    expect(source).toContain("resolveReportingCompanyId");
    expect(source).toContain('.in("role", ["owner"])');
    expect(source).toContain("workspace.reporting");
    expect(source).toContain("getHomeReporting");
    // The company is never taken from the client: the only input is an
    // optional reference date, and the resolver takes no company argument.
    expect(source).toContain("referenceDate: z");
    expect(source).not.toContain("companyId: z.string");
    expect(source).not.toContain("data.companyId");
    expect(source).toContain("never a client-supplied companyId");
  });

  it("states the status-now caveat and the revenue unavailability rule", () => {
    const source = read("src/lib/reporting.functions.ts");
    expect(source).toContain("STATUS_NOW_NOTE");
    expect(source).toContain("status-now of bookings scheduled then, not the status-then");
    expect(source).toContain("REVENUE_UNAVAILABLE_REASON");
    expect(source).toContain("NEVER a fabricated zero");
    expect(source).toContain("booking_id IS NOT NULL");
    expect(source).toContain("domain_addon");
    expect(source).toContain("companyDayBoundsForDate");
    expect(source).toContain("N x one-day bounds");
    // No now-minus-N-hours arithmetic anywhere in the implementation.
    expect(source).not.toContain("Date.now() -");
    expect(source).not.toContain("created_at.slice(0,10)");
  });

  it("reads bookings as status + scheduled_at only — no customer fields, no totals", () => {
    const source = read("src/lib/reporting.functions.ts");
    expect(source).toContain('select("status, scheduled_at", { count: "exact" })');
    expect(source).not.toContain("customer_name");
    expect(source).not.toContain("customer_email");
    expect(source).not.toContain("total_cents,");
    expect(source).not.toContain("sum(");
  });

  it("introduces no manager role, permission, or manager-gated code", () => {
    const source = read("src/lib/reporting.functions.ts");
    expect(source).not.toContain('role", ["manager"]');
    expect(source).not.toContain('"manager"');
    expect(source).not.toContain("'manager'");
    // The keys are named only in doc comments as a follow-up, never
    // minted or checked in code (no quoted key literal, no has_permission).
    expect(source).not.toContain('"reporting.bookings.view"');
    expect(source).not.toContain('"reporting.financial.view"');
    expect(source).not.toContain("'reporting.bookings.view'");
    expect(source).not.toContain("'reporting.financial.view'");
    expect(source).not.toContain('rpc("has_permission"');
    expect(source).not.toContain("rpc('has_permission'");
  });

  it("the handler authorizes through authorizeReportingCaller (O-R1)", () => {
    const source = read("src/lib/reporting.functions.ts");
    const handler = source.slice(source.indexOf("export const getHomeReporting"));
    expect(handler).toContain("authorizeReportingCaller({");
    expect(handler).toContain("isOwner: companyId !== null");
    expect(handler).toContain("authorization.denialReason");
    // The decision function is the gate: the denial message comes from
    // it, not from a hardcoded string in the handler.
    expect(handler).toContain("authorization.denialReason ?? REPORTING_DENIAL_MESSAGE");
  });

  it("registers its own rate-limit bucket", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");
    expect(buckets).toContain('"workspace.reporting"');
    const reporting = read("src/lib/reporting.functions.ts");
    expect(reporting).toContain('REPORTING_RATE_BUCKET = "workspace.reporting"');
    expect(reporting).toContain("checkWorkspaceBucket(request, REPORTING_RATE_BUCKET");
  });

  it("is registered for live calls via the booking-operations re-export", () => {
    const source = read("src/lib/booking-operations.functions.ts");
    expect(source).toContain("getHomeReporting");
    expect(source).toContain('} from "./reporting.functions";');
  });

  it("tightens the wallet ledger read path (RLS policy file + server guard)", () => {
    const migration = read("supabase/migrations/20261125053000_wallet_ledger_owner_only_read.sql");
    expect(migration).toContain('DROP POLICY IF EXISTS "members read ledger"');
    expect(migration).toContain('CREATE POLICY "owners read ledger"');
    expect(migration).toContain("owner_id = auth.uid()");
    expect(migration).toContain("super_admin");
    expect(migration).not.toContain("is_company_member");
    const payments = read("src/lib/payments.functions.ts");
    expect(payments).toContain("requireCompanyOwner");
    // The guard sits inside listWalletLedger, before the ledger read.
    const ledgerFn = payments.slice(payments.indexOf("export const listWalletLedger"));
    expect(ledgerFn).toContain("requireCompanyOwner");
    expect(ledgerFn.indexOf("requireCompanyOwner")).toBeLessThan(
      ledgerFn.indexOf('from("wallet_ledger")'),
    );
  });
});

describe("daily booking series", () => {
  it("keeps zero days and assigns starts to the company date across midnight", () => {
    const tz = "Asia/Dhaka";
    const { current7, previous7 } = buildReportingWindows(tz, "2026-11-25");
    const rows = [
      { status: "confirmed", scheduled_at: "2026-11-18T17:59:00Z" },
      { status: "pending", scheduled_at: "2026-11-18T18:00:00Z" },
      { status: "cancelled", scheduled_at: "2026-11-24T18:00:00Z" },
    ];
    const current = bucketBookings(rows, current7, tz);
    const previous = bucketBookings(rows, previous7, tz);
    expect(current.daily).toHaveLength(7);
    expect(current.daily[0]).toEqual({ date: "2026-11-19", total: 1 });
    expect(current.daily[1]).toEqual({ date: "2026-11-20", total: 0 });
    expect(current.daily[6]).toEqual({ date: "2026-11-25", total: 1 });
    expect(previous.daily[6]).toEqual({ date: "2026-11-18", total: 1 });
    expect(current.daily.reduce((sum, day) => sum + day.total, 0)).toBe(current.total);
  });
});

describe("booking demand from complete company-local days", () => {
  it("normalizes named weekday windows and includes cancellation as original demand", () => {
    const demand = buildBookingDemand(
      [
        { status: "confirmed", scheduled_at: "2026-11-16T03:00:00Z" },
        { status: "cancelled", scheduled_at: "2026-11-23T04:59:00Z" },
        { status: "no_show", scheduled_at: "2026-11-23T05:00:00Z" },
        { status: "pending", scheduled_at: "2026-11-23T02:59:00Z" },
        { status: "completed", scheduled_at: "2026-11-25T03:00:00Z" },
        { status: "confirmed", scheduled_at: "2026-10-27T03:00:00Z" },
      ],
      [{ start_time: "09:00", end_time: "17:00" }],
      "Asia/Dhaka",
      "2026-11-25",
    );
    expect(demand?.startDate).toBe("2026-10-28");
    expect(demand?.endDate).toBe("2026-11-24");
    expect(demand?.windows).toEqual([
      { start: 540, end: 660 },
      { start: 660, end: 780 },
      { start: 780, end: 900 },
      { start: 900, end: 1020 },
    ]);
    expect(demand?.weekdays.map((row) => row.sampleDays)).toEqual([4, 4, 4, 4, 4, 4, 4]);
    expect(demand?.weekdays[0]).toEqual({
      weekday: 1,
      sampleDays: 4,
      totals: [2, 1, 0, 0],
      bookingDays: [2, 1, 0, 0],
    });
    expect(demand?.outsideHours).toBe(1);
    expect(buildBookingDemand([], [], "Asia/Dhaka", "2026-11-25")).toBeNull();
  });
});

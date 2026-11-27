/**
 * Operator-scoped reschedule offered slots (WS10, 2026-11-28;
 * revised WS11, 2026-11-28).
 *
 * getRescheduleOfferedSlots must derive company / service / staff /
 * party size from the BOOKING (never from client input), and serve
 * exactly the instants the operator mutation would accept.
 *
 * WS11 revision: the booking context now comes from the SECURITY
 * DEFINER get_reschedule_booking_context, which enforces the
 * mutation's (member OR super_admin) AND bookings.edit gate inside
 * SQL — a delegated, non-assigned operator is served, and missing /
 * foreign / unauthorized are one indistinguishable BOOKING_NOT_FOUND
 * (the SQL-side matrix is proven in
 * tests/security/reschedule-offered-context.local.sql, RC-1..RC-5).
 * Slots come from reschedule_offered_slots_authoritative, the parity
 * set (primary offered set ∩ all-assignee arithmetic check), so a
 * multi-staff booking can no longer be offered an instant a
 * non-primary assignee cannot serve (SE-7 revised).
 * Hand-written fakes, no mocks, no live database.
 */
import { describe, expect, it } from "vitest";
import {
  rescheduleOfferedSlotsInputSchema,
  resolveRescheduleOfferedSlots,
} from "@/lib/bookings.functions";

const COMPANY = "11111111-1111-4111-8111-111111111111";
const OTHER_COMPANY = "22222222-2222-4222-8222-222222222222";
const SERVICE = "33333333-3333-4333-8333-333333333333";
const STAFF_A = "44444444-4444-4444-8444-444444444444";
const STAFF_B = "55555555-5555-4555-8555-555555555555";
const BOOKING = "66666666-6666-4666-8666-666666666666";
const OPERATOR = "77777777-7777-4777-8777-777777777777";
const DATE = "2026-12-05";

type Row = Record<string, unknown>;

/** The definer's return shape: seven internal fields, nothing else. */
function makeContext(overrides: Row = {}): Row {
  return {
    company_id: COMPANY,
    service_id: SERVICE,
    staff_id: STAFF_A,
    assigned_staff_ids: [STAFF_A],
    party_size: 2,
    status: "confirmed",
    service_is_event: false,
    ...overrides,
  };
}

function makeFake(opts: {
  /** Rows the context definer returns; [] = not found / unauthorized. */
  contextRows?: Row[] | null;
  contextError?: unknown;
  slotRows?: { start_at: string }[];
  slotsError?: unknown;
}) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const tableReads: string[] = [];
  const supabase = {
    rpcCalls,
    tableReads,
    from(table: string) {
      tableReads.push(table);
      throw new Error(`direct table read of ${table} is not part of this contract`);
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      switch (fn) {
        case "get_reschedule_booking_context":
          return { data: opts.contextRows ?? [], error: opts.contextError ?? null };
        case "reschedule_offered_slots_authoritative":
          return { data: opts.slotRows ?? [], error: opts.slotsError ?? null };
        default:
          throw new Error(`unexpected rpc ${fn}`);
      }
    },
  };
  return supabase;
}

const SLOT_ROWS = [{ start_at: "2026-12-05T14:00:00.000Z" }, { start_at: "2026-12-05T14:15:00.000Z" }];

function slotsCalls(fake: ReturnType<typeof makeFake>) {
  return fake.rpcCalls.filter((c) => c.fn === "reschedule_offered_slots_authoritative");
}

describe("rescheduleOfferedSlotsInputSchema", () => {
  it("accepts exactly { bookingId, date }", () => {
    expect(rescheduleOfferedSlotsInputSchema.parse({ bookingId: BOOKING, date: DATE })).toEqual({
      bookingId: BOOKING,
      date: DATE,
    });
  });

  it("rejects client-supplied company/service/staff/party-size overrides", () => {
    for (const extra of [
      { companyId: OTHER_COMPANY },
      { serviceId: SERVICE },
      { staffId: STAFF_B },
      { partySize: 9 },
      { excludeBookingId: BOOKING },
    ]) {
      expect(() =>
        rescheduleOfferedSlotsInputSchema.parse({ bookingId: BOOKING, date: DATE, ...extra }),
      ).toThrow();
    }
  });
});

describe("resolveRescheduleOfferedSlots — derivation", () => {
  it("derives everything from the definer context and excludes the booking itself", async () => {
    const fake = makeFake({ contextRows: [makeContext()], slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: true, slots: SLOT_ROWS.map((r) => r.start_at) });
    expect(fake.rpcCalls[0]).toEqual({
      fn: "get_reschedule_booking_context",
      args: { _booking_id: BOOKING },
    });
    const calls = slotsCalls(fake);
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toEqual({
      _company_id: COMPANY,
      _service_id: SERVICE,
      _primary_staff_id: STAFF_A,
      _assigned_staff_ids: [STAFF_A],
      _local_date: DATE,
      _party_size: 2,
      _exclude_booking_id: BOOKING,
    });
    // No direct table reads anywhere in the path.
    expect(fake.tableReads).toHaveLength(0);
  });

  it("passes the company-local date through unchanged (DST fall-back date)", async () => {
    const fake = makeFake({ contextRows: [makeContext()], slotRows: [] });
    await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: "2026-11-01" });
    expect(slotsCalls(fake)[0].args._local_date).toBe("2026-11-01");
  });

  it("hands the FULL assignee list to the parity evaluator for multi-staff bookings", async () => {
    const fake = makeFake({
      contextRows: [makeContext({ assigned_staff_ids: [STAFF_A, STAFF_B], party_size: 1 })],
      slotRows: SLOT_ROWS,
    });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res.supported).toBe(true);
    expect(slotsCalls(fake)[0].args._primary_staff_id).toBe(STAFF_A);
    expect(slotsCalls(fake)[0].args._assigned_staff_ids).toEqual([STAFF_A, STAFF_B]);
  });
});

describe("resolveRescheduleOfferedSlots — authorization outcomes", () => {
  it("serves a delegated non-assigned operator the definer authorized", async () => {
    // The definer is the authority: when it returns a context row,
    // the caller passed (member OR super_admin) AND bookings.edit in
    // the booking's company — including a delegate who could not
    // raw-read the booking through RLS (RC-1/RC-2 prove the SQL).
    const fake = makeFake({ contextRows: [makeContext()], slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: true, slots: SLOT_ROWS.map((r) => r.start_at) });
  });

  it("answers BOOKING_NOT_FOUND when the definer returns nothing — missing, foreign, member without bookings.edit and non-member are indistinguishable", async () => {
    const fake = makeFake({ contextRows: [] });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_NOT_FOUND");
    expect(slotsCalls(fake)).toHaveLength(0);
  });

  it("fails closed when the context lookup errors", async () => {
    const fake = makeFake({ contextError: { message: "boom", code: "XX000" } });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_UNAVAILABLE");
    expect(slotsCalls(fake)).toHaveLength(0);
  });
});

describe("resolveRescheduleOfferedSlots — unsupported shapes", () => {
  it("returns booking_not_reschedulable for cancelled and completed bookings", async () => {
    for (const status of ["cancelled", "completed", "no_show"]) {
      const fake = makeFake({ contextRows: [makeContext({ status })] });
      const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
      expect(res).toEqual({ supported: false, reason: "booking_not_reschedulable" });
      expect(slotsCalls(fake)).toHaveLength(0);
    }
  });

  it("returns event_booking for event services", async () => {
    const fake = makeFake({ contextRows: [makeContext({ service_is_event: true })] });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: false, reason: "event_booking" });
    expect(slotsCalls(fake)).toHaveLength(0);
  });

  it("returns no_primary_staff when the booking has no primary staff member", async () => {
    const fake = makeFake({
      contextRows: [makeContext({ staff_id: null, assigned_staff_ids: [STAFF_B] })],
    });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: false, reason: "no_primary_staff" });
    expect(slotsCalls(fake)).toHaveLength(0);
  });
});

describe("resolveRescheduleOfferedSlots — payload hygiene and failure behavior", () => {
  it("returns offered timestamps only — no ids, no booking internals, no PII", async () => {
    const fake = makeFake({ contextRows: [makeContext()], slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(Object.keys(res).sort()).toEqual(["slots", "supported"]);
    const json = JSON.stringify(res);
    for (const forbidden of [COMPANY, SERVICE, STAFF_A, BOOKING, "customer", "management_token"]) {
      expect(json).not.toContain(forbidden);
    }
    if (res.supported) {
      for (const slot of res.slots) {
        expect(Number.isNaN(Date.parse(slot))).toBe(false);
      }
    }
  });

  it("fails closed when the evaluator errors — no fallback, no guessed slots", async () => {
    const fake = makeFake({
      contextRows: [makeContext()],
      slotsError: { message: "boom", code: "XX000" },
    });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_UNAVAILABLE");
    expect(slotsCalls(fake)).toHaveLength(1);
  });
});

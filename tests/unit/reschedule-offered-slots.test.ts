/**
 * Operator-scoped reschedule offered slots (WS10, 2026-11-28;
 * revised WS11, 2026-11-28; revised WS12, 2026-11-28).
 *
 * getRescheduleOfferedSlots must derive company / service / staff /
 * party size from the BOOKING (never from client input), and serve
 * exactly the instants the operator mutation would accept.
 *
 * WS12 revision: the endpoint is now a thin mapping layer over ONE
 * protected RPC, get_reschedule_offered_slots_for_operator
 * (migration 20261128110000). WS11 composed a gated context lookup
 * (get_reschedule_booking_context) with an arbitrary-parameter
 * parity helper (reschedule_offered_slots_authoritative) from
 * TypeScript — but the helper was itself EXECUTE-granted to
 * authenticated, so any authenticated caller could bypass the
 * lookup and probe any tenant's availability directly through
 * PostgREST. Authorization, derivation and the parity computation
 * now all live inside the definer; the helpers are revoked from
 * every client role and the context function is dropped. What is
 * left to test here is the mapping: strict input schema, the
 * single-RPC call shape, NULL → BOOKING_NOT_FOUND, typed reasons,
 * fail-closed errors, and timestamps-only payloads. The SQL-side
 * actor matrix is proven in
 * tests/security/reschedule-offered-context.local.sql (RC-1..RC-12).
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

const SLOT_STRINGS = ["2026-12-05T14:00:00.000Z", "2026-12-05T14:15:00.000Z"];

function makeFake(opts: {
  /** The protected RPC's jsonb answer; null = not found / unauthorized. */
  rpcData?: unknown;
  rpcError?: unknown;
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
      if (fn !== "get_reschedule_offered_slots_for_operator") {
        throw new Error(`unexpected rpc ${fn}`);
      }
      return { data: opts.rpcData ?? null, error: opts.rpcError ?? null };
    },
  };
  return supabase;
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

describe("resolveRescheduleOfferedSlots — single protected RPC", () => {
  it("maps a supported payload and makes exactly one RPC call with booking id + date only", async () => {
    const fake = makeFake({ rpcData: { supported: true, slots: SLOT_STRINGS } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: DATE,
    });
    expect(res).toEqual({ supported: true, slots: SLOT_STRINGS });
    expect(fake.rpcCalls).toEqual([
      {
        fn: "get_reschedule_offered_slots_for_operator",
        args: { _booking_id: BOOKING, _local_date: DATE },
      },
    ]);
    // No direct table reads anywhere in the path.
    expect(fake.tableReads).toHaveLength(0);
  });

  it("passes the company-local date through unchanged (DST fall-back date)", async () => {
    const fake = makeFake({ rpcData: { supported: true, slots: [] } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: "2026-11-01",
    });
    expect(res).toEqual({ supported: true, slots: [] });
    expect(fake.rpcCalls[0].args._local_date).toBe("2026-11-01");
  });

  it("sends no derivation parameters — company/service/staff/assignees are derived inside SQL, even for multi-staff bookings", async () => {
    const fake = makeFake({ rpcData: { supported: true, slots: SLOT_STRINGS } });
    await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(Object.keys(fake.rpcCalls[0].args).sort()).toEqual(["_booking_id", "_local_date"]);
  });
});

describe("resolveRescheduleOfferedSlots — authorization outcomes", () => {
  it("serves the payload the definer authorized — including a delegated non-assigned operator (the SQL gate is proven in RC-1..RC-5)", async () => {
    const fake = makeFake({ rpcData: { supported: true, slots: SLOT_STRINGS } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: DATE,
    });
    expect(res).toEqual({ supported: true, slots: SLOT_STRINGS });
  });

  it("answers BOOKING_NOT_FOUND when the definer returns NULL — missing, foreign, member without bookings.edit and non-member are indistinguishable", async () => {
    const fake = makeFake({ rpcData: null });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_NOT_FOUND");
    expect(fake.rpcCalls).toHaveLength(1);
  });

  it("fails closed when the protected RPC errors", async () => {
    const fake = makeFake({ rpcError: { message: "boom", code: "XX000" } });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_UNAVAILABLE");
  });
});

describe("resolveRescheduleOfferedSlots — unsupported shapes", () => {
  it("passes through the definer's booking_not_reschedulable reason", async () => {
    const fake = makeFake({ rpcData: { supported: false, reason: "booking_not_reschedulable" } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: DATE,
    });
    expect(res).toEqual({ supported: false, reason: "booking_not_reschedulable" });
  });

  it("passes through the definer's event_booking reason", async () => {
    const fake = makeFake({ rpcData: { supported: false, reason: "event_booking" } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: DATE,
    });
    expect(res).toEqual({ supported: false, reason: "event_booking" });
  });

  it("passes through the definer's no_primary_staff reason", async () => {
    const fake = makeFake({ rpcData: { supported: false, reason: "no_primary_staff" } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: DATE,
    });
    expect(res).toEqual({ supported: false, reason: "no_primary_staff" });
  });
});

describe("resolveRescheduleOfferedSlots — payload hygiene and failure behavior", () => {
  it("returns offered timestamps only — no ids, no booking internals, no PII", async () => {
    const fake = makeFake({ rpcData: { supported: true, slots: SLOT_STRINGS } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, {
      bookingId: BOOKING,
      date: DATE,
    });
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

  it("fails closed on a payload outside the contract — no guessed slots, no invented reason", async () => {
    for (const rpcData of [
      { supported: true }, // slots missing
      { supported: false, reason: "some_future_reason" }, // unknown reason
      { slots: SLOT_STRINGS }, // supported flag missing
    ]) {
      const fake = makeFake({ rpcData });
      await expect(
        resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
      ).rejects.toThrow("BOOKING_SLOTS_UNAVAILABLE");
    }
  });
});

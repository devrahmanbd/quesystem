/**
 * Operator-scoped reschedule offered slots (WS10, 2026-11-28).
 *
 * getRescheduleOfferedSlots must derive company / service / staff /
 * party size from the BOOKING (never from client input), enforce the
 * same (member OR super_admin) AND bookings.edit pair the operator
 * reschedule RPC enforces, call the exclusion-aware evaluator with
 * the booking itself excluded, and return offered timestamps only.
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

function makeBooking(overrides: Row = {}): Row {
  return {
    id: BOOKING,
    company_id: COMPANY,
    service_id: SERVICE,
    staff_id: STAFF_A,
    assigned_staff_ids: [STAFF_A],
    party_size: 2,
    status: "confirmed",
    // PII that a real bookings row carries — the endpoint must never
    // let any of it reach the result.
    customer_name: "Pat Example",
    customer_email: "pat@example.com",
    customer_phone: "+1 416 555 0100",
    management_token: "88888888-8888-4888-8888-888888888888",
    ...overrides,
  };
}

function makeFake(opts: {
  booking?: Row | null;
  service?: Row | null;
  isSuperAdmin?: boolean;
  isMember?: boolean;
  permitted?: boolean;
  slotRows?: { start_at: string; end_at: string; schedule_version: number | null }[];
  slotsError?: unknown;
}) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const selects: { table: string; cols: string }[] = [];
  const supabase = {
    rpcCalls,
    selects,
    from(table: string) {
      return {
        select: (cols: string) => {
          selects.push({ table, cols });
          return {
            eq: () => ({
              maybeSingle: async () => ({
                data: table === "bookings" ? (opts.booking ?? null) : (opts.service ?? null),
                error: null,
              }),
            }),
          };
        },
      };
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      switch (fn) {
        case "has_role":
          return { data: opts.isSuperAdmin ?? false, error: null };
        case "is_company_member":
          return { data: opts.isMember ?? true, error: null };
        case "has_permission":
          return { data: opts.permitted ?? true, error: null };
        case "availability_slots_authoritative_excluding":
          return { data: opts.slotRows ?? [], error: opts.slotsError ?? null };
        default:
          throw new Error(`unexpected rpc ${fn}`);
      }
    },
  };
  return supabase;
}

const SLOT_ROWS = [
  { start_at: "2026-12-05T14:00:00.000Z", end_at: "2026-12-05T14:30:00.000Z", schedule_version: 7 },
  { start_at: "2026-12-05T14:15:00.000Z", end_at: "2026-12-05T14:45:00.000Z", schedule_version: 7 },
];

function availabilityCalls(fake: ReturnType<typeof makeFake>) {
  return fake.rpcCalls.filter((c) => c.fn === "availability_slots_authoritative_excluding");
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
  it("derives company/service/staff/party from the booking and excludes the booking itself", async () => {
    const fake = makeFake({ booking: makeBooking(), slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: true, slots: SLOT_ROWS.map((r) => r.start_at) });
    const calls = availabilityCalls(fake);
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toEqual({
      _company_id: COMPANY,
      _service_id: SERVICE,
      _staff_id: STAFF_A,
      _local_date: DATE,
      _party_size: 2,
      _exclude_booking_id: BOOKING,
    });
  });

  it("passes the company-local date through unchanged (DST fall-back date)", async () => {
    const fake = makeFake({ booking: makeBooking(), slotRows: [] });
    await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: "2026-11-01" });
    expect(availabilityCalls(fake)[0].args._local_date).toBe("2026-11-01");
  });

  it("defaults a null party size to 1 and uses the primary staff member for multi-staff bookings", async () => {
    const fake = makeFake({
      booking: makeBooking({ assigned_staff_ids: [STAFF_A, STAFF_B], party_size: null }),
      slotRows: SLOT_ROWS,
    });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res.supported).toBe(true);
    expect(availabilityCalls(fake)[0].args._staff_id).toBe(STAFF_A);
    expect(availabilityCalls(fake)[0].args._party_size).toBe(1);
  });

  it("reads the booking through an internal-only projection with no customer columns", async () => {
    const fake = makeFake({ booking: makeBooking(), slotRows: SLOT_ROWS });
    await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    const bookingSelect = fake.selects.find((s) => s.table === "bookings");
    expect(bookingSelect).toBeDefined();
    expect(bookingSelect!.cols).not.toContain("customer");
    expect(bookingSelect!.cols).not.toContain("management_token");
    expect(bookingSelect!.cols).not.toContain("*");
  });
});

describe("resolveRescheduleOfferedSlots — authorization", () => {
  it("allows a delegated staff operator who is a member with bookings.edit", async () => {
    const fake = makeFake({ booking: makeBooking(), isSuperAdmin: false, isMember: true, permitted: true, slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res.supported).toBe(true);
    const perm = fake.rpcCalls.find((c) => c.fn === "has_permission");
    expect(perm?.args).toEqual({ _user_id: OPERATOR, _permission: "bookings.edit", _company_id: COMPANY });
  });

  it("denies a member without bookings.edit and never queries the evaluator", async () => {
    const fake = makeFake({ booking: makeBooking(), isMember: true, permitted: false });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_FORBIDDEN");
    expect(availabilityCalls(fake)).toHaveLength(0);
  });

  it("treats a booking the caller cannot see as not found (cross-tenant, no enumeration)", async () => {
    const fake = makeFake({ booking: null });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_NOT_FOUND");
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("denies a visible booking to a non-member before any permission or slot work", async () => {
    const fake = makeFake({ booking: makeBooking(), isMember: false, permitted: true });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_FORBIDDEN");
    expect(fake.rpcCalls.map((c) => c.fn)).toEqual(["has_role", "is_company_member"]);
  });

  it("lets a super admin skip membership but still requires bookings.edit", async () => {
    const denied = makeFake({ booking: makeBooking(), isSuperAdmin: true, permitted: false });
    await expect(
      resolveRescheduleOfferedSlots(denied, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_FORBIDDEN");
    expect(denied.rpcCalls.map((c) => c.fn)).not.toContain("is_company_member");

    const allowed = makeFake({ booking: makeBooking(), isSuperAdmin: true, permitted: true, slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(allowed, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res.supported).toBe(true);
  });
});

describe("resolveRescheduleOfferedSlots — unsupported shapes", () => {
  it("returns booking_not_reschedulable for cancelled and completed bookings", async () => {
    for (const status of ["cancelled", "completed", "no_show"]) {
      const fake = makeFake({ booking: makeBooking({ status }) });
      const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
      expect(res).toEqual({ supported: false, reason: "booking_not_reschedulable" });
      expect(availabilityCalls(fake)).toHaveLength(0);
    }
  });

  it("returns event_booking for event services", async () => {
    const fake = makeFake({ booking: makeBooking(), service: { id: SERVICE, is_event: true } });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: false, reason: "event_booking" });
    expect(availabilityCalls(fake)).toHaveLength(0);
  });

  it("returns no_primary_staff when the booking has no primary staff member", async () => {
    const fake = makeFake({
      booking: makeBooking({ staff_id: null, assigned_staff_ids: [STAFF_B] }),
      service: { id: SERVICE, is_event: false },
    });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(res).toEqual({ supported: false, reason: "no_primary_staff" });
    expect(availabilityCalls(fake)).toHaveLength(0);
  });
});

describe("resolveRescheduleOfferedSlots — payload hygiene and failure behavior", () => {
  it("returns offered timestamps only — no PII, no booking internals, no staff/service ids", async () => {
    const fake = makeFake({ booking: makeBooking(), slotRows: SLOT_ROWS });
    const res = await resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE });
    expect(Object.keys(res).sort()).toEqual(["slots", "supported"]);
    const json = JSON.stringify(res);
    for (const forbidden of [
      "Pat Example",
      "pat@example.com",
      "416 555",
      "management_token",
      "88888888",
      COMPANY,
      SERVICE,
      STAFF_A,
      BOOKING,
    ]) {
      expect(json).not.toContain(forbidden);
    }
    if (res.supported) {
      for (const slot of res.slots) {
        expect(Number.isNaN(Date.parse(slot))).toBe(false);
      }
    }
  });

  it("fails closed when the evaluator errors — no fallback, no guessed slots", async () => {
    const fake = makeFake({ booking: makeBooking(), slotsError: { message: "boom", code: "XX000" } });
    await expect(
      resolveRescheduleOfferedSlots(fake, OPERATOR, { bookingId: BOOKING, date: DATE }),
    ).rejects.toThrow("BOOKING_SLOTS_UNAVAILABLE");
    expect(availabilityCalls(fake)).toHaveLength(1);
  });
});

/**
 * TODO 8.1: check_availability_slots must return only slots from the
 * authoritative evaluator — never guessed times — and fail closed on
 * invalid input or evaluator errors. Hand-written fakes, no mocks.
 */
import { describe, expect, it } from "vitest";
import { executeActionTool, isUuid } from "../../src/lib/ai/action-tools.server";

const COMPANY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SERVICE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const STAFF_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const STAFF_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

type RpcRow = { start_at: string; end_at: string; schedule_version: number | null };
type RpcResult = { data: RpcRow[] | null; error: unknown };

function makeFake(opts: {
  staffRows?: { id: string; display_name: string | null }[];
  staffError?: unknown;
  rpcImpl?: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;
}) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const fromCalls: string[] = [];
  const supabase = {
    rpcCalls,
    fromCalls,
    from(table: string) {
      fromCalls.push(table);
      return {
        select: () => ({
          eq: () => ({
            order: async () => ({ data: opts.staffRows ?? [], error: opts.staffError ?? null }),
          }),
        }),
      };
    },
    rpc: async (fn: string, args: Record<string, unknown>): Promise<RpcResult> => {
      rpcCalls.push({ fn, args });
      if (opts.rpcImpl) return opts.rpcImpl(fn, args);
      return { data: [], error: null };
    },
  };
  return supabase;
}

describe("isUuid", () => {
  it("accepts canonical UUIDs and rejects anything else", () => {
    expect(isUuid(COMPANY)).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isUuid(42)).toBe(false);
    expect(isUuid("aaaaaaaa-aaaa-4aaa-8aaa")).toBe(false);
  });
});

describe("check_availability_slots", () => {
  it("queries the authoritative evaluator with exact args for a named staff member", async () => {
    const fake = makeFake({
      rpcImpl: async () => ({
        data: [
          {
            start_at: "2026-11-24T14:00:00.000Z",
            end_at: "2026-11-24T14:45:00.000Z",
            schedule_version: 3,
          },
          {
            start_at: "2026-11-24T15:00:00.000Z",
            end_at: "2026-11-24T15:45:00.000Z",
            schedule_version: 3,
          },
        ],
        error: null,
      }),
    });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, staff_id: STAFF_A, date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(true);
    expect(fake.rpcCalls).toHaveLength(1);
    expect(fake.rpcCalls[0]).toEqual({
      fn: "availability_slots_authoritative",
      args: {
        _company_id: COMPANY,
        _service_id: SERVICE,
        _staff_id: STAFF_A,
        _local_date: "2026-11-24",
        _party_size: 1,
        // Location scope (20261215120000): unscoped agent query.
        _location_id: null,
      },
    });
    expect(fake.fromCalls).toHaveLength(0);
    expect(res.result.available_slots).toEqual([
      "2026-11-24T14:00:00.000Z",
      "2026-11-24T15:00:00.000Z",
    ]);
    expect(res.result.slots_by_staff).toEqual([
      {
        staff_id: STAFF_A,
        staff_name: null,
        slots: ["2026-11-24T14:00:00.000Z", "2026-11-24T15:00:00.000Z"],
        schedule_version: 3,
      },
    ]);
    expect(JSON.stringify(res.result)).not.toContain("AM");
  });

  it("checks every staff member when none is named and merges slots with attribution", async () => {
    const fake = makeFake({
      staffRows: [
        { id: STAFF_A, display_name: "Ana" },
        { id: STAFF_B, display_name: "Ben" },
      ],
      rpcImpl: async (_fn, args) =>
        args._staff_id === STAFF_A
          ? {
              data: [
                {
                  start_at: "2026-11-24T14:00:00.000Z",
                  end_at: "2026-11-24T14:45:00.000Z",
                  schedule_version: 3,
                },
              ],
              error: null,
            }
          : {
              data: [
                {
                  start_at: "2026-11-24T14:00:00.000Z",
                  end_at: "2026-11-24T14:45:00.000Z",
                  schedule_version: 3,
                },
                {
                  start_at: "2026-11-24T16:00:00.000Z",
                  end_at: "2026-11-24T16:45:00.000Z",
                  schedule_version: 3,
                },
              ],
              error: null,
            },
    });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(true);
    expect(fake.fromCalls).toEqual(["staff_members"]);
    expect(fake.rpcCalls).toHaveLength(2);
    expect(res.result.available_slots).toEqual([
      "2026-11-24T14:00:00.000Z",
      "2026-11-24T16:00:00.000Z",
    ]);
    expect(res.result.slots_by_staff.map((s: Record<string, unknown>) => s.staff_name)).toEqual([
      "Ana",
      "Ben",
    ]);
    expect(res.result.staff_id).toBeNull();
  });

  it("fails closed without a database call when service_id is missing or malformed", async () => {
    for (const args of [{ date: "2026-11-24" }, { service_id: "haircut", date: "2026-11-24" }]) {
      const fake = makeFake({});
      const res = await executeActionTool("check_availability_slots", args, {
        companyId: COMPANY,
        sessionId: "s1",
        supabase: fake,
      });
      expect(res.success).toBe(false);
      expect(res.error).toContain("service_id");
      expect(fake.rpcCalls).toHaveLength(0);
      expect(fake.fromCalls).toHaveLength(0);
    }
  });

  it("fails closed without a database call on a bad date", async () => {
    for (const date of ["2026-02-30", "15/09/2026", "tomorrow", ""]) {
      const fake = makeFake({});
      const res = await executeActionTool(
        "check_availability_slots",
        { service_id: SERVICE, date },
        { companyId: COMPANY, sessionId: "s1", supabase: fake },
      );
      expect(res.success).toBe(false);
      expect(res.error).toContain("YYYY-MM-DD");
      expect(fake.rpcCalls).toHaveLength(0);
    }
  });

  it("fails closed on a malformed staff_id and on out-of-range party_size", async () => {
    const fake = makeFake({});
    const badStaff = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, staff_id: "ana", date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(badStaff.success).toBe(false);
    expect(badStaff.error).toContain("staff_id");
    for (const party_size of [0, 51, 2.5, "3"]) {
      const res = await executeActionTool(
        "check_availability_slots",
        { service_id: SERVICE, staff_id: STAFF_A, date: "2026-11-24", party_size },
        { companyId: COMPANY, sessionId: "s1", supabase: fake },
      );
      expect(res.success).toBe(false);
      expect(res.error).toContain("party_size");
    }
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("passes a valid party_size through to the evaluator", async () => {
    const fake = makeFake({ rpcImpl: async () => ({ data: [], error: null }) });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, staff_id: STAFF_A, date: "2026-11-24", party_size: 3 },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(true);
    expect(fake.rpcCalls[0].args._party_size).toBe(3);
  });

  it("fails closed when the evaluator errors — no guessed slots", async () => {
    const fake = makeFake({
      rpcImpl: async () => ({ data: null, error: new Error("evaluator exploded") }),
    });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, staff_id: STAFF_A, date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(false);
    expect(res.result).toBeNull();
    expect(res.error).toBe("evaluator exploded");
  });

  it("returns empty slots honestly when the evaluator returns none", async () => {
    const fake = makeFake({ rpcImpl: async () => ({ data: [], error: null }) });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, staff_id: STAFF_A, date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(true);
    expect(res.result.available_slots).toEqual([]);
    expect(res.result.schedule_version).toBeNull();
  });

  it("returns empty slots with no evaluator call when no staff are configured", async () => {
    const fake = makeFake({ staffRows: [] });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(true);
    expect(res.result.available_slots).toEqual([]);
    expect(res.result.slots_by_staff).toEqual([]);
    expect(fake.rpcCalls).toHaveLength(0);
    expect(res.result.message).toContain("No staff members");
  });

  it("fails closed when the staff roster read errors", async () => {
    const fake = makeFake({ staffError: new Error("roster down") });
    const res = await executeActionTool(
      "check_availability_slots",
      { service_id: SERVICE, date: "2026-11-24" },
      { companyId: COMPANY, sessionId: "s1", supabase: fake },
    );
    expect(res.success).toBe(false);
    expect(res.error).toBe("roster down");
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

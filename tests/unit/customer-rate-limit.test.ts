/**
 * WS17 — customer bind/unbind rate limit rerouted to the admin client.
 *
 * The defect (WS13 §4): bindCustomerAccount / unbindCustomerAccount
 * called `check_rate_limit` through the caller's AUTHENTICATED user
 * client, but the RPC grants EXECUTE to service_role only — every call
 * failed permission-denied, the error was never inspected, and the
 * limit was silently unenforced (fail-open).
 *
 * These tests prove:
 *  (i)   the RPC is wired through the service-role admin client
 *        (supabaseAdmin), never the user client (context.supabase);
 *  (ii)  a limit denial blocks both bind and unbind (the 11th call in
 *        the window is denied, with the original messages);
 *  (iii) an RPC failure fails CLOSED (denied, never allowed);
 *  (iv)  the rate-limit key derives from the session identity
 *        (userId) + ip — `${userId}|${ip}` — built inside the
 *        evaluator, with bucket/limit/window preserved exactly.
 *
 * evaluateCustomerRateLimit is driven with a fake RPC implementing the
 * real check_rate_limit semantics (epoch-aligned fixed windows), the
 * same technique as tests/unit/auth-rate-limit.test.ts.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  evaluateCustomerRateLimit,
  CUSTOMER_BIND_RATE_LIMIT,
  CUSTOMER_UNBIND_RATE_LIMIT,
} from "../../src/lib/customer.functions";

const source = readFileSync(join(process.cwd(), "src/lib/customer.functions.ts"), "utf8");

let nowMs = 1_700_000_000_000;
const hits = new Map<string, number>();
const calls: { bucket: string; key: string; limit: number; windowSeconds: number }[] = [];

function fakeRpc(bucket: string, key: string, limit: number, windowSeconds: number) {
  calls.push({ bucket, key, limit, windowSeconds });
  const ws = Math.floor(Math.floor(nowMs / 1000) / windowSeconds);
  const k = `${bucket}|${key}|${ws}`;
  const n = (hits.get(k) ?? 0) + 1;
  hits.set(k, n);
  return Promise.resolve(n <= limit);
}

function reset() {
  hits.clear();
  calls.length = 0;
  nowMs = 1_700_000_000_000;
}

describe("WS17 (i) — the RPC runs through the admin client, not the user client", () => {
  it("customer.functions.ts never calls check_rate_limit via context.supabase", () => {
    expect(source).not.toContain('context.supabase.rpc("check_rate_limit"');
  });

  it("the enforcement wiring calls check_rate_limit via supabaseAdmin", () => {
    expect(source).toContain('supabaseAdmin.rpc("check_rate_limit"');
    const enforce = source.slice(
      source.indexOf("async function enforceCustomerRateLimit"),
      source.indexOf("export const listMyCustomerBookings"),
    );
    expect(enforce).toContain("supabaseAdmin");
    expect(enforce).not.toContain("context.supabase");
  });

  it("both handlers enforce through the shared fail-closed enforcer", () => {
    expect(source).toContain(
      "await enforceCustomerRateLimit(CUSTOMER_BIND_RATE_LIMIT, context.userId);",
    );
    expect(source).toContain(
      "await enforceCustomerRateLimit(CUSTOMER_UNBIND_RATE_LIMIT, context.userId);",
    );
  });

  it("RPC errors are inspected and rethrown into the fail-closed decision", () => {
    const enforce = source.slice(
      source.indexOf("async function enforceCustomerRateLimit"),
      source.indexOf("export const listMyCustomerBookings"),
    );
    expect(enforce).toContain("if (error)");
    expect(enforce).toContain("throw error");
  });
});

describe("WS17 (ii) — a limit denial blocks bind and unbind", () => {
  it("bind: 10 admitted per hour, the 11th denied with the original message", async () => {
    reset();
    const opts = {
      config: CUSTOMER_BIND_RATE_LIMIT,
      userId: "user-1",
      ip: "203.0.113.7",
      rpc: fakeRpc,
    };
    for (let i = 0; i < 10; i++) {
      expect((await evaluateCustomerRateLimit(opts)).allowed).toBe(true);
    }
    const denied = await evaluateCustomerRateLimit(opts);
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) {
      expect(denied.message).toBe("Too many sign-up attempts. Please wait.");
    }
  });

  it("unbind: 10 admitted per hour, the 11th denied with the original message", async () => {
    reset();
    const opts = {
      config: CUSTOMER_UNBIND_RATE_LIMIT,
      userId: "user-1",
      ip: "203.0.113.7",
      rpc: fakeRpc,
    };
    for (let i = 0; i < 10; i++) {
      expect((await evaluateCustomerRateLimit(opts)).allowed).toBe(true);
    }
    const denied = await evaluateCustomerRateLimit(opts);
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) {
      expect(denied.message).toBe("Too many unbind attempts. Please wait.");
    }
  });

  it("bind and unbind buckets are independent", async () => {
    reset();
    const bind = {
      config: CUSTOMER_BIND_RATE_LIMIT,
      userId: "user-1",
      ip: "203.0.113.7",
      rpc: fakeRpc,
    };
    for (let i = 0; i < 10; i++) await evaluateCustomerRateLimit(bind);
    expect((await evaluateCustomerRateLimit(bind)).allowed).toBe(false);
    const unbind = { ...bind, config: CUSTOMER_UNBIND_RATE_LIMIT };
    expect((await evaluateCustomerRateLimit(unbind)).allowed).toBe(true);
  });
});

describe("WS17 (iii) — RPC failure fails closed", () => {
  it("a throwing RPC denies bind and unbind (never allows)", async () => {
    const failingRpc = () =>
      Promise.reject(new Error("permission denied for function check_rate_limit"));
    for (const config of [CUSTOMER_BIND_RATE_LIMIT, CUSTOMER_UNBIND_RATE_LIMIT]) {
      const decision = await evaluateCustomerRateLimit({
        config,
        userId: "user-1",
        ip: "203.0.113.7",
        rpc: failingRpc,
      });
      expect(decision.allowed).toBe(false);
      if (!decision.allowed) {
        expect(decision.message).toContain("Rate limit check unavailable");
      }
    }
  });
});

describe("WS17 (iv) — keys derive from the session identity; buckets/limits preserved", () => {
  it("bucket names, limits and windows are exactly the pre-fix values", () => {
    expect(CUSTOMER_BIND_RATE_LIMIT.bucket).toBe("customer_signup");
    expect(CUSTOMER_BIND_RATE_LIMIT.limit).toBe(10);
    expect(CUSTOMER_BIND_RATE_LIMIT.windowSeconds).toBe(3600);
    expect(CUSTOMER_UNBIND_RATE_LIMIT.bucket).toBe("customer_unbind");
    expect(CUSTOMER_UNBIND_RATE_LIMIT.limit).toBe(10);
    expect(CUSTOMER_UNBIND_RATE_LIMIT.windowSeconds).toBe(3600);
  });

  it("the RPC receives key `${userId}|${ip}` built from the session userId", async () => {
    reset();
    await evaluateCustomerRateLimit({
      config: CUSTOMER_BIND_RATE_LIMIT,
      userId: "session-user-42",
      ip: "198.51.100.9",
      rpc: fakeRpc,
    });
    expect(calls).toEqual([
      {
        bucket: "customer_signup",
        key: "session-user-42|198.51.100.9",
        limit: 10,
        windowSeconds: 3600,
      },
    ]);
  });

  it("a different session user gets an independent budget (key is identity-bound)", async () => {
    reset();
    const base = { config: CUSTOMER_BIND_RATE_LIMIT, ip: "203.0.113.7", rpc: fakeRpc };
    for (let i = 0; i < 10; i++) {
      expect((await evaluateCustomerRateLimit({ ...base, userId: "user-a" })).allowed).toBe(true);
    }
    expect((await evaluateCustomerRateLimit({ ...base, userId: "user-a" })).allowed).toBe(false);
    expect((await evaluateCustomerRateLimit({ ...base, userId: "user-b" })).allowed).toBe(true);
  });
});

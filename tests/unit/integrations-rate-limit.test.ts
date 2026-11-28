/**
 * WS19 — integrations rate-limit guard fails closed.
 *
 * The defect: withGuards (src/lib/integrations.functions.ts) executed
 * `check_rate_limit` through the service-role admin client (correct
 * client) but on a returned RPC error it only logged
 * ("[integrations] rate-limit rpc failed") and let the wrapped
 * operation proceed — fail-open, disabling the guard exactly when
 * the limiter was unhealthy. Owner decision 2026-11-28: fail closed,
 * consistent with evaluateAuthRateLimit and evaluateCustomerRateLimit.
 *
 * These tests prove:
 *  (i)   an RPC failure — a returned error OR a rejected promise —
 *        denies the wrapped operation with the codebase-standard
 *        unavailable error (Response 429, "Rate limit check
 *        unavailable. Please try again shortly.") and run() is never
 *        invoked;
 *  (ii)  RPC false denies as before (Response 429, "Rate limit
 *        exceeded. Please wait before retrying."), run() not invoked;
 *  (iii) RPC true lets the operation proceed and returns its result;
 *  (iv)  the guard executes check_rate_limit via the service-role
 *        admin client (supabaseAdmin) with the exact bucket/key/
 *        limit/window arguments, and it is the file's only
 *        check_rate_limit call site.
 *
 * The evaluator is also driven directly with a fake RPC implementing
 * the real check_rate_limit semantics (epoch-aligned fixed windows),
 * the same technique as tests/unit/customer-rate-limit.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const rpcMock = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: rpcMock },
}));

import {
  withGuards,
  evaluateIntegrationRateLimit,
} from "../../src/lib/integrations.functions";

const source = readFileSync(
  join(process.cwd(), "src/lib/integrations.functions.ts"),
  "utf8",
);

const GUARD = {
  bucket: "integration.sync.calendar",
  key: "company-1:connection-1",
  limit: 3,
  windowSec: 60,
};

async function captureDenial(p: Promise<unknown>): Promise<Response> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(Response);
    return e as Response;
  }
  throw new Error("expected the guarded call to be denied, but it proceeded");
}

beforeEach(() => {
  rpcMock.mockReset();
});

describe("WS19 (iv) — the guard executes via the admin client; success path unchanged", () => {
  it("RPC true: run() proceeds, result returned, rpc called once with exact args", async () => {
    rpcMock.mockResolvedValue({ data: true, error: null });
    const run = vi.fn(async () => ({ ok: true, queued: true }));
    const result = await withGuards({ ...GUARD, run });
    expect(result).toEqual({ ok: true, queued: true });
    expect(run).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith("check_rate_limit", {
      _bucket: "integration.sync.calendar",
      _key: "company-1:connection-1",
      _limit: 3,
      _window_seconds: 60,
    });
  });

  it("RPC null data with no error still proceeds (pre-fix edge semantics preserved)", async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });
    const run = vi.fn(async () => "ran");
    await expect(withGuards({ ...GUARD, run })).resolves.toBe("ran");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("check_rate_limit has exactly one call site in the file, via supabaseAdmin", () => {
    expect(source.split('rpc("check_rate_limit"').length - 1).toBe(1);
    expect(source).toContain('supabaseAdmin.rpc("check_rate_limit"');
  });

  it("the in-process concurrency guard is unchanged and precedes the limiter call", async () => {
    rpcMock.mockResolvedValue({ data: true, error: null });
    let release!: (v: string) => void;
    const gate = new Promise<string>((res) => {
      release = res;
    });
    const run = vi.fn(() => gate);
    const first = withGuards({ ...GUARD, run });
    for (let i = 0; i < 50 && run.mock.calls.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(run).toHaveBeenCalledTimes(1);
    const denial = await captureDenial(withGuards({ ...GUARD, run }));
    expect(denial.status).toBe(429);
    expect(await denial.text()).toBe(
      "Another request is already in progress for this connector",
    );
    // The second call was refused by the concurrency guard before any
    // additional limiter call.
    expect(rpcMock).toHaveBeenCalledTimes(1);
    release("done");
    await expect(first).resolves.toBe("done");
  });
});

describe("WS19 (ii) — RPC false denies exactly as before", () => {
  it("throws Response 429 with the original exceeded message; run() not invoked", async () => {
    rpcMock.mockResolvedValue({ data: false, error: null });
    const run = vi.fn(async () => "ran");
    const denial = await captureDenial(withGuards({ ...GUARD, run }));
    expect(denial.status).toBe(429);
    expect(await denial.text()).toBe("Rate limit exceeded. Please wait before retrying.");
    expect(run).not.toHaveBeenCalled();
  });
});

describe("WS19 (i) — RPC failure fails closed", () => {
  it("a returned RPC error denies with the standard unavailable message; run() not invoked", async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: "permission denied for function check_rate_limit" },
    });
    const run = vi.fn(async () => "ran");
    const denial = await captureDenial(withGuards({ ...GUARD, run }));
    expect(denial.status).toBe(429);
    expect(await denial.text()).toBe(
      "Rate limit check unavailable. Please try again shortly.",
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("a rejected RPC promise denies with the standard unavailable message; run() not invoked", async () => {
    rpcMock.mockRejectedValue(new Error("network unreachable"));
    const run = vi.fn(async () => "ran");
    const denial = await captureDenial(withGuards({ ...GUARD, run }));
    expect(denial.status).toBe(429);
    expect(await denial.text()).toBe(
      "Rate limit check unavailable. Please try again shortly.",
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("source: the old log-and-continue line is gone; the error is rethrown into the decision", () => {
    expect(source).not.toContain(
      'if (error) console.warn("[integrations] rate-limit rpc failed", error.message);',
    );
    const guard = source.slice(
      source.indexOf("export async function withGuards"),
      source.indexOf("export const testIntegrationWebhook"),
    );
    expect(guard).toContain("throw error;");
    expect(guard).toContain(
      'new Response("Rate limit check unavailable. Please try again shortly."',
    );
  });
});

describe("WS19 — evaluator semantics with the real production parameters", () => {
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

  it("integration.sync limit 3 per 60s: 3 allowed, the 4th denied as exceeded", async () => {
    hits.clear();
    calls.length = 0;
    nowMs = 1_700_000_000_000;
    const opts = { ...GUARD, rpc: fakeRpc };
    for (let i = 0; i < 3; i++) {
      expect((await evaluateIntegrationRateLimit(opts)).allowed).toBe(true);
    }
    const denied = await evaluateIntegrationRateLimit(opts);
    expect(denied).toEqual({ allowed: false, reason: "exceeded" });
    expect(calls[0]).toEqual({
      bucket: "integration.sync.calendar",
      key: "company-1:connection-1",
      limit: 3,
      windowSeconds: 60,
    });
  });

  it("a throwing RPC denies as unavailable (never allows)", async () => {
    const decision = await evaluateIntegrationRateLimit({
      ...GUARD,
      rpc: () => Promise.reject(new Error("permission denied for function check_rate_limit")),
    });
    expect(decision).toEqual({ allowed: false, reason: "unavailable" });
  });

  it("triggerIntegrationSync still wraps withGuards with its original bucket/limit/window", () => {
    expect(source).toContain("bucket: `integration.sync.${data.kind}`");
    expect(source).toContain("limit: 3,");
    expect(source).toContain("windowSec: 60,");
  });
});

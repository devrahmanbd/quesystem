/**
 * WS30 — auth-security suite (launch gate: auth-security).
 *
 * The auth mechanisms as implemented — there is no discrete lockout
 * counter and no app-side session store; the honest inventory is:
 *
 *  1. Brute-force throttling IS the lockout-equivalent: layered
 *     `check_rate_limit` buckets in `evaluateAuthRateLimit`
 *     (per email+IP 5/15min, per IP 50/15min, fail-closed). The existing
 *     auth-rate-limit.test.ts proves the signin layers; this suite fills
 *     the gaps the gate names: the RECOVERY actions (`reset`, `forgot`,
 *     `magic_link`, `otp`) are throttled in their own buckets, the per-IP
 *     layer is shared across actions, and a failure in the second layer
 *     also fails closed.
 *  2. Sessions: server functions derive identity only from Supabase
 *     verified claims (`getClaims`), never from an unverified JWT
 *     payload — pinned mechanically below against
 *     optional-auth-middleware.ts.
 *
 * Live recovery delivery (POST /auth/v1/recover → email in inbox) was
 * proven on staging in WS18; this suite covers the app-side mechanisms
 * and does not re-claim that evidence.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateAuthRateLimit,
  AUTH_RATE_LIMIT_PER_EMAIL_IP,
  AUTH_RATE_LIMIT_PER_IP,
  AUTH_RATE_LIMIT_WINDOW_SECONDS,
} from "../../src/lib/auth-protection.functions";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

let nowMs = 1_700_000_000_000;
const hits = new Map<string, number>();
const calls: { bucket: string; key: string; limit: number; windowSeconds: number }[] = [];
let failOn: string | null = null;

function fakeRpc(bucket: string, key: string, limit: number, windowSeconds: number) {
  calls.push({ bucket, key, limit, windowSeconds });
  if (failOn === bucket) return Promise.reject(new Error("rpc down"));
  const ws = Math.floor(Math.floor(nowMs / 1000) / windowSeconds);
  const k = `${bucket}|${key}|${ws}`;
  const n = (hits.get(k) ?? 0) + 1;
  hits.set(k, n);
  return Promise.resolve(n <= limit);
}

const evaluate = (email: string, action: string, ip = "203.0.113.7") =>
  evaluateAuthRateLimit({ email, action, ip, rpc: fakeRpc });

beforeEach(() => {
  hits.clear();
  calls.length = 0;
  failOn = null;
  nowMs = 1_700_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => nowMs);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("auth-security: recovery actions are throttled in their own buckets", () => {
  it("reset is capped per email+IP exactly like signin, in bucket auth.reset", async () => {
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_EMAIL_IP; i++) {
      expect((await evaluate("victim@example.com", "reset")).allowed).toBe(true);
    }
    const denied = await evaluate("victim@example.com", "reset");
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) {
      expect(denied.message).toContain("Too many reset attempts");
      expect(denied.retryInSeconds).toBeGreaterThan(0);
      expect(denied.retryInSeconds).toBeLessThanOrEqual(AUTH_RATE_LIMIT_WINDOW_SECONDS);
    }
    expect(calls[0]).toEqual({
      bucket: "auth.reset",
      key: "victim@example.com|203.0.113.7",
      limit: AUTH_RATE_LIMIT_PER_EMAIL_IP,
      windowSeconds: AUTH_RATE_LIMIT_WINDOW_SECONDS,
    });
  });

  it("exhausting signin does not consume the reset bucket, and vice versa", async () => {
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_EMAIL_IP; i++) {
      await evaluate("user@example.com", "signin");
    }
    expect((await evaluate("user@example.com", "signin")).allowed).toBe(false);
    // Recovery must remain possible for the locked-out legitimate user…
    expect((await evaluate("user@example.com", "reset")).allowed).toBe(true);
    // …but it is not an unthrottled side channel:
    for (let i = 1; i < AUTH_RATE_LIMIT_PER_EMAIL_IP; i++) {
      await evaluate("user@example.com", "reset");
    }
    expect((await evaluate("user@example.com", "reset")).allowed).toBe(false);
  });

  it("forgot, magic_link and otp each get their own action bucket", async () => {
    for (const action of ["forgot", "magic_link", "otp"]) {
      calls.length = 0;
      expect((await evaluate("user@example.com", action)).allowed).toBe(true);
      expect(calls[0].bucket).toBe(`auth.${action}`);
      expect(calls[1].bucket).toBe("auth.ip");
    }
  });
});

describe("auth-security: the per-IP layer is shared across actions", () => {
  it("mixed signin + reset attempts from one IP trip the shared auth.ip cap", async () => {
    // 50 distinct identities, alternating actions: no per-email bucket
    // trips, but the shared per-IP layer must bound the total.
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_IP; i++) {
      const action = i % 2 === 0 ? "signin" : "reset";
      expect((await evaluate(`user${i}@example.com`, action)).allowed).toBe(true);
    }
    const denied = await evaluate("fresh@example.com", "signin");
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) {
      expect(denied.message).toContain("from this network");
    }
    // A different network is unaffected.
    expect((await evaluate("fresh@example.com", "signin", "203.0.113.8")).allowed).toBe(true);
  });

  it("a failure in the second (per-IP) layer also fails closed", async () => {
    failOn = "auth.ip";
    const denied = await evaluate("user@example.com", "signin");
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) {
      expect(denied.retryInSeconds).toBe(60);
      expect(denied.message).toContain("temporarily unavailable");
    }
  });
});

describe("auth-security: session identity comes only from verified claims", () => {
  const src = readFileSync(join(ROOT, "src/lib/optional-auth-middleware.ts"), "utf8");

  it("the middleware verifies the token through getClaims and keys identity to claims.sub", () => {
    expect(src).toContain("getClaims");
    expect(src).toContain("data.claims.sub");
  });

  it("the middleware never parses an unverified JWT payload itself", () => {
    expect(src).not.toMatch(/atob\s*\(/);
    expect(src).not.toMatch(/decodeJwt|decodejwt/i);
    // The only structural check permitted is the 3-segment shape test
    // before verification; identity is never read from the payload.
    expect(src).not.toMatch(/split\("\."\)\[1\]/);
  });
});

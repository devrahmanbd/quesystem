/**
 * Rate-limit hardening (2026-11-27): layered limits, outage posture,
 * hashed keys in security events, trusted-proxy client-IP resolution,
 * and accurate Retry-After.
 *
 * The store seams are the same ones production uses — the cache
 * adapter module and the supabase admin RPC — replaced here by fakes
 * that implement the REAL fixed-window semantics (epoch-aligned
 * windows, atomic increment) so the limiter's own accounting is what
 * is being measured. Module state (the circuit breaker) is reset per
 * test via vi.resetModules + dynamic import.
 *
 * Concurrency admission is proven separately in
 * cache-concurrency.test.ts against the real adapter: 25 simultaneous
 * dynamic imports from inside the limiter race this vitest version's
 * module mocker (calls resolve the real modules), so a burst driven
 * through rateLimit() here would measure the loader, not the limiter.
 *
 * UPDATE (integration round, 2026-11-28): the through-limiter burst
 * is now proven against a real Redis in
 * tests/integration/redis-rate-limit.integration.test.ts (a
 * 25-request burst admits exactly the limit of 10), retiring the
 * loader-artifact caveat for the Redis path.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const fake = vi.hoisted(() => ({
  nowMs: 1_700_000_000_000,
  driver: "redis" as "redis" | "memory",
  redisDown: false,
  pgMode: "ok" as "ok" | "error" | "throw",
  redisWindows: new Map<string, { count: number; expiresAt: number }>(),
  pgHits: new Map<string, number>(),
  events: [] as Array<{ event: string; payload: unknown; tenantId?: string }>,
  reset() {
    this.driver = "redis";
    this.redisDown = false;
    this.pgMode = "ok";
    this.redisWindows.clear();
    this.pgHits.clear();
    this.events.length = 0;
  },
}));

vi.mock("@/lib/adapters/cache", () => ({
  cacheDriver: () => fake.driver,
  cacheIncrWindowEx: async (key: string, windowSec: number) => {
    if (fake.redisDown) return null;
    const now = fake.nowMs;
    const e = fake.redisWindows.get(key);
    if (!e || e.expiresAt < now) {
      fake.redisWindows.set(key, { count: 1, expiresAt: now + windowSec * 1000 });
      return { count: 1, ttlMs: windowSec * 1000 };
    }
    e.count += 1;
    return { count: e.count, ttlMs: Math.max(0, e.expiresAt - now) };
  },
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn !== "check_rate_limit") throw new Error(`unexpected rpc ${fn}`);
      if (fake.pgMode === "throw") throw new Error("pg unreachable");
      if (fake.pgMode === "error") return { data: null, error: { message: "pg error" } };
      const windowSec = Number(args._window_seconds);
      const ws = Math.floor(Math.floor(fake.nowMs / 1000) / windowSec);
      const k = `${args._bucket}|${args._key}|${ws}`;
      const hits = (fake.pgHits.get(k) ?? 0) + 1;
      fake.pgHits.set(k, hits);
      return { data: hits <= Number(args._limit), error: null };
    },
  },
}));

vi.mock("@/lib/security-events.server", () => ({
  SECURITY_EVENTS: {
    RATE_LIMIT_TRIGGERED: "abuse.rate_limit_triggered",
    RATE_LIMIT_FAIL_CLOSED: "abuse.rate_limit_fail_closed",
  },
  SECURITY_SEVERITY: { WARNING: "warning", HIGH: "high" },
  logSecurityEvent: async (
    _sb: unknown,
    e: { event: string; payload: unknown; tenantId?: string },
  ) => {
    fake.events.push(e);
  },
}));

async function loadLimiter() {
  vi.resetModules();
  return import("../../src/lib/rate-limit.server");
}

beforeEach(() => {
  fake.reset();
  fake.nowMs = 1_700_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => fake.nowMs);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("exact limits", () => {
  it("redis path: N allowed, N+1th denied with a bounded Retry-After", async () => {
    const { rateLimit } = await loadLimiter();
    const opts = {
      bucket: "booking.create",
      key: "203.0.113.7",
      limit: 3,
      windowSec: 3600,
      tenantId: "co-1",
    };
    for (let i = 0; i < 3; i++) expect((await rateLimit(opts)).ok).toBe(true);
    const denied = await rateLimit(opts);
    expect(denied.ok).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSec).toBeGreaterThan(0);
    expect(denied.retryAfterSec).toBeLessThanOrEqual(3600);
  });

  it("postgres path: N allowed, N+1th denied", async () => {
    fake.driver = "memory"; // cache path skipped → Postgres RPC fallback
    const { rateLimit } = await loadLimiter();
    const opts = {
      bucket: "waitlist.join",
      key: "198.51.100.4",
      limit: 2,
      windowSec: 3600,
      tenantId: "co-1",
    };
    expect((await rateLimit(opts)).ok).toBe(true);
    expect((await rateLimit(opts)).ok).toBe(true);
    expect((await rateLimit(opts)).ok).toBe(false);
  });
});

describe("expiry", () => {
  it("allows again after the window rolls over", async () => {
    const { rateLimit } = await loadLimiter();
    const opts = { bucket: "track", key: "k1", limit: 1, windowSec: 60 };
    expect((await rateLimit(opts)).ok).toBe(true);
    expect((await rateLimit(opts)).ok).toBe(false);
    fake.nowMs += 61_000;
    expect((await rateLimit(opts)).ok).toBe(true);
  });
});

describe("isolation between keys and layers", () => {
  it("one key's exhaustion never affects another key (tenant isolation)", async () => {
    const { rateLimit } = await loadLimiter();
    const base = { bucket: "booking.create.tenant", limit: 2, windowSec: 3600 };
    await rateLimit({ ...base, key: "tenant-a", tenantId: "tenant-a" });
    await rateLimit({ ...base, key: "tenant-a", tenantId: "tenant-a" });
    expect((await rateLimit({ ...base, key: "tenant-a", tenantId: "tenant-a" })).ok).toBe(false);
    expect((await rateLimit({ ...base, key: "tenant-b", tenantId: "tenant-b" })).ok).toBe(true);
  });

  it("IP layer and account layer are independent counters", async () => {
    const { rateLimit } = await loadLimiter();
    const ipOpts = {
      bucket: "waitlist.join",
      key: "203.0.113.20",
      limit: 1,
      windowSec: 3600,
      tenantId: "co-1",
    };
    const emailOpts = {
      bucket: "waitlist.join.email",
      key: "co-1|a@example.com",
      limit: 1,
      windowSec: 3600,
      tenantId: "co-1",
    };
    expect((await rateLimit(ipOpts)).ok).toBe(true);
    expect((await rateLimit(ipOpts)).ok).toBe(false); // IP layer exhausted
    expect((await rateLimit(emailOpts)).ok).toBe(true); // account layer untouched
  });
});

describe("outages", () => {
  it("redis down → postgres fallback still enforces the exact limit", async () => {
    fake.redisDown = true;
    const { rateLimit } = await loadLimiter();
    const opts = {
      bucket: "booking.create",
      key: "k",
      limit: 2,
      windowSec: 3600,
      tenantId: "co-1",
    };
    expect((await rateLimit(opts)).ok).toBe(true);
    expect((await rateLimit(opts)).ok).toBe(true);
    expect((await rateLimit(opts)).ok).toBe(false);
  });

  it("both stores down → sensitive bucket fails CLOSED and records the event", async () => {
    fake.redisDown = true;
    fake.pgMode = "error";
    const { rateLimit } = await loadLimiter();
    const r = await rateLimit({
      bucket: "booking.create",
      key: "k",
      limit: 5,
      windowSec: 60,
      tenantId: "co-1",
    });
    expect(r.ok).toBe(false);
    expect(r.retryAfterSec).toBe(60);
    expect(fake.events.some((e) => e.event === "abuse.rate_limit_fail_closed")).toBe(true);
  });

  it("both stores down → non-sensitive bucket fails open (documented posture)", async () => {
    fake.redisDown = true;
    fake.pgMode = "throw";
    const { rateLimit } = await loadLimiter();
    const r = await rateLimit({
      bucket: "track",
      key: "k",
      limit: 5,
      windowSec: 60,
      tenantId: "system",
    });
    expect(r.ok).toBe(true);
  });
});

describe("key hashing in security events", () => {
  it("triggered events carry only the one-way key hash, never the raw key", async () => {
    const { rateLimit, hashRateLimitKey } = await loadLimiter();
    const rawKey = "victim@example.com|203.0.113.9";
    const opts = {
      bucket: "booking.create",
      key: rawKey,
      limit: 1,
      windowSec: 3600,
      tenantId: "co-1",
    };
    await rateLimit(opts);
    await rateLimit(opts); // denied → triggers the security event
    const ev = fake.events.find((e) => e.event === "abuse.rate_limit_triggered");
    expect(ev).toBeDefined();
    const serialized = JSON.stringify(ev);
    expect(serialized).not.toContain("victim@example.com");
    expect(serialized).not.toContain("203.0.113.9");
    expect((ev!.payload as { key_hash: string }).key_hash).toBe(hashRateLimitKey(rawKey));
    expect(hashRateLimitKey(rawKey)).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("Retry-After accuracy", () => {
  it("postgres path: retryAfterSec is the exact seconds to window reset", async () => {
    fake.driver = "memory";
    // nowSec % 60 === 45 → 15 seconds remain in the window.
    fake.nowMs = (Math.floor(fake.nowMs / 60_000) * 60 + 45) * 1000;
    const { rateLimit } = await loadLimiter();
    const opts = { bucket: "track", key: "k", limit: 1, windowSec: 60 };
    expect((await rateLimit(opts)).ok).toBe(true);
    const denied = await rateLimit(opts);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSec).toBe(15);
  });

  it("tooManyRequests emits the limiter's Retry-After and still honors explicit overrides", async () => {
    const { tooManyRequests } = await loadLimiter();
    expect(tooManyRequests({}, 42).headers.get("Retry-After")).toBe("42");
    expect(tooManyRequests({ "Retry-After": "7" }, 42).headers.get("Retry-After")).toBe("7");
    expect(tooManyRequests().headers.get("Retry-After")).toBe("60");
  });
});

describe("resolveClientIp — trusted-proxy handling", () => {
  it("full verified chain: the HAProxy-appended entry wins, spoofed prefixes are ignored", async () => {
    const { resolveClientIp } = await loadLimiter();
    const r = resolveClientIp({
      forwardedFor: "9.9.9.9, 203.0.113.7, 127.0.0.1",
      peer: "127.0.0.1",
    });
    expect(r).toEqual({ ip: "203.0.113.7", source: "forwarded" });
  });

  it("untrusted direct peer: spoofed X-Forwarded-For cannot change the identity", async () => {
    const { resolveClientIp } = await loadLimiter();
    const r = resolveClientIp({ forwardedFor: "1.1.1.1, 2.2.2.2", peer: "198.51.100.23" });
    expect(r).toEqual({ ip: "198.51.100.23", source: "peer" });
  });

  it("direct peer with no forwarding headers is its own identity", async () => {
    const { resolveClientIp } = await loadLimiter();
    expect(resolveClientIp({ peer: "198.51.100.23" })).toEqual({
      ip: "198.51.100.23",
      source: "peer",
    });
    expect(resolveClientIp({ peer: "127.0.0.1" })).toEqual({ ip: "127.0.0.1", source: "peer" });
  });

  it("trusted peer but chain shorter than the trusted depth → fall back to the peer", async () => {
    const { resolveClientIp } = await loadLimiter();
    const r = resolveClientIp({ forwardedFor: "127.0.0.1", peer: "127.0.0.1" });
    expect(r).toEqual({ ip: "127.0.0.1", source: "peer" });
  });

  it("no peer available: only a complete, trusted-tailed chain is honored", async () => {
    const { resolveClientIp } = await loadLimiter();
    expect(resolveClientIp({ forwardedFor: "9.9.9.9, 203.0.113.7, 127.0.0.1" })).toEqual({
      ip: "203.0.113.7",
      source: "forwarded",
    });
    expect(resolveClientIp({ forwardedFor: "1.2.3.4, 5.6.7.8" })).toEqual({
      ip: "unknown",
      source: "unknown",
    });
    expect(resolveClientIp({})).toEqual({ ip: "unknown", source: "unknown" });
  });

  it("single-proxy deployments resolve with TRUSTED_PROXY_COUNT=1; IPv4-mapped peers normalize", async () => {
    const { resolveClientIp } = await loadLimiter();
    const r = resolveClientIp({
      forwardedFor: "203.0.113.7",
      peer: "::ffff:127.0.0.1",
      trustedProxyCount: 1,
    });
    expect(r).toEqual({ ip: "203.0.113.7", source: "forwarded" });
  });
});

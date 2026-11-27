/**
 * Concurrency admission at the store seam (hardening round,
 * 2026-11-27). NO mocks: this drives the REAL cache adapter (memory
 * driver — the same production code that runs when no Redis REST
 * endpoint is configured; the Redis driver's atomicity is proven
 * separately in cache-incr-window.test.ts by the single-EVAL
 * assertion).
 *
 * The limiter's admission rule is `count <= limit` over this counter,
 * so an atomic counter that hands out each value in 1..N exactly once
 * under a simultaneous burst is precisely what makes rateLimit()
 * admit exactly N of any number of concurrent requests — no more.
 * (A burst driven through rateLimit() itself is not used here: its
 * per-call dynamic imports race this vitest version's module mocker
 * under concurrency and resolve the real modules instead — a loader
 * artifact, not limiter behavior.)
 *
 * UPDATE (integration round, 2026-11-28): the through-limiter burst
 * and the Redis driver's atomicity are now ALSO proven against a
 * real Redis in tests/integration/redis-rate-limit.integration
 * .test.ts (50 concurrent increments return exactly 1..50; a
 * 25-request limiter burst admits exactly 10; real TTL expiry;
 * Postgres fallback; both-stores-down fail-closed) — see
 * scripts/run-redis-rate-limit-it.sh. This file's in-memory seam
 * proof stands as the always-on unit-level coverage.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cacheIncrWindowEx } from "../../src/lib/adapters/cache";

const savedUrl = process.env.REDIS_REST_URL;
const savedToken = process.env.REDIS_REST_TOKEN;

beforeEach(() => {
  delete process.env.REDIS_REST_URL;
  delete process.env.REDIS_REST_TOKEN;
});

afterEach(() => {
  if (savedUrl !== undefined) process.env.REDIS_REST_URL = savedUrl;
  if (savedToken !== undefined) process.env.REDIS_REST_TOKEN = savedToken;
});

describe("atomic counter under concurrency", () => {
  it("50 simultaneous increments hand out 1..50 exactly once each, all with a TTL", async () => {
    const key = `rl:test:burst:${Date.now()}`;
    const results = await Promise.all(
      Array.from({ length: 50 }, () => cacheIncrWindowEx(key, 60)),
    );
    const counts = results.map((r) => r!.count).sort((a, b) => a - b);
    expect(counts).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    for (const r of results) {
      expect(r!.ttlMs).toBeGreaterThan(0);
      expect(r!.ttlMs).toBeLessThanOrEqual(60_000);
    }
  });

  it("applying the limiter's rule to a 25-request burst admits exactly the limit", async () => {
    const key = `rl:test:burst-rule:${Date.now()}`;
    const limit = 10;
    const results = await Promise.all(
      Array.from({ length: 25 }, () => cacheIncrWindowEx(key, 3600)),
    );
    const admitted = results.filter((r) => r!.count <= limit);
    const refused = results.filter((r) => r!.count > limit);
    expect(admitted).toHaveLength(10);
    expect(refused).toHaveLength(15);
  });

  it("bursts on different keys never share a counter (tenant isolation at the seam)", async () => {
    const a = `rl:test:burst-a:${Date.now()}`;
    const b = `rl:test:burst-b:${Date.now()}`;
    const [ra, rb] = await Promise.all([
      Promise.all(Array.from({ length: 12 }, () => cacheIncrWindowEx(a, 60))),
      Promise.all(Array.from({ length: 12 }, () => cacheIncrWindowEx(b, 60))),
    ]);
    expect(Math.max(...ra.map((r) => r!.count))).toBe(12);
    expect(Math.max(...rb.map((r) => r!.count))).toBe(12);
  });
});

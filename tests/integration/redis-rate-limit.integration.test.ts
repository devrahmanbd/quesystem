/**
 * Real-Redis rate-limit verification (integration round, 2026-11-28).
 *
 * The hardening round (2026-11-27) proved the atomic Lua increment
 * and the limiter's concurrency at the in-memory store seam, because
 * a through-limiter burst raced this vitest version's module mocker
 * (see tests/unit/cache-concurrency.test.ts). This file retires that
 * caveat: it drives the REAL limiter code (src/lib/rate-limit.server
 * + src/lib/adapters/cache cacheIncrWindowEx) against a REAL Redis
 * reached through the adapter's own REST seam (Upstash-style or
 * Webdis flavor), with true HTTP concurrency.
 *
 * GATED: the suite is skipped unless REDIS_IT_REST_URL is set, so
 * the canonical unit suite never requires Redis. Run it via
 * scripts/run-redis-rate-limit-it.sh, which documents the disposable
 * Redis setup used for the recorded run.
 *
 * The Postgres-fallback test additionally requires IT_WITH_SUPABASE=1
 * and SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in the environment
 * (the limiter's fallback RPC target — staging for the recorded run;
 * it writes rate-limit counters under the `it.*` buckets only).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { cacheIncrWindowEx } from "../../src/lib/adapters/cache";
import { rateLimit } from "../../src/lib/rate-limit.server";

const IT_URL = process.env.REDIS_IT_REST_URL;
const RUN = `it${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

describe.skipIf(!IT_URL)("rate limiter against a real Redis (integration)", () => {
  beforeAll(() => {
    process.env.REDIS_REST_URL = IT_URL;
    process.env.REDIS_REST_TOKEN = process.env.REDIS_IT_REST_TOKEN ?? "it-token";
    process.env.REDIS_REST_FLAVOR = process.env.REDIS_IT_REST_FLAVOR ?? "webdis";
  });

  it("50 concurrent increments of one key return exactly 1..50, each once", async () => {
    const key = `it:burst:${RUN}`;
    const results = await Promise.all(
      Array.from({ length: 50 }, () => cacheIncrWindowEx(key, 120)),
    );
    expect(results.every((r) => r !== null)).toBe(true);
    const counts = results.map((r) => r!.count).sort((a, b) => a - b);
    expect(counts).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(results.every((r) => r!.ttlMs > 0 && r!.ttlMs <= 120_000)).toBe(true);
  });

  it("limiter enforces the exact limit on the Redis path", async () => {
    const key = `exact-${RUN}`;
    const outcomes: boolean[] = [];
    let denialRetry: number | undefined;
    for (let i = 0; i < 12; i++) {
      const r = await rateLimit({ bucket: "it.limit", key, limit: 10, windowSec: 60 });
      outcomes.push(r.ok);
      if (!r.ok && denialRetry === undefined) denialRetry = r.retryAfterSec;
    }
    expect(outcomes).toEqual([...Array(10).fill(true), false, false]);
    expect(denialRetry).toBeGreaterThanOrEqual(1);
    expect(denialRetry).toBeLessThanOrEqual(60);
  });

  it("a 25-request burst through the limiter admits exactly the limit (10)", async () => {
    const key = `burst-${RUN}`;
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        rateLimit({ bucket: "it.burst", key, limit: 10, windowSec: 120 }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    expect(results.filter((r) => !r.ok)).toHaveLength(15);
  });

  it("window expiry restarts counting for the same key (real TTL)", async () => {
    const key = `it:expiry:${RUN}`;
    const first = await cacheIncrWindowEx(key, 2);
    const second = await cacheIncrWindowEx(key, 2);
    expect(first?.count).toBe(1);
    expect(second?.count).toBe(2);
    await new Promise((r) => setTimeout(r, 2_300));
    const after = await cacheIncrWindowEx(key, 2);
    expect(after?.count).toBe(1);
  });

  it("a denied caller is admitted again after the window resets", async () => {
    const key = `reset-${RUN}`;
    const first = await rateLimit({ bucket: "it.reset", key, limit: 1, windowSec: 3 });
    expect(first.ok).toBe(true);
    const denied = await rateLimit({ bucket: "it.reset", key, limit: 1, windowSec: 3 });
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(denied.retryAfterSec).toBeLessThanOrEqual(3);
    await new Promise((r) => setTimeout(r, (denied.retryAfterSec! + 1) * 1000));
    const after = await rateLimit({ bucket: "it.reset", key, limit: 1, windowSec: 3 });
    expect(after.ok).toBe(true);
  });

  it.skipIf(process.env.IT_WITH_SUPABASE !== "1")(
    "Postgres fallback enforces when Redis is unreachable",
    async () => {
      const saved = process.env.REDIS_REST_URL;
      // Connection refused: the adapter reports the store unavailable
      // and the limiter must fall back to the check_rate_limit RPC.
      process.env.REDIS_REST_URL = "http://127.0.0.1:9/dead";
      try {
        const key = `fallback-${RUN}`;
        const outcomes: boolean[] = [];
        let retry: number | undefined;
        for (let i = 0; i < 4; i++) {
          const r = await rateLimit({ bucket: "it.fallback", key, limit: 3, windowSec: 60 });
          outcomes.push(r.ok);
          if (!r.ok) retry = r.retryAfterSec;
        }
        expect(outcomes).toEqual([true, true, true, false]);
        expect(retry).toBeGreaterThanOrEqual(1);
        expect(retry).toBeLessThanOrEqual(60);
      } finally {
        process.env.REDIS_REST_URL = saved;
      }
    },
  );
});

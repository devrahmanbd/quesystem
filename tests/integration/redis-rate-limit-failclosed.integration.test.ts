/**
 * Fail-closed proof (integration round, 2026-11-28): with BOTH the
 * Redis store and the Postgres fallback unreachable, a sensitive
 * bucket must DENY (never silently allow) and report a retry delay.
 *
 * GATED: runs only when IT_FAILCLOSED=1 (see
 * scripts/run-redis-rate-limit-it.sh). Kept in its own file/process
 * so the dead Supabase coordinates are in force before the lazy
 * admin client is first constructed.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { rateLimit } from "../../src/lib/rate-limit.server";

describe.skipIf(process.env.IT_FAILCLOSED !== "1")(
  "rate limiter with both stores down (integration)",
  () => {
    beforeAll(() => {
      process.env.REDIS_REST_URL = "http://127.0.0.1:9/dead";
      process.env.REDIS_REST_TOKEN = "it-token";
      process.env.SUPABASE_URL = "http://127.0.0.1:9/dead";
      process.env.SUPABASE_SERVICE_ROLE_KEY = "it-dead-key";
    });

    it("fails closed on a sensitive bucket when Redis and Postgres are both down", async () => {
      const r = await rateLimit({
        bucket: "booking.create",
        key: `failclosed-${Date.now()}`,
        limit: 10,
        windowSec: 3600,
      });
      expect(r.ok).toBe(false);
      expect(r.retryAfterSec).toBe(60);
    });
  },
);

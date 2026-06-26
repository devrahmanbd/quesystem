import { test, expect, request as pwRequest } from "@playwright/test";

/**
 * Performance regression gate.
 * Baselines are intentionally generous; tighten as the product matures.
 * CI fails the build when any endpoint exceeds its budget (median of N samples).
 */

type Budget = { path: string; p50ms: number; samples?: number };

const BUDGETS: Budget[] = [
  { path: "/api/public/healthz", p50ms: 250 },
  { path: "/sitemap.xml",         p50ms: 800 },
  { path: "/robots.txt",          p50ms: 300 },
  { path: "/",                    p50ms: 1500 },
  { path: "/pricing",             p50ms: 1500 },
  { path: "/docs",                p50ms: 1500 },
];

const SAMPLES = Number(process.env.PERF_SAMPLES ?? 5);

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

test.describe("perf regressions", () => {
  for (const b of BUDGETS) {
    test(`p50(${b.path}) < ${b.p50ms}ms`, async ({ baseURL }) => {
      const ctx = await pwRequest.newContext({ baseURL });
      const samples: number[] = [];
      // Warm-up to avoid cold-start skewing first sample.
      await ctx.get(b.path).catch(() => {});
      for (let i = 0; i < SAMPLES; i++) {
        const t0 = Date.now();
        const res = await ctx.get(b.path);
        const dt = Date.now() - t0;
        expect(res.status(), `status for ${b.path}`).toBeLessThan(500);
        samples.push(dt);
      }
      const p50 = median(samples);
      // eslint-disable-next-line no-console
      console.log(`[perf] ${b.path} samples=${samples.join(",")} p50=${p50}ms budget=${b.p50ms}ms`);
      expect(p50, `${b.path} p50 regressed`).toBeLessThan(b.p50ms);
      await ctx.dispose();
    });
  }
});

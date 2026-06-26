# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: perf/baseline.spec.ts >> perf regressions >> p50(/api/public/healthz) < 250ms
- Location: tests/perf/baseline.spec.ts:29:5

# Error details

```
Error: /api/public/healthz p50 regressed

expect(received).toBeLessThan(expected)

Expected: < 250
Received:   563
```

# Test source

```ts
  1  | import { test, expect, request as pwRequest } from "@playwright/test";
  2  | 
  3  | /**
  4  |  * Performance regression gate.
  5  |  * Baselines are intentionally generous; tighten as the product matures.
  6  |  * CI fails the build when any endpoint exceeds its budget (median of N samples).
  7  |  */
  8  | 
  9  | type Budget = { path: string; p50ms: number; samples?: number };
  10 | 
  11 | const BUDGETS: Budget[] = [
  12 |   { path: "/api/public/healthz", p50ms: 250 },
  13 |   { path: "/sitemap.xml",         p50ms: 800 },
  14 |   { path: "/robots.txt",          p50ms: 300 },
  15 |   { path: "/",                    p50ms: 1500 },
  16 |   { path: "/pricing",             p50ms: 1500 },
  17 |   { path: "/docs",                p50ms: 1500 },
  18 | ];
  19 | 
  20 | const SAMPLES = Number(process.env.PERF_SAMPLES ?? 5);
  21 | 
  22 | function median(xs: number[]) {
  23 |   const s = [...xs].sort((a, b) => a - b);
  24 |   return s[Math.floor(s.length / 2)];
  25 | }
  26 | 
  27 | test.describe("perf regressions", () => {
  28 |   for (const b of BUDGETS) {
  29 |     test(`p50(${b.path}) < ${b.p50ms}ms`, async ({ baseURL }) => {
  30 |       const ctx = await pwRequest.newContext({ baseURL });
  31 |       const samples: number[] = [];
  32 |       // Warm-up to avoid cold-start skewing first sample.
  33 |       await ctx.get(b.path).catch(() => {});
  34 |       for (let i = 0; i < SAMPLES; i++) {
  35 |         const t0 = Date.now();
  36 |         const res = await ctx.get(b.path);
  37 |         const dt = Date.now() - t0;
  38 |         expect(res.status(), `status for ${b.path}`).toBeLessThan(500);
  39 |         samples.push(dt);
  40 |       }
  41 |       const p50 = median(samples);
  42 |       // eslint-disable-next-line no-console
  43 |       console.log(`[perf] ${b.path} samples=${samples.join(",")} p50=${p50}ms budget=${b.p50ms}ms`);
> 44 |       expect(p50, `${b.path} p50 regressed`).toBeLessThan(b.p50ms);
     |                                              ^ Error: /api/public/healthz p50 regressed
  45 |       await ctx.dispose();
  46 |     });
  47 |   }
  48 | });
  49 | 
```
/**
 * Phase 17.3 — Security headers gate.
 *
 * Asserts the response headers the launch gate promises (CSP, HSTS,
 * framing protection) on the flagship public routes of the running
 * app. HSTS is asserted only over HTTPS: servers omit it over plain
 * HTTP and browsers ignore it there, so requiring it on localhost
 * would fail spuriously. Framing protection accepts either the
 * X-Frame-Options header or a frame-ancestors directive in the CSP.
 *
 * Run with:
 *   BASE_URL=https://staging.qubickle.com npx playwright test tests/e2e/security-headers.spec.ts
 */

import { test, expect } from "@playwright/test";

const HTML_ROUTES = [
  "/",
  "/features",
  "/pricing",
  "/security",
  "/contact",
  "/status",
  "/legal/privacy",
] as const;

for (const route of HTML_ROUTES) {
  test.describe(`security headers — ${route}`, () => {
    test("serves CSP and framing protection", async ({ request, baseURL }) => {
      const response = await request.get(route);
      expect(
        response.status(),
        `${route} should respond successfully`,
      ).toBeGreaterThanOrEqual(200);
      expect(response.status(), `${route} should not error`).toBeLessThan(400);

      const headers = response.headers();
      const csp = headers["content-security-policy"];
      expect(csp, `${route} must set Content-Security-Policy`).toBeTruthy();
      expect(csp!.length, `${route} CSP must not be empty`).toBeGreaterThan(0);

      const xfo = headers["x-frame-options"];
      const hasFrameAncestors = csp!.includes("frame-ancestors");
      expect(
        xfo !== undefined || hasFrameAncestors,
        `${route} must set X-Frame-Options or a frame-ancestors CSP directive`,
      ).toBe(true);

      if (baseURL?.startsWith("https://")) {
        const hsts = headers["strict-transport-security"];
        expect(
          hsts,
          `${route} must set Strict-Transport-Security over HTTPS`,
        ).toBeTruthy();
      }
    });
  });
}

test("health endpoint responds", async ({ request }) => {
  const response = await request.get("/api/public/healthz");
  expect(response.status()).toBeGreaterThanOrEqual(200);
  expect(response.status()).toBeLessThan(400);
});

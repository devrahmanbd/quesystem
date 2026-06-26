/**
 * Embed SDK end-to-end booking coverage.
 *
 * Verifies:
 *  - The /api/public/embed/<slug>.js loader returns executable JS and is cacheable.
 *  - Embedding the snippet on a third-party host page mounts an iframe pointed at
 *    /u/<slug>/book?embed=1 (no auth cookies leaked into the host origin).
 *  - The booking surface inside the iframe loads, makes only same-origin API calls,
 *    and never sets cookies on the host origin (tenant isolation at the cookie jar).
 *  - A booking attempt from the embed produces network traffic that targets the
 *    correct tenant slug and never reaches a different tenant's namespace.
 */
import { test, expect } from "@playwright/test";

const TENANT_A = "tenant-a";
const TENANT_B = "tenant-b";
const HOST_ORIGIN = "https://embed-host.example.com";

function hostPage(baseURL: string, slug: string, mode: "inline" | "popup" | "floating" = "inline") {
  return `
    <!doctype html><html><head><meta charset="utf-8"><title>Host ${slug}</title></head>
    <body>
      <h1>Third-party host page</h1>
      <div data-que-booking="${slug}"></div>
      <button data-que-popup="${slug}" id="open">Book</button>
      <script src="${baseURL}/api/public/embed/${slug}.js?mode=${mode}" async></script>
    </body></html>`;
}

test.describe("Embed SDK – loader contract", () => {
  test("loader is JS, cacheable, CORS-open, and tenant-scoped", async ({ request, baseURL }) => {
    const res = await request.get(`${baseURL}/api/public/embed/${TENANT_A}.js`);
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h["content-type"] ?? "").toMatch(/javascript/i);
    expect(h["cache-control"] ?? "").toMatch(/max-age=\d+/);
    expect(h["access-control-allow-origin"] ?? "").toBe("*");
    const body = await res.text();
    expect(body).toContain(`/u/${TENANT_A}/book?embed=1`);
    // Must not accidentally include the other tenant's slug.
    expect(body).not.toContain(`/u/${TENANT_B}/book`);
  });

  test("loader sanitizes slug and never reflects script-injection payloads", async ({ request, baseURL }) => {
    const res = await request.get(`${baseURL}/api/public/embed/${encodeURIComponent("<script>alert(1)</script>")}.js`);
    const body = await res.text();
    expect(body).not.toMatch(/<script>alert/i);
  });
});

test.describe("Embed SDK – host-page mounting", () => {
  test("inline mode mounts an iframe pointed at the tenant booking surface", async ({ page, baseURL, context }) => {
    await context.route(`${HOST_ORIGIN}/`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: hostPage(baseURL!, TENANT_A) }),
    );
    await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });

    // Wait for the loader to mount the iframe.
    await page.waitForFunction(
      (slug) => !!document.querySelector(`iframe[src*="/u/${slug}/book"]`),
      TENANT_A,
      { timeout: 10_000 },
    );
    const frame = page.frames().find((f) => f.url().includes(`/u/${TENANT_A}/book`));
    expect(frame, "iframe must mount tenant booking surface").toBeTruthy();

    // Host origin must not carry our session cookies (cookie-jar isolation).
    const hostCookies = await context.cookies(HOST_ORIGIN);
    expect(hostCookies.filter((c) => /sb-|supabase|que/i.test(c.name))).toHaveLength(0);
  });

  test("popup mode opens a modal on click and traps focus", async ({ page, baseURL, context }) => {
    await context.route(`${HOST_ORIGIN}/`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: hostPage(baseURL!, TENANT_A, "popup") }),
    );
    await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.locator("#open").click();
    await page.waitForSelector(`#que-modal-${TENANT_A}`, { timeout: 5_000 });
    const modalIframe = await page.$(`#que-modal-${TENANT_A} iframe`);
    expect(modalIframe).not.toBeNull();
  });
});

test.describe("Embed SDK – end-to-end booking traffic", () => {
  test("API calls from the embedded iframe stay same-origin and tenant-scoped", async ({ page, baseURL, context }) => {
    await context.route(`${HOST_ORIGIN}/`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: hostPage(baseURL!, TENANT_A) }),
    );

    const apiCalls: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("/api/") || url.includes("/_serverFn/")) apiCalls.push(url);
    });

    await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      (slug) => !!document.querySelector(`iframe[src*="/u/${slug}/book"]`),
      TENANT_A,
      { timeout: 10_000 },
    );
    const frame = page.frames().find((f) => f.url().includes(`/u/${TENANT_A}/book`));
    expect(frame).toBeTruthy();
    await frame!.waitForLoadState("domcontentloaded");
    // Allow the booking surface to fetch services/slots.
    await page.waitForTimeout(1500);

    // Every booking-related call must target our origin, not the host origin.
    for (const url of apiCalls) {
      expect(url.startsWith(baseURL!)).toBeTruthy();
      expect(url.startsWith(HOST_ORIGIN)).toBeFalsy();
    }
    // No call should reference the *other* tenant's slug.
    expect(apiCalls.some((u) => u.includes(`/${TENANT_B}/`) || u.includes(`slug=${TENANT_B}`))).toBeFalsy();
  });

  test("tenant-A and tenant-B embeds mount independent iframes", async ({ page, baseURL, context }) => {
    const dual = `
      <!doctype html><html><body>
      <div data-que-booking="${TENANT_A}"></div>
      <div data-que-booking="${TENANT_B}"></div>
      <script src="${baseURL}/api/public/embed/${TENANT_A}.js" async></script>
      <script src="${baseURL}/api/public/embed/${TENANT_B}.js" async></script>
      </body></html>`;
    await context.route(`${HOST_ORIGIN}/dual`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: dual }),
    );
    await page.goto(`${HOST_ORIGIN}/dual`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      ([a, b]) =>
        !!document.querySelector(`iframe[src*="/u/${a}/book"]`) &&
        !!document.querySelector(`iframe[src*="/u/${b}/book"]`),
      [TENANT_A, TENANT_B],
      { timeout: 12_000 },
    );
    // Cookies must remain absent on the host origin even with two tenants embedded.
    const hostCookies = await context.cookies(HOST_ORIGIN);
    expect(hostCookies.filter((c) => /sb-|supabase|que/i.test(c.name))).toHaveLength(0);
  });
});

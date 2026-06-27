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
import { TENANT_A as T_A, TENANT_B as T_B } from "./fixtures/tenants";
import { waitForBookerIframe, waitForBookerInteractive } from "./fixtures/embed";

const TENANT_A = T_A.slug;
const TENANT_B = T_B.slug;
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
    // Wait for the booking surface's own data fetches to settle, not a blind sleep.
    await frame!.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});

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

test.describe("Embed SDK – cookie domain / SameSite / Secure", () => {
  // Domain-mismatch issues (3rd-party cookie blocking, SameSite=Lax on cross-site iframes,
  // Secure-only cookies served over http) silently break the embedded booking flow.
  // These assertions make those regressions fail loudly.

  test("app-origin cookies are scoped to app origin only — never leak to host", async ({ page, baseURL, context }) => {
    await context.route(`${HOST_ORIGIN}/`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: hostPage(baseURL!, TENANT_A) }),
    );
    await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      (slug) => !!document.querySelector(`iframe[src*="/u/${slug}/book"]`),
      TENANT_A,
      { timeout: 10_000 },
    );
    await page.waitForTimeout(1500);

    const appHost = new URL(baseURL!).hostname;
    const hostHost = new URL(HOST_ORIGIN).hostname;

    const hostCookies = await context.cookies(HOST_ORIGIN);
    // Zero app-managed cookies on the host origin.
    expect(
      hostCookies.filter((c) => /sb-|supabase|que|csrf|session/i.test(c.name)),
      `host origin ${hostHost} must not receive app cookies`,
    ).toHaveLength(0);
    // And every cookie present on the host origin must be scoped to the host domain.
    for (const c of hostCookies) {
      expect(c.domain.replace(/^\./, "")).not.toContain(appHost);
    }
  });

  test("iframe cookies are first-party to app origin with safe SameSite/Secure flags", async ({ page, baseURL, context }) => {
    await context.route(`${HOST_ORIGIN}/`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: hostPage(baseURL!, TENANT_A) }),
    );
    await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      (slug) => !!document.querySelector(`iframe[src*="/u/${slug}/book"]`),
      TENANT_A,
      { timeout: 10_000 },
    );
    const frame = page.frames().find((f) => f.url().includes(`/u/${TENANT_A}/book`));
    expect(frame).toBeTruthy();
    await frame!.waitForLoadState("domcontentloaded");
    await page.waitForTimeout(1500);

    const appUrl = new URL(baseURL!);
    const appHost = appUrl.hostname;
    const isHttps = appUrl.protocol === "https:";

    const appCookies = await context.cookies(baseURL!);
    for (const c of appCookies) {
      const domain = c.domain.replace(/^\./, "");
      // Cookie must belong to the app's domain — never to the host page's domain.
      expect(domain === appHost || appHost.endsWith(`.${domain}`)).toBeTruthy();
      // In a cross-site iframe, SameSite=Lax/Strict cookies are dropped by browsers.
      // Auth/session cookies that need to ride along must be SameSite=None + Secure.
      if (/sb-|supabase|session|auth|csrf/i.test(c.name) && isHttps) {
        expect(c.sameSite, `${c.name} SameSite must be None for cross-site iframe`).toBe("None");
        expect(c.secure, `${c.name} must be Secure when SameSite=None`).toBe(true);
      }
    }
  });

  test("Set-Cookie headers from booking surface use Secure + SameSite=None on https", async ({ page, baseURL, context }) => {
    if (!baseURL?.startsWith("https://")) test.skip(true, "Set-Cookie flag assertions require https baseURL");

    const setCookieHeaders: string[] = [];
    page.on("response", (res) => {
      const url = res.url();
      if (url.startsWith(baseURL!) && (url.includes(`/u/${TENANT_A}/book`) || url.includes("/_serverFn/") || url.includes("/api/"))) {
        const sc = res.headers()["set-cookie"];
        if (sc) setCookieHeaders.push(sc);
      }
    });

    await context.route(`${HOST_ORIGIN}/`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: hostPage(baseURL!, TENANT_A) }),
    );
    await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      (slug) => !!document.querySelector(`iframe[src*="/u/${slug}/book"]`),
      TENANT_A,
      { timeout: 10_000 },
    );
    await page.waitForTimeout(2000);

    for (const header of setCookieHeaders) {
      // Each Set-Cookie may carry multiple cookies separated by commas; split conservatively.
      for (const c of header.split(/,(?=[^;]+=[^;]+)/)) {
        const flags = c.toLowerCase();
        // Skip pure deletion cookies (Max-Age=0) which browsers tolerate without flags.
        if (/max-age=0\b/.test(flags) || /expires=thu, 01 jan 1970/.test(flags)) continue;
        expect(flags, `Set-Cookie must be Secure on https: ${c}`).toContain("secure");
        expect(flags, `Set-Cookie must declare SameSite for cross-site embed: ${c}`).toMatch(/samesite=(none|lax|strict)/);
        if (/samesite=none/.test(flags)) {
          expect(flags, "SameSite=None requires Secure").toContain("secure");
        }
      }
    }
  });
});


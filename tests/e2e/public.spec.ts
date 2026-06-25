import { test, expect } from "@playwright/test";

const PUBLIC_PATHS = [
  "/",
  "/blog",
  "/blog/welcome-to-que",
  "/docs",
  "/docs/getting-started",
  "/legal/privacy",
  "/legal/terms",
  "/legal/refunds",
  "/u/acme-studio",
  "/u/beam-co",
];

for (const path of PUBLIC_PATHS) {
  test(`public route ${path} renders with valid SEO`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res?.status(), `status for ${path}`).toBeLessThan(400);

    const title = await page.title();
    expect(title.length, `non-empty <title> on ${path}`).toBeGreaterThan(3);

    const desc = await page.locator('meta[name="description"]').first().getAttribute("content");
    expect(desc?.length ?? 0, `meta description on ${path}`).toBeGreaterThan(10);

    const ogTitle = await page.locator('meta[property="og:title"]').first().getAttribute("content");
    expect(ogTitle?.length ?? 0, `og:title on ${path}`).toBeGreaterThan(3);

    expect(errors, `no console/page errors on ${path}`).toEqual([]);
  });
}

test("sitemap.xml lists key public routes", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const body = await res.text();
  for (const p of ["/u/acme-studio", "/u/beam-co"]) {
    expect(body, `sitemap contains ${p}`).toContain(p);
  }
});

test("robots.txt is served", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("User-agent");
});

test("healthz returns ok", async ({ request }) => {
  const res = await request.get("/api/public/healthz");
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.status).toBe("ok");
});

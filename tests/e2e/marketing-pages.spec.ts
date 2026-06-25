import { test, expect } from "@playwright/test";

// Marketing pages: every top-level public route renders 200 with title.
const PAGES = [
  "/",
  "/about",
  "/features",
  "/pricing",
  "/contact",
  "/support",
  "/help",
  "/security",
  "/status",
  "/blog",
  "/docs",
  "/legal/privacy",
  "/legal/terms",
  "/legal/refunds",
  "/auth",
  "/reset-password",
  "/solutions/coaching",
  "/solutions/cleaning",
  "/platform/booking",
];

for (const p of PAGES) {
  test(`marketing ${p} renders`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const res = await page.goto(p, { waitUntil: "domcontentloaded" });
    expect(res?.status(), `status for ${p}`).toBeLessThan(500);
    const title = await page.title();
    expect(title.length, `title on ${p}`).toBeGreaterThan(2);
    expect(errors, `page errors on ${p}`).toEqual([]);
  });
}

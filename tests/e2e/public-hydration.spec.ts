import { expect, test } from "@playwright/test";
import { TENANT_A } from "./fixtures/tenants";

/**
 * Regression coverage for the muse-frontend hydration fixes (2026-12-02).
 *
 * Three distinct React #418 mechanisms were reproduced against the
 * production build and fixed:
 *  1. The tenant layout read its theme only through a useQuery whose
 *     loader-seeded cache entry is not dehydrated — SSR rendered
 *     BrandStyle + SupportChatWidget, the client's first render had
 *     neither. Fixed by returning the theme as loader data and using
 *     it as the query's initialData (src/routes/u.$slug.tsx).
 *  2. A hard 404 load hydrated with TanStack's built-in plain
 *     "Not Found" paragraph while SSR rendered the app's rich 404 —
 *     the router had no defaultNotFoundComponent (src/router.tsx), and
 *     the vanity $slug route was the only slug route without its own
 *     notFoundComponent, so its head/body diverged too
 *     (src/routes/$slug.tsx).
 *  3. The tenant login route was the tenant tree's only ssr:false
 *     route; nested under the SSR layout its outlet boundary flushed
 *     complete-but-empty and the client filled it during hydration
 *     (src/routes/u.$slug.login.tsx).
 *
 * These specs assert the observable contract: direct entry and reload
 * with zero page errors, and working controls before and after
 * hydration, at desktop and mobile widths.
 */

function watchErrors(page: import("@playwright/test").Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/Failed to load resource/.test(msg.text()))
      errors.push(msg.text());
  });
  return errors;
}

test.describe("public hydration (muse-frontend #418 regressions)", () => {
  test("book page: direct entry and reload are error-free and service selection works", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/u/${TENANT_A.slug}/book`);
    await expect(page.getByRole("heading", { name: "Book an appointment" })).toBeVisible();
    // The boot splash lifting is the app's own interactivity signal: it
    // stays up until styles are applied AND the router has resolved, so
    // a click after it lifts is a click on a hydrated control.
    await expect(page.locator("div[data-que-boot]")).toHaveCount(0, { timeout: 15_000 });
    // Selection is verified with a retrying click: a click that lands
    // inside the pre-hydration window is not replayed by React (true of
    // every SSR React app; the boot splash covers that window), so the
    // assertion is that the control takes the click and advances the
    // flow once hydration has completed — never that it stays dead.
    const service = page.getByRole("button", { name: /Consultation/ });
    await expect(async () => {
      await service.click();
      await expect(page.getByRole("heading", { name: "Choose your provider" })).toBeVisible({
        timeout: 1_500,
      });
    }).toPass({ timeout: 20_000 });
    // Provider selection advances to the day/time step. The seeded
    // provider is the fixture tenant's "Staff A" (seed-ci gives that
    // staff member Mon–Fri availability); the "Rachel Kim" this spec
    // previously expected matches no seeded staff member.
    await page.getByRole("heading", { name: "Staff A" }).click();
    // A provider with multiple eligible locations must select one before
    // the day picker is offered; with one or zero selectable locations the
    // server-resolved location keeps the flow automatic.
    const locationPicker = page.getByRole("combobox", { name: "Location" });
    if (await locationPicker.count()) {
      const locationId = await locationPicker.locator("option").nth(1).getAttribute("value");
      expect(locationId).toBeTruthy();
      await locationPicker.selectOption(locationId!);
    }
    await expect(page.getByRole("group", { name: "Choose a day" })).toBeVisible({
      timeout: 10_000,
    });
    await page.reload();
    await expect(page.getByRole("heading", { name: "Book an appointment" })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.getByRole("heading", { name: "Book an appointment" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(errors.filter((e) => e.includes("418"))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("tenant home and login: direct entry is error-free, login form is server-rendered", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`/u/${TENANT_A.slug}`);
    await expect(page.locator("h1").first()).toBeVisible();

    const response = await page.goto(`/u/${TENANT_A.slug}/login`);
    const html = (await response?.text()) ?? "";
    // The login form must be in the SSR HTML now (no ssr:false hole).
    expect(html).toContain("Customer sign in");
    await expect(page.getByRole("heading", { name: "Customer sign in" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Customer sign in" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("unclaimed slug and unknown path render the app 404 without hydration errors", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`/definitely-unclaimed-slug-mf`);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    expect(errors.filter((e) => e.includes("418"))).toEqual([]);
  });
});

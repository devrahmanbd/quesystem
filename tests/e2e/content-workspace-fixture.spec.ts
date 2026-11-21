import { expect, test } from "@playwright/test";

const contentWorkspace = "/dashboard/content?queVisualFixture=populated";
const ownerWorkspace = "/dashboard/?queVisualFixture=populated";

async function openContentWorkspace(page: import("@playwright/test").Page) {
  const runtimeFaults: string[] = [];
  page.on("pageerror", (error) => runtimeFaults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeFaults.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "que_cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
    );
  });
  await page.goto(contentWorkspace, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Publishing, pages, and capture", exact: true }),
  ).toBeVisible({ timeout: 20_000 });
  expect(
    runtimeFaults.some((fault) => /React error #520|is not iterable|tree hydrated/i.test(fault)),
    `Content workspace emitted a React initialization fault:\n${runtimeFaults.join("\n")}`,
  ).toBe(false);
}

test.describe("content workspace populated fixture", () => {
  test("exposes the governed content shortcut from the populated owner home", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ownerWorkspace, { waitUntil: "domcontentloaded" });

    // Follow-up-6: the entry is one flowing footer sentence, not a section
    // with a heading (no content data exists in the deck payload to give it
    // substance, so it stays a quiet footer line). The heading assertion
    // predates the follow-up-5 demotion and no longer matches the render.
    await expect(
      page.getByText("Posts, pages, forms, and booking touchpoints"),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "Open content", exact: true })).toHaveAttribute(
      "href",
      "/dashboard/content",
    );
    await expect(page.getByText("Release evidence still decides what can go live.")).toBeVisible();
  });

  test("renders real CMS, Pages, Newsletter, Forms, and Booking embed entry points", async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openContentWorkspace(page);

    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
    for (const linkName of ["Content", "Posts", "Pages", "Forms", "Newsletter", "Booking embed"]) {
      await expect(page.getByRole("link", { name: linkName, exact: true }).first()).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Publish", exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Audience & capture", exact: true }),
    ).toBeVisible();
    for (const destination of ["Posts", "Pages & SEO", "Newsletter", "Forms", "Booking embed"]) {
      await expect(page.getByRole("heading", { name: destination, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Open posts" })).toHaveAttribute(
      "href",
      "/dashboard/cms",
    );
    await expect(page.getByRole("link", { name: "Open pages" })).toHaveAttribute(
      "href",
      "/dashboard/pages",
    );
    await expect(page.getByRole("link", { name: "Open newsletter" })).toHaveAttribute(
      "href",
      "/dashboard/newsletter",
    );
    await expect(page.getByText("Available in source").first()).toBeVisible();
    await expect(page.getByText("Governed — release evidence required").first()).toBeVisible();
    await expect(page.getByText("Publish what moves bookings forward.")).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("content-workspace-desktop.png"),
      fullPage: true,
    });
  });

  test("contains the Content workspace at a phone width", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openContentWorkspace(page);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      )
      .toBe(true);
    const navigationTrigger = page.getByRole("button", { name: "Open workspace navigation" });
    await expect(navigationTrigger).toBeVisible();
    await navigationTrigger.focus();
    await page.keyboard.press("Enter");
    const sheetNavigation = page.getByRole("navigation", { name: "Workspace navigation" });
    await expect(sheetNavigation).toBeVisible();
    await expect(
      sheetNavigation.getByRole("link", { name: "Booking embed", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(navigationTrigger).toBeFocused();
    await expect(page.getByRole("link", { name: "Open posts" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open booking embed" })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("content-workspace-phone.png"),
      fullPage: true,
    });
  });
});

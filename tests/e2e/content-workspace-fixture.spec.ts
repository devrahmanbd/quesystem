import { expect, test } from "@playwright/test";

const contentWorkspace = "/dashboard/content?queVisualFixture=populated";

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
  await expect(page.getByRole("heading", { name: "Content", exact: true })).toBeVisible({
    timeout: 20_000,
  });
  expect(
    runtimeFaults.some((fault) => /React error #520|is not iterable|tree hydrated/i.test(fault)),
    `Content workspace emitted a React initialization fault:\n${runtimeFaults.join("\n")}`,
  ).toBe(false);
}

test.describe("content workspace populated fixture", () => {
  test("renders real CMS, Pages, Newsletter, Forms, and Booking embed entry points", async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openContentWorkspace(page);

    await expect(page.getByRole("heading", { name: "Publish", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Capture", exact: true })).toBeVisible();
    for (const destination of ["Posts", "Pages", "Newsletter", "Forms", "Booking embed"]) {
      await expect(page.getByRole("heading", { name: destination })).toBeVisible();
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
    await expect(page.getByText("Publish what moves bookings forward.")).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("content-workspace-desktop.png"),
      fullPage: true,
    });
  });

  test("contains the Content workspace at a phone width", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openContentWorkspace(page);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      )
      .toBe(true);
    await expect(page.getByRole("link", { name: "Open posts" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open booking embed" })).toBeVisible();
  });
});

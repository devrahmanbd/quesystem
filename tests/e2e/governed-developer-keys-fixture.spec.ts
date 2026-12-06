import { expect, test } from "@playwright/test";

const DASHBOARD_FIXTURE_PATH = "/dashboard/developers?queVisualFixture=populated";
const LOCAL_BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL ?? process.env.BASE_URL ?? "http://localhost:3000";

async function openFixture(page: import("@playwright/test").Page) {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") faults.push(message.text());
  });
  await page.addInitScript(() => window.localStorage.setItem("que.cookie-consent", "essential"));
  await page.goto(new URL(DASHBOARD_FIXTURE_PATH, LOCAL_BASE_URL).toString());
  await expect(page.getByTestId("governed-developer-keys-fixture")).toBeVisible({
    timeout: 10_000,
  });
  return faults;
}

test.describe("governed developer-key console — local fixture only", () => {
  test("states the external-access boundary and exposes redacted non-mutating records on desktop", async ({
    page,
  }) => {
    const faults = await openFixture(page);

    await expect(
      page.getByRole("heading", { name: "Lifecycle evidence, not API access" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "External access remains disabled" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /no identity, secret, digest, endpoint, provider, webhook target, or mutable action/i,
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        /No public API, SDK, MCP, webhook, queue, cron, retry, or automation can be used/i,
      ),
    ).toBeVisible();
    await expect(page.getByText("Issued — API disabled").first()).toBeVisible();
    await expect(
      page.getByTestId("governed-developer-keys-fixture").getByRole("button"),
    ).toHaveCount(0);
    expect(faults).toEqual([]);
  });

  test("keeps redacted credential state readable without horizontal overflow at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const faults = await openFixture(page);

    const fixture = page.getByTestId("governed-developer-keys-fixture");
    await expect(fixture).toBeVisible();
    await expect(page.getByRole("heading", { name: "Credential state" })).toBeVisible();
    await expect(page.getByText(/Prefix only: que_dev_/).first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(faults).toEqual([]);
  });
});

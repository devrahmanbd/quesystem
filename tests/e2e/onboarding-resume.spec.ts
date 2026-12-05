import { expect, test } from "@playwright/test";
import { preAcceptCookies, signIn } from "./fixtures/auth";

const email = process.env.QUE_E2E_ONBOARDING_EMAIL;
const password = process.env.QUE_E2E_ONBOARDING_PASSWORD;
const slug = process.env.QUE_E2E_ONBOARDING_SLUG;
test.use({ trace: "off", screenshot: "off", video: "off", viewport: { width: 390, height: 844 } });

test("new owner resumes saved setup on reload and finds the configured service in public booking", async ({
  browser,
}) => {
  test.skip(
    !email || !password || !slug,
    "Requires a fresh disposable staging account and unique workspace slug.",
  );
  test.setTimeout(75_000);
  const owner = await browser.newPage();
  const visitor = await browser.newPage();
  await preAcceptCookies(visitor);
  await signIn(owner, email!, password!);
  await owner.goto("/dashboard/onboarding");
  await expect(owner.getByRole("button", { name: "Continue" })).toBeDisabled();
  await owner.getByLabel("Company name").fill(slug!);
  await owner.getByLabel("URL slug").fill("invalid slug!");
  await expect(owner.getByRole("button", { name: "Continue" })).toBeDisabled();
  await owner.getByLabel("URL slug").fill(slug!);
  await owner.getByRole("button", { name: "Continue" }).click();
  await expect(owner.getByLabel("Service name")).toBeVisible();

  await owner.reload();
  await expect(owner.getByLabel("Service name")).toBeVisible();
  await expect(owner.getByLabel("Company name")).toHaveCount(0);
  await owner.getByLabel("Service name").fill("QA onboarding consultation");
  await owner.getByLabel("Duration (min)").fill("35");
  await owner.getByLabel("Price (cents)").fill("2900");
  await owner.getByRole("button", { name: "Continue" }).click();
  await expect(owner.getByLabel("Staff display name")).toBeVisible();

  await owner.reload();
  await owner.getByLabel("Staff display name").fill("QA onboarding team");
  await owner.getByRole("button", { name: "Continue" }).click();
  await expect(owner.getByRole("heading", { name: "Review your booking setup" })).toBeVisible();
  await owner.reload();
  await expect(owner.getByRole("link", { name: "Set staff availability" })).toBeVisible();
  await expect(owner.getByRole("link", { name: "Manage locations" })).toBeVisible();
  await expect(owner.getByText("Live Now", { exact: true })).toHaveCount(0);
  await owner.getByRole("link", { name: "Manage locations" }).click();
  await owner.getByRole("button", { name: "Add location" }).first().click();
  await owner.getByLabel("Location name").fill("QA onboarding studio");
  await owner.getByRole("button", { name: "Save location" }).click();
  await expect(owner.getByText("QA onboarding studio", { exact: true })).toBeVisible();
  await owner.reload();
  await expect(owner.getByText("QA onboarding studio", { exact: true })).toBeVisible();

  await owner.goto("/dashboard/staff-overrides");
  await owner
    .getByRole("region", { name: "Choose a staff member" })
    .getByRole("combobox")
    .selectOption({ label: "QA onboarding team" });
  const hours = owner.locator("section").filter({
    has: owner.getByRole("heading", { name: "Weekly availability", exact: true }),
  });
  const offeredDay = new Date(Date.now() + 2 * 86400000);
  await hours.getByRole("button", { name: "Add entry" }).click();
  await hours.getByRole("combobox").selectOption(String(offeredDay.getUTCDay()));
  await hours.getByLabel("Start time").fill("09:00");
  await hours.getByLabel("End time").fill("17:00");
  await hours.getByRole("button", { name: "Save entry" }).click();
  await expect(hours.getByText(/09:00–17:00/)).toBeVisible();

  await visitor.goto(`/u/${slug}/book`);
  await visitor.waitForLoadState("networkidle");
  await expect(
    visitor.getByRole("heading", { name: "QA onboarding consultation", exact: true }),
  ).toBeVisible();
  await visitor.getByRole("button", { name: /QA onboarding consultation.*35 min/ }).click();
  await visitor.getByRole("button", { name: "QA onboarding team", exact: true }).click();
  const calendar = visitor.getByRole("group", { name: "Choose a day" });
  const dayLabel = new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(offeredDay);
  let dateButton = calendar.getByRole("button", { name: dayLabel, exact: true });
  if (!(await dateButton.count())) {
    await calendar.getByRole("button", { name: "Next month" }).click();
    dateButton = calendar.getByRole("button", { name: dayLabel, exact: true });
  }
  await dateButton.click();
  await expect(
    visitor.getByRole("radiogroup", { name: "Choose a time" }).getByRole("radio").first(),
  ).toBeVisible();
  await owner.close();
  await visitor.close();
});

import { expect, test } from "@playwright/test";

// Session comes from the setup project's owner state: this spec's
// subject is the calendar, not sign-in, and every UI sign-in draws
// on the auth guard's 5-per-15-min budget for that email+IP, which
// the full suite exhausted in CI (run 47639297748).
test.use({ timezoneId: "Pacific/Honolulu", storageState: "tests/.artifacts/owner.json" });

test("all six Calendar views preserve the selected company day and its bookings", async ({
  page,
}) => {
  await page.goto("/dashboard/calendar");
  const calendar = page.getByRole("region", { name: "Calendar", exact: true });
  const switcher = calendar.getByRole("group", { name: "Calendar view" });
  // Stitch composition: Day leads. Open Month to navigate to the fixture
  // month (bookings live in November 2026) without assuming the browser
  // clock and company clock agree.
  const day = switcher.getByRole("button", { name: "Day", exact: true });
  await expect(day).toHaveAttribute("aria-pressed", "true");
  const month = switcher.getByRole("button", { name: "Month", exact: true });
  await month.click();
  await expect(month).toHaveAttribute("aria-pressed", "true");

  // Desktop Stitch fidelity Task 3: the period label is the date-nav
  // group label (.ws-cal__period, contract h4 role), not a section H2.
  const heading = calendar.locator(".ws-cal__period");
  const monthLabel = await heading.innerText();
  const displayed = new Date(`${monthLabel} 1`);
  expect(Number.isNaN(displayed.getTime())).toBe(false);
  const offset = (displayed.getFullYear() - 2026) * 12 + displayed.getMonth() - 10;
  expect(Math.abs(offset), "fixture month must be within 24 months").toBeLessThan(24);
  for (let step = 0; step < Math.abs(offset); step++) {
    await calendar
      .getByRole("button", { name: offset > 0 ? "Previous month" : "Next month" })
      .click();
  }
  await expect(heading).toHaveText("November 2026");
  const cell = calendar.getByRole("button", { name: /^Friday, November 20, 2026, [1-9]/ });
  await cell.click();

  const agenda = calendar.locator(".ws-cal__agenda");
  await expect(agenda.getByRole("heading")).toHaveText("Friday, November 20, 2026");
  const times = agenda.locator("time[datetime]");
  await expect(times.first()).toBeVisible();
  const expected = await times.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("datetime")),
  );

  async function openView(label: string) {
    const control = switcher.getByRole("button", { name: label, exact: true });
    await control.focus();
    await page.keyboard.press("Enter");
    await expect(control).toHaveAttribute("aria-pressed", "true");
  }

  for (const [view, days] of [
    ["Week", 7],
    ["3 days", 3],
  ] as const) {
    await openView(view);
    const columns = calendar.locator(".ws-cal__week-grid").getByRole("button");
    await expect(columns).toHaveCount(days);
    await expect(times).toHaveCount(expected.length);
    const first = await columns.first().getAttribute("aria-label");
    await columns.last().click();
    await expect(columns.first()).toHaveAttribute("aria-label", first!);
    await columns
      .and(calendar.getByRole("button", { name: /^Friday, November 20, 2026,/ }))
      .click();
  }

  await openView("Day");
  // Day period label is the short day title; the full day title is the
  // agenda heading asserted above.
  await expect(heading).toHaveText("Fri, Nov 20, 2026");
  // Desktop Day is the Task 3 time-grid: bookings are grid blocks,
  // not lane rows (lanes are the mobile Day layout).
  await expect(calendar.locator(".ws-cal__day-grid .ws-cal__booking")).toHaveCount(expected.length);

  await openView("Team Timeline");
  const timeline = calendar.getByRole("region", { name: "Team booking timeline" });
  await expect(timeline.getByRole("button")).toHaveCount(expected.length);
  await timeline.getByRole("button").first().press("Enter");
  const bookingDetails = page.getByRole("dialog").filter({
    has: page.getByRole("link", { name: "Manage bookings" }),
  });
  await expect(bookingDetails).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bookingDetails).toBeHidden();

  await openView("Agenda");
  await expect(calendar.locator(".ws-cal__week-grid, .ws-cal__grid, .ws-cal__lanes")).toHaveCount(
    0,
  );
  await expect(times).toHaveCount(expected.length);
  expect(
    await times.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("datetime"))),
  ).toEqual(expected);

  await openView("Month");
  await expect(cell).toHaveAttribute("aria-pressed", "true");
});

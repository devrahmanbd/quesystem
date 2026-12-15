import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

/**
 * Recovery + waitlist acceptance (Phase 01, disposable stack).
 *
 * Replacement for the deleted recovery-waitlist-staging.spec.ts,
 * whose marker could only be provisioned against the removed
 * staging stack. The Phase 01 runner now provisions the same
 * recovery task + waitlist offer rows on the run's isolated
 * disposable fixture tenant and passes the marker through
 * QUE_E2E_RECOVERY_WAITLIST_MARKER: the owner sees the recorded
 * recovery task with its manual actions, the released-slot board,
 * and the waitlist offer projection (six safe fields, expiry shown,
 * no delivery claims, no token/contact fields); staff are denied
 * those surfaces.
 */
const marker = process.env.QUE_E2E_RECOVERY_WAITLIST_MARKER;

test("owner sees recorded recovery and waitlist items while staff lacks those workspace surfaces", async ({
  browser,
}) => {
  test.skip(!marker, "Requires disposable recovery and waitlist rows from the Phase 01 runner.");
  const owner = await browser.newPage();
  await signIn(owner, TENANT_A.ownerEmail);
  await owner.goto("/dashboard/recovery");
  await expect(owner.getByRole("heading", { name: "Recovery", exact: true })).toBeVisible();
  await expect(owner.getByText(marker!, { exact: true })).toBeVisible();
  await expect(
    owner.getByRole("heading", { name: "Manual actions, honestly recorded" }),
  ).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Released slots" })).toBeVisible();
  await expect(owner.getByRole("button", { name: "Complete" }).first()).toBeVisible();
  await owner.goto("/dashboard/bookings");

  const waitlist = owner
    .locator("details")
    .filter({ has: owner.locator("summary").filter({ hasText: /^Waitlist$/ }) });
  const projectionPromise = owner.waitForResponse(async (response) => {
    if (!response.url().includes("/_serverFn/") || response.status() !== 200) return false;
    const body = await response.text().catch(() => "");
    return body.includes(marker!) && body.includes("offer_expires_at");
  });
  await waitlist.locator("summary").click();
  const entry = waitlist.getByRole("listitem").filter({ hasText: marker });
  await expect(entry.getByText("Offer recorded", { exact: true })).toBeVisible();
  await expect(entry.getByText(/Offer expiry/)).toBeVisible();
  expect(await entry.innerText()).not.toMatch(/SMS sent|email sent|delivered/i);
  const projection = await (await projectionPromise).text();
  for (const field of [
    "id",
    "customer_name",
    "service_id",
    "status",
    "offer_expires_at",
    "party_size",
  ]) {
    expect(projection).toContain(`"${field}"`);
  }
  for (const field of ["notify_token", "customer_phone", "customer_email"]) {
    expect(projection).not.toContain(`"${field}"`);
  }
  await owner.close();

  const staff = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(staff, TENANT_A.staffEmail!);
  await staff.goto("/dashboard/recovery");
  await expect(staff.getByText(marker!, { exact: true })).toHaveCount(0);
  await expect(staff.getByText("Owner-only · Actions audited")).toBeVisible();
  await expect(staff.getByRole("heading", { name: "Released slots" })).toHaveCount(0);
  await expect(staff.getByRole("heading", { name: "Recovery access unavailable" })).toBeVisible();
  await staff.goto("/dashboard/bookings");
  await expect(staff.getByRole("searchbox", { name: "Search bookings" })).toBeVisible();
  await expect(staff.locator("summary").filter({ hasText: /^Waitlist$/ })).toHaveCount(0);
  await staff.close();
});

import { expect, test } from "@playwright/test";
import * as fs from "node:fs";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

/**
 * Booking queue completeness — live verification (Task A).
 *
 * Standalone verification spec (not part of the Phase 01 required
 * suite): runs only when QUE_E2E_QUEUE_VERIFY=1, against a tenant
 * provisioned by scripts/qa/phase01/provision.ts (>100 future
 * bookings). TENANT_A is pointed at that run's isolated tenant via
 * the QUE_E2E_TENANT_A_* env the provisioner emits.
 *
 * Asserts the REAL queue path (the dashboard Bookings page over the
 * listMyBookings server function): the header total equals the
 * persisted booking count, walking "Load more bookings" renders
 * every booking exactly once, and the near-term named fixtures —
 * the rows the pre-fix DESC + 100-cap read dropped — are present.
 * The rendered name set is written to QUE_E2E_QUEUE_OUT (when set)
 * for comparison against the persisted database set.
 */
const enabled = process.env.QUE_E2E_QUEUE_VERIFY === "1";
const tag = process.env.QUE_E2E_OPERATOR_BOOKING_TAG ?? "";
const outPath = process.env.QUE_E2E_QUEUE_OUT ?? "";

test("owner booking queue walks the entire persisted queue exactly once", async ({ page }) => {
  test.skip(!enabled || !tag, "Set QUE_E2E_QUEUE_VERIFY=1 with a provisioned run tenant.");
  test.setTimeout(240_000);

  await signIn(page, TENANT_A.ownerEmail);
  await page.goto("/dashboard/bookings");

  const header = page.getByText(/Showing \d+ of \d+ bookings/);
  await expect(header).toBeVisible({ timeout: 30_000 });

  async function headerCounts(): Promise<{ shown: number; total: number }> {
    const text = (await header.textContent()) ?? "";
    const m = text.match(/Showing (\d+) of (\d+) bookings/);
    if (!m) throw new Error(`queue header not parseable: ${text}`);
    return { shown: Number(m[1]), total: Number(m[2]) };
  }

  const first = await headerCounts();
  expect(first.total).toBeGreaterThan(100);

  // Walk every page via the real consumer control.
  const loadMore = page.getByRole("button", { name: "Load more bookings" });
  for (let i = 0; i < 12; i++) {
    const before = await headerCounts();
    if (before.shown >= before.total) break;
    await expect(loadMore).toBeVisible();
    await loadMore.click();
    await expect
      .poll(async () => (await headerCounts()).shown, { timeout: 30_000 })
      .toBeGreaterThan(before.shown);
  }
  const final = await headerCounts();
  expect(final.shown).toBe(final.total);
  await expect(loadMore).toHaveCount(0);

  // Collect the rendered fixture booking names from the queue
  // table's name cells (exact full-name matches only — the page
  // composes other panels from the same bookings, so the queue is
  // identified by its table cells, and the comparison is on the
  // unique set: a queue that rendered one booking twice and dropped
  // another would produce a set smaller than the total).
  const rendered = await page.evaluate((prefix) => {
    const pattern = new RegExp(
      `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(Bulk \\d{3}|\\d|Staff Pending|Customer Lifecycle|Released Donor)$`,
    );
    const names: string[] = [];
    for (const cell of document.querySelectorAll("td")) {
      const text = (cell.textContent ?? "").trim();
      if (pattern.test(text)) names.push(text);
    }
    return names;
  }, `${tag} `);

  const unique = new Set(rendered);
  expect(unique.size).toBe(final.total);

  // The near-term named fixtures must be rendered — under the pre-fix
  // read (scheduled_at DESC, cap 100) every one of them fell outside
  // the returned window for this fixture volume.
  for (const suffix of ["0", "1", "Staff Pending", "Customer Lifecycle", "Released Donor"]) {
    expect(unique.has(`${tag} ${suffix}`)).toBe(true);
  }

  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify([...unique].sort(), null, 2));
  }
});

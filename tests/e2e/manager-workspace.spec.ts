import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "./fixtures/auth";
import { PASSWORD, TENANT_A } from "./fixtures/tenants";

const dbUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const localDatabase = Boolean(
  dbUrl && ["localhost", "127.0.0.1"].includes(new URL(dbUrl).hostname),
);

test("Manager accepts a scoped invitation and sees only the assigned branch", async ({
  browser,
  baseURL,
}, testInfo) => {
  test.skip(!localDatabase || !serviceKey, "Requires the isolated local QUE fixture stack.");
  if (
    !dbUrl ||
    !serviceKey ||
    !baseURL ||
    !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname)
  ) {
    throw new Error("This test only creates fixtures on the isolated local QUE app.");
  }
  test.setTimeout(90_000);

  const admin = createClient(dbUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const marker = randomUUID().slice(0, 8);
  const email = `manager-${marker}@example.invalid`;
  const assigned = randomUUID();
  const outside = randomUUID();
  const ownBooking = randomUUID();
  const otherBooking = randomUUID();
  const ownerContext = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
  const managerContext = await browser.newContext();
  let userId: string | undefined;

  try {
    const company = await admin
      .from("companies")
      .select("id, timezone")
      .eq("slug", TENANT_A.slug)
      .single();
    expect(company.error).toBeNull();
    if (!company.data) throw new Error("The local owner company is missing.");
    const companyId = company.data.id;
    const manager = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    expect(manager.error).toBeNull();
    userId = manager.data.user?.id;
    expect(userId).toBeTruthy();
    const locations = await admin.from("locations").insert([
      { id: assigned, company_id: companyId, name: `Assigned workspace ${marker}` },
      { id: outside, company_id: companyId, name: `Outside workspace ${marker}` },
    ]);
    expect(locations.error).toBeNull();
    const appointment = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const dateFields = new Intl.DateTimeFormat("en", {
      timeZone: company.data.timezone ?? "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(appointment);
    const day = ["year", "month", "day"]
      .map((part) => dateFields.find((value) => value.type === part)?.value)
      .join("-");
    const inserted = await admin.from("bookings").insert([
      {
        id: ownBooking,
        company_id: companyId,
        location_id: assigned,
        customer_name: "Assigned appointment",
        scheduled_at: appointment.toISOString(),
      },
      {
        id: otherBooking,
        company_id: companyId,
        location_id: outside,
        customer_name: "Excluded appointment",
        scheduled_at: appointment.toISOString(),
      },
    ]);
    expect(inserted.error).toBeNull();

    const owner = await ownerContext.newPage();
    await owner.goto("/dashboard/staff");
    await owner.getByRole("button", { name: "Invite manager", exact: true }).click();
    await owner.getByLabel("Manager email").fill(email);
    await owner.getByLabel("Operational scope").selectOption(assigned);
    await owner.getByRole("button", { name: "Create invitation" }).click();
    const link = owner.getByLabel("Invitation link");
    await expect(link).toHaveValue(/\/join-manager#/);
    const invitation = await link.inputValue();

    const page = await managerContext.newPage();
    await signIn(page, email);
    await page.goto(invitation);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page).toHaveURL(/\/manager$/);
    await expect(page.getByRole("heading", { name: "Branch Overview" })).toBeVisible();
    await expect(page.getByText(`Assigned workspace ${marker}`, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Business Settings", exact: true })).toHaveCount(0);
    for (const [slug, heading] of [
      ["calendar", "Calendar"],
      ["customers", "Customers"],
      ["services", "Services"],
      ["team", "Team"],
      ["availability", "Availability"],
    ]) {
      await page.goto(`/manager/${slug}`);
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/manager/bookings");
      await page.getByLabel("Date", { exact: true }).fill(day);
      await expect(page.getByText("Assigned appointment", { exact: true })).toBeVisible();
      await expect(page.getByText("Excluded appointment", { exact: true })).toHaveCount(0);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(0);
      await testInfo.attach(`manager-bookings-${width}`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    }
  } finally {
    await ownerContext.close();
    await managerContext.close();
    await admin.from("bookings").delete().in("id", [ownBooking, otherBooking]);
    await admin.from("invite_tokens").delete().eq("email", email);
    await admin.from("locations").delete().in("id", [assigned, outside]);
    if (userId) await admin.auth.admin.deleteUser(userId);
  }
});

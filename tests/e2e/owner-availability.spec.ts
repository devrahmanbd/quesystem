import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

const staffId = process.env.QUE_E2E_AVAILABILITY_STAFF_ID;
test.use({ timezoneId: "Pacific/Honolulu", viewport: { width: 390, height: 844 } });

test("owner can add, change and remove staff time off in the company time zone", async ({
  page,
}) => {
  test.skip(!staffId, "Requires a disposable team member from the Phase 01 runner.");
  await signIn(page, TENANT_A.ownerEmail);
  await page.goto("/dashboard/staff-overrides");
  await expect(page).toHaveURL(/\/dashboard\/availability$/);
  await expect(page.getByRole("heading", { name: "Availability", exact: true })).toBeVisible();
  const chooseStaff = page
    .getByRole("region", { name: "Choose a staff member" })
    .getByRole("combobox");
  await chooseStaff.selectOption(staffId!);
  const panel = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Time off", exact: true }) });
  await expect(panel.getByText(/use the company time zone/)).toBeVisible();
  await expect(panel.getByText(/use the company time zone/)).not.toContainText("Pacific/Honolulu");
  const marker = `QA time off ${Date.now()}`;
  await panel.getByRole("button", { name: "Add entry" }).click();
  await panel.getByLabel("Starts").fill("2027-01-15T07:13");
  await panel.getByLabel("Ends").fill("2027-01-15T08:14");
  await panel.getByLabel("Reason").fill(marker);
  await panel.getByRole("button", { name: "Save entry" }).click();
  const row = panel.getByRole("listitem").filter({ hasText: marker });
  await expect(row).toContainText("2027-01-15 07:13");
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(panel.getByLabel("Starts")).toHaveValue("2027-01-15T07:13");
  await panel.getByLabel("Ends").fill("2027-01-15T08:29");
  await panel.getByRole("button", { name: "Save entry" }).click();
  await expect(row).toContainText("2027-01-15 08:29");

  await page.reload();
  await chooseStaff.selectOption(staffId!);
  await expect(row).toContainText("2027-01-15 07:13");
  await expect(row).toContainText("2027-01-15 08:29");
  await row.getByRole("button", { name: "Remove", exact: true }).click();
  await row.getByRole("button", { name: "Confirm removal" }).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await chooseStaff.selectOption(staffId!);
  await expect(panel.getByRole("button", { name: "Add entry" })).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("public booking persists round-robin and collective assignments at the offered location", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const { randomUUID } = await import("node:crypto");
  const { createClient } = await import("@supabase/supabase-js");
  const dbUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const isLoopback = (url?: string) =>
    url && ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  test.skip(
    !isLoopback(dbUrl) || !isLoopback(baseURL) || !key,
    "Requires the disposable local app and database.",
  );
  const page = await browser.newPage({ baseURL, timezoneId: "UTC" });
  const admin = createClient(dbUrl!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const marker = randomUUID().slice(0, 8);
  const ownerEmail = `assignment-${marker}@example.invalid`;
  const ownerPassword = `${randomUUID()}!Aa0`;
  const owner = await admin.auth.admin.createUser({
    email: ownerEmail,
    password: ownerPassword,
    email_confirm: true,
  });
  expect(owner.error).toBeNull();
  const ownerId = owner.data.user!.id;
  const operatorUsers: string[] = [];
  const companyId = randomUUID();
  const serviceId = randomUUID();
  const collectiveId = randomUUID();
  const locationA = randomUUID();
  const locationB = randomUUID();
  const staffA = randomUUID();
  const staffB = randomUUID();
  const teammate = randomUUID();
  const slug = `assignment-${marker}`;
  const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);

  try {
    expect(
      (
        await admin.from("companies").insert({
          id: companyId,
          owner_id: ownerId,
          slug,
          name: "Assignment test",
          timezone: "UTC",
          is_published: true,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await admin.from("locations").insert([
          { id: locationA, company_id: companyId, name: "Morning location" },
          { id: locationB, company_id: companyId, name: "Afternoon location" },
        ])
      ).error,
    ).toBeNull();
    expect(
      (
        await admin.from("staff_members").insert([
          {
            id: staffA,
            company_id: companyId,
            location_id: locationA,
            display_name: "Morning professional",
          },
          {
            id: staffB,
            company_id: companyId,
            location_id: locationB,
            display_name: "Afternoon professional",
          },
        ])
      ).error,
    ).toBeNull();
    expect(
      (
        await admin.from("services").insert({
          id: serviceId,
          company_id: companyId,
          name: "Round-robin appointment",
          duration_minutes: 30,
          assignment_mode: "round_robin",
          assigned_staff_ids: [staffA, staffB],
          is_active: true,
        })
      ).error,
    ).toBeNull();
    const weekdays = Array.from({ length: 7 }, (_, weekday) => weekday);
    expect(
      (
        await admin.from("staff_availability").insert(
          weekdays.flatMap((weekday) => [
            { staff_id: staffA, weekday, start_time: "09:00", end_time: "12:00" },
            { staff_id: staffB, weekday, start_time: "13:00", end_time: "17:00" },
          ]),
        )
      ).error,
    ).toBeNull();
    expect(
      (
        await admin.from("location_business_hours").insert(
          weekdays.flatMap((weekday) => [
            {
              company_id: companyId,
              location_id: locationA,
              weekday,
              start_time: "10:00",
              end_time: "11:00",
            },
            {
              company_id: companyId,
              location_id: locationB,
              weekday,
              start_time: "14:00",
              end_time: "15:00",
            },
          ]),
        )
      ).error,
    ).toBeNull();

    expect(
      (
        await admin.from("staff_members").insert({
          id: teammate,
          company_id: companyId,
          location_id: locationB,
          display_name: "Collective teammate",
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await admin.from("staff_availability").insert(
          weekdays.map((weekday) => ({
            staff_id: teammate,
            weekday,
            start_time: "14:30",
            end_time: "15:00",
          })),
        )
      ).error,
    ).toBeNull();
    expect(
      (
        await admin.from("services").insert({
          id: collectiveId,
          company_id: companyId,
          name: "Collective appointment",
          duration_minutes: 30,
          assignment_mode: "collective",
          assigned_staff_ids: [staffB, teammate],
          is_active: true,
        })
      ).error,
    ).toBeNull();

    await page.goto(`/u/${slug}/book?date=${date}&lang=en`);
    await page.getByRole("button", { name: /Round-robin appointment/ }).click();
    await page.getByRole("button", { name: "Any available", exact: true }).click();
    await expect(page.getByRole("radio")).toHaveCount(0);
    const location = page.getByLabel("Location", { exact: true });
    await location.selectOption(locationA);
    await page.getByLabel("Your timezone").selectOption("UTC");
    const morning = page.getByRole("radio", { name: /10:00/ });
    await morning.click();
    await expect(morning).toHaveAttribute("aria-checked", "true");

    await location.selectOption(locationB);
    await expect(morning).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();
    await page.getByRole("radio", { name: /2:00|14:00/ }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Full name").fill("Location selection fixture");
    await page.getByRole("button", { name: "Confirm booking", exact: true }).click();
    await expect
      .poll(async () => {
        const { data, error } = await admin
          .from("bookings")
          .select("staff_id, assigned_staff_ids, location_id, scheduled_at")
          .eq("company_id", companyId)
          .eq("service_id", serviceId)
          .maybeSingle();
        if (error) throw error;
        return data && { ...data, scheduled_at: new Date(data.scheduled_at).toISOString() };
      })
      .toEqual({
        staff_id: staffB,
        assigned_staff_ids: [staffB],
        location_id: locationB,
        scheduled_at: `${date}T14:00:00.000Z`,
      });

    await page.goto(`/u/${slug}/book?date=${date}&lang=en`);
    await page.getByRole("button", { name: /Collective appointment/ }).click();
    const team = page.getByRole("region", { name: "Required team" });
    await expect(team.getByText("Afternoon professional")).toBeVisible();
    await expect(team.getByText("Collective teammate")).toBeVisible();
    await team.getByRole("button", { name: "Continue with team" }).click();
    await expect(page.getByLabel("Location", { exact: true })).toHaveCount(0);
    await page.getByLabel("Your timezone").selectOption("UTC");
    await expect(page.getByRole("radio")).toHaveCount(1);
    await page.getByRole("radio", { name: /2:30|14:30/ }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Full name").fill("Collective selection fixture");
    await page.getByRole("button", { name: "Confirm booking", exact: true }).click();
    await expect
      .poll(async () => {
        const { data, error } = await admin
          .from("bookings")
          .select("staff_id, assigned_staff_ids, location_id, scheduled_at")
          .eq("company_id", companyId)
          .eq("service_id", collectiveId)
          .maybeSingle();
        if (error) throw error;
        return (
          data && {
            ...data,
            assigned_staff_ids: [...(data.assigned_staff_ids ?? [])].sort(),
            scheduled_at: new Date(data.scheduled_at).toISOString(),
          }
        );
      })
      .toEqual({
        staff_id: staffB,
        assigned_staff_ids: [staffB, teammate].sort(),
        location_id: locationB,
        scheduled_at: `${date}T14:30:00.000Z`,
      });

    await signIn(page, ownerEmail, ownerPassword);
    await page.goto("/dashboard/locations");
    await page.getByRole("button", { name: /Morning location/ }).click();
    const locationHours = page
      .getByRole("heading", { name: "Location business hours" })
      .locator("../..");
    const monday = locationHours.getByRole("listitem").filter({ hasText: "Monday" });
    await monday.getByRole("button", { name: "Edit" }).click();
    await locationHours.getByLabel("Closed all day").check();
    await locationHours.getByRole("button", { name: "Save entry" }).click();
    await expect(monday).toContainText("Closed");
    const closed = await admin
      .from("location_business_hours")
      .select("is_closed, start_time, end_time")
      .eq("location_id", locationA)
      .eq("weekday", 1)
      .single();
    expect(closed.error).toBeNull();
    expect(closed.data).toEqual({ is_closed: true, start_time: null, end_time: null });
    await monday.getByRole("button", { name: "Remove" }).click();
    await monday.getByRole("button", { name: "Confirm removal" }).click();
    await expect(monday).toHaveCount(0);

    await page.goto("/dashboard/availability");
    await page
      .getByRole("region", { name: "Choose a staff member" })
      .getByRole("combobox")
      .selectOption(staffA);
    await page.getByLabel("Weekly availability scope").selectOption(locationA);
    const staffHours = page
      .getByRole("heading", { name: "Weekly availability", exact: true })
      .locator("../..");
    await staffHours.getByRole("button", { name: "Add entry" }).click();
    await staffHours.getByRole("combobox").selectOption("1");
    await staffHours.getByLabel("Start time").fill("10:30");
    await staffHours.getByLabel("End time").fill("11:30");
    await staffHours.getByRole("button", { name: "Save entry" }).click();
    await expect(staffHours.getByRole("listitem")).toContainText("10:30");
    const storedHours = await admin
      .from("staff_availability")
      .select("start_time, end_time")
      .eq("staff_id", staffA)
      .eq("location_id", locationA)
      .eq("weekday", 1)
      .single();
    expect(storedHours.error).toBeNull();
    expect(storedHours.data).toEqual({ start_time: "10:30:00", end_time: "11:30:00" });

    await page.goto("/dashboard/bookings/new");
    await page.getByLabel("Service", { exact: true }).selectOption(collectiveId);
    await expect(
      page.getByRole("region", { name: "Required team" }).getByText("Collective teammate"),
    ).toBeVisible();
    const operatorDate = new Date(Date.now() + 11 * 86400000).toISOString().slice(0, 10);
    await page.getByLabel("Date", { exact: true }).fill(operatorDate);
    await page.getByLabel(/Time \(UTC\)/).selectOption({ label: "14:30" });
    await page.getByLabel("Customer name").fill("Owner collective booking fixture");
    await page.getByRole("button", { name: "Create booking", exact: true }).click();
    await expect(page.getByText(/Booking created\. Reference/)).toBeVisible();
    const ownerBooking = await admin
      .from("bookings")
      .select("assigned_staff_ids, location_id, status")
      .eq("company_id", companyId)
      .eq("customer_name", "Owner collective booking fixture")
      .single();
    expect(ownerBooking.error).toBeNull();
    expect(ownerBooking.data?.assigned_staff_ids?.slice().sort()).toEqual(
      [staffB, teammate].sort(),
    );
    expect(ownerBooking.data?.location_id).toBe(locationB);
    expect(ownerBooking.data?.status).toBe("confirmed");

    for (const role of ["manager", "staff"] as const) {
      const email = `assignment-${role}-${marker}@example.invalid`;
      const created = await admin.auth.admin.createUser({
        email,
        password: ownerPassword,
        email_confirm: true,
      });
      expect(created.error).toBeNull();
      const userId = created.data.user!.id;
      operatorUsers.push(userId);
      const isManager = role === "manager";
      const expectedLocation = isManager ? locationB : locationA;
      const expectedStaff = isManager ? staffB : staffA;
      expect(
        (
          await admin.from("company_members").insert({
            company_id: companyId,
            user_id: userId,
            role,
            ...(isManager ? { manager_scope: "location", manager_location_id: locationB } : {}),
          })
        ).error,
      ).toBeNull();
      if (!isManager) {
        expect(
          (
            await admin
              .from("user_roles")
              .upsert({ user_id: userId, role }, { onConflict: "user_id,role" })
          ).error,
        ).toBeNull();
        expect(
          (await admin.from("staff_members").update({ user_id: userId }).eq("id", staffA)).error,
        ).toBeNull();
      }
      const operatorPage = await browser.newPage({ baseURL });
      try {
        await signIn(operatorPage, email, ownerPassword);
        await operatorPage.goto(isManager ? "/manager/bookings/new" : "/dashboard/bookings/new");
        const service = operatorPage.getByLabel("Service", { exact: true });
        if (!isManager) {
          await expect(service.getByRole("option", { name: "Collective appointment" })).toHaveCount(
            0,
          );
        }
        await service.selectOption(serviceId);
        await operatorPage.getByLabel("Professional", { exact: true }).selectOption("any");
        const date = new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10);
        await operatorPage.getByLabel("Date", { exact: true }).fill(date);
        const time = operatorPage.getByLabel(/Time \(UTC\)/);
        await expect(time.getByRole("option").nth(1)).toBeAttached();
        await time.selectOption({ index: 1 });
        const customer = `${role} round-robin fixture`;
        await operatorPage.getByLabel("Customer name").fill(customer);
        await operatorPage.getByRole("button", { name: "Create booking", exact: true }).click();
        await expect(operatorPage.getByText(/Booking created/)).toBeVisible();
        const stored = await admin
          .from("bookings")
          .select("staff_id, assigned_staff_ids, location_id, status")
          .eq("company_id", companyId)
          .eq("customer_name", customer)
          .single();
        expect(stored.error).toBeNull();
        expect(stored.data).toEqual({
          staff_id: expectedStaff,
          assigned_staff_ids: [expectedStaff],
          location_id: expectedLocation,
          status: "confirmed",
        });
      } finally {
        await operatorPage.close();
      }
    }
  } finally {
    // Persisted bookings have immutable communication records. Retire the
    // test tenant until the disposable stack is removed.
    const company = await admin
      .from("companies")
      .update({ is_published: false })
      .eq("id", companyId);
    const owner = await admin.auth.admin.updateUserById(ownerId, { ban_duration: "876000h" });
    await page.close();
    const retiredOperators = await Promise.all(
      operatorUsers.map((id) => admin.auth.admin.updateUserById(id, { ban_duration: "876000h" })),
    );
    expect(
      company.error ??
        owner.error ??
        retiredOperators.find((result) => result.error)?.error ??
        null,
    ).toBeNull();
  }
});

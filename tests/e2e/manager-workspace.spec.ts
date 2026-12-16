import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "./fixtures/auth";
import { PASSWORD, TENANT_A } from "./fixtures/tenants";

const dbUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
const publicKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const localDatabase = Boolean(
  dbUrl && ["localhost", "127.0.0.1"].includes(new URL(dbUrl).hostname),
);

test("Manager accepts a scoped invitation and sees only the assigned branch", async ({
  browser,
  baseURL,
}, testInfo) => {
  test.skip(
    !localDatabase || !serviceKey || !publicKey,
    "Requires the isolated local QUE fixture stack.",
  );
  if (
    !dbUrl ||
    !serviceKey ||
    !publicKey ||
    !baseURL ||
    !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname)
  ) {
    throw new Error("This test only creates fixtures on the isolated local QUE app.");
  }
  test.setTimeout(120_000);

  const admin = createClient(dbUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const marker = randomUUID().slice(0, 8);
  // Unique per attempt: a timed-out attempt whose cleanup could not run
  // must not leave a same-name professional that makes the retry's exact
  // Edit locator resolve to two rows (gate run 48997534888).
  const professionalName = `Manager fixture professional ${marker}`;
  const email = `manager-${marker}@example.invalid`;
  const assigned = randomUUID();
  const outside = randomUUID();
  const professionalId = randomUUID();
  const serviceId = randomUUID();
  const ownBooking = randomUUID();
  const otherBooking = randomUUID();
  const cancelledBooking = randomUUID();
  const noShowBooking = randomUUID();
  const racedBooking = randomUUID();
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
    const professional = await admin.from("staff_members").insert({
      id: professionalId,
      company_id: companyId,
      location_id: assigned,
      display_name: professionalName,
    });
    expect(professional.error).toBeNull();
    const hours = await admin.from("staff_availability").insert(
      Array.from({ length: 7 }, (_, weekday) => ({
        staff_id: professionalId,
        weekday,
        start_time: "09:00",
        end_time: "17:00",
      })),
    );
    expect(hours.error).toBeNull();
    const service = await admin.from("services").insert({
      id: serviceId,
      company_id: companyId,
      location_id: assigned,
      name: "Manager fixture service",
      assigned_staff_ids: [professionalId],
      booking_questions: [{ id: "topic", label: "Topic", type: "text", required: true }],
    });
    expect(service.error).toBeNull();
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
    const localBooking = {
      company_id: companyId,
      location_id: assigned,
      service_id: serviceId,
      staff_id: professionalId,
      assigned_staff_ids: [professionalId],
      scheduled_at: appointment.toISOString(),
      status: "pending",
    };
    const inserted = await admin.from("bookings").insert([
      {
        ...localBooking,
        id: ownBooking,
        customer_name: "Assigned appointment",
      },
      { ...localBooking, id: cancelledBooking, customer_name: "Cancellation appointment" },
      {
        ...localBooking,
        id: noShowBooking,
        customer_name: "No-show appointment",
        status: "confirmed",
      },
      { ...localBooking, id: racedBooking, customer_name: "Concurrent appointment" },
      {
        ...localBooking,
        id: otherBooking,
        company_id: companyId,
        location_id: outside,
        customer_name: "Excluded appointment",
        assigned_staff_ids: [],
        scheduled_at: appointment.toISOString(),
      },
    ]);
    expect(inserted.error).toBeNull();

    const owner = await ownerContext.newPage();
    await owner.goto("/dashboard/staff");
    await owner.getByRole("button", { name: `Edit ${professionalName}`, exact: true }).click();
    const editor = owner.getByRole("dialog", { name: "Edit team member" });
    await editor.getByLabel("Location", { exact: true }).selectOption(outside);
    await editor.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await admin
              .from("staff_members")
              .select("location_id")
              .eq("id", professionalId)
              .single()
          ).data?.location_id,
      )
      .toBe(outside);
    await editor.getByLabel("Location", { exact: true }).selectOption(assigned);
    await editor.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await admin
              .from("staff_members")
              .select("location_id")
              .eq("id", professionalId)
              .single()
          ).data?.location_id,
      )
      .toBe(assigned);
    await owner.keyboard.press("Escape");
    await expect(editor).toBeHidden();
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
    for (const width of [1440, 1280, 390, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/manager/bookings");
      await page.getByLabel("Date", { exact: true }).fill(day);
      await expect(page.getByText("Assigned appointment", { exact: true })).toBeVisible();
      await expect(page.getByText("Excluded appointment", { exact: true })).toHaveCount(0);
      if (width === 1440) {
        const search = page.getByRole("searchbox", { name: "Search bookings" });
        await search.fill("Excluded appointment");
        await expect(page.getByText("No bookings match this view.", { exact: true })).toBeVisible();
        await expect(page.getByText("Excluded appointment", { exact: true })).toHaveCount(0);
        await search.fill(ownBooking);
        await expect(page.getByText("Assigned appointment", { exact: true })).toBeVisible();
        await search.clear();
        await page.getByLabel("Professional", { exact: true }).selectOption(professionalId);
        await expect(page.getByText("Assigned appointment", { exact: true })).toBeVisible();
      }
      const appointmentRow = page.getByRole("row").filter({ hasText: "Assigned appointment" });
      await appointmentRow.getByRole("button", { name: "View details", exact: true }).click();
      const details = page.getByRole("dialog", { name: "Booking details" });
      await expect(details.getByText("Assigned appointment", { exact: true })).toBeVisible();
      await expect(details.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
      await expect(details.getByRole("button", { name: "Cancel booking" })).toBeEnabled();
      await expect(details.getByRole("button", { name: "Reschedule" })).toBeEnabled();
      if (width === 1440) {
        const path = testInfo.outputPath("manager-booking-details-1440x900.png");
        await page.screenshot({ path });
        await testInfo.attach("manager-booking-details-1440x900", {
          path,
          contentType: "image/png",
        });
      }
      await page.keyboard.press("Escape");
      await expect(details).toBeHidden();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(0);
      await testInfo.attach(`manager-bookings-${width}`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const details = page.getByRole("dialog", { name: "Booking details" });
    const openDetails = async (name: string) => {
      await page
        .getByRole("row")
        .filter({ hasText: name })
        .getByRole("button", { name: "View details", exact: true })
        .click();
      await expect(details.getByText(name, { exact: true })).toBeVisible();
    };
    const readBooking = async (id: string) => {
      const { data, error } = await admin
        .from("bookings")
        .select("status, operation_version, scheduled_at, location_id, cancel_reason")
        .eq("id", id)
        .single();
      expect(error).toBeNull();
      return data;
    };

    await openDetails("Assigned appointment");
    await details.getByRole("button", { name: "Confirm booking" }).click();
    await expect(details.getByRole("button", { name: "Mark completed" })).toBeEnabled();
    expect(await readBooking(ownBooking)).toMatchObject({
      status: "confirmed",
      operation_version: 2,
    });

    await details.getByRole("button", { name: "Reschedule" }).click();
    const newDay = new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    await details.getByLabel("New date").fill(newDay);
    const newTime = details.getByLabel("New time");
    await expect.poll(() => newTime.locator("option").count()).toBeGreaterThan(1);
    await newTime.selectOption({ index: 1 });
    const selectedTime = await newTime.inputValue();
    await details.getByRole("button", { name: "Save new time" }).click();
    await expect(details).toBeHidden();
    const moved = await readBooking(ownBooking);
    expect(moved).toMatchObject({ status: "pending", operation_version: 3, location_id: assigned });
    expect(new Date(moved!.scheduled_at).toISOString()).toBe(selectedTime);

    await page.reload();
    await page.getByLabel("Date", { exact: true }).fill(newDay);
    await openDetails("Assigned appointment");
    await details.getByRole("button", { name: "Confirm booking" }).click();
    await details.getByRole("button", { name: "Mark completed" }).click();
    await expect(details.getByText("completed", { exact: true })).toBeVisible();
    expect(await readBooking(ownBooking)).toMatchObject({
      status: "completed",
      operation_version: 5,
    });
    await page.keyboard.press("Escape");

    await page.getByLabel("Date", { exact: true }).fill(day);
    await openDetails("No-show appointment");
    await details.getByRole("button", { name: "Mark no-show" }).click();
    await expect(details.getByText("no show", { exact: true })).toBeVisible();
    expect(await readBooking(noShowBooking)).toMatchObject({
      status: "no_show",
      operation_version: 2,
    });
    await page.keyboard.press("Escape");

    await openDetails("Cancellation appointment");
    await details.getByRole("button", { name: "Cancel booking", exact: true }).click();
    const submitCancellation = details.getByRole("button", { name: "Submit cancellation" });
    await expect(submitCancellation).toBeDisabled();
    await details.getByLabel("Cancellation reason").fill("Provider closed");
    await submitCancellation.click();
    await expect(details.getByText("cancelled", { exact: true })).toBeVisible();
    expect(await readBooking(cancelledBooking)).toMatchObject({
      status: "cancelled",
      operation_version: 2,
      cancel_reason: "Provider closed",
    });
    await page.keyboard.press("Escape");

    // Independent authenticated HTTP requests compete with the same
    // persisted version and distinct operation IDs.
    const actor = createClient(dbUrl, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const login = await actor.auth.signInWithPassword({ email, password: PASSWORD });
    expect(login.error).toBeNull();
    const version = (await readBooking(racedBooking))!.operation_version;
    const race = await Promise.all(
      Array.from({ length: 2 }, () =>
        actor.rpc("transition_booking_for_operator", {
          _booking_id: racedBooking,
          _expected_version: version,
          _next_status: "confirmed",
          _operation_id: randomUUID(),
        }),
      ),
    );
    expect(race.filter((result) => !result.error)).toHaveLength(1);
    expect(race.filter((result) => result.error).map((result) => result.error?.code)).toEqual([
      "PT409",
    ]);
    expect(await readBooking(racedBooking)).toMatchObject({
      status: "confirmed",
      operation_version: version + 1,
    });
    const history = await admin
      .from("booking_lifecycle_events")
      .select("actor_id, previous_status, next_status, previous_version, next_version")
      .eq("booking_id", racedBooking);
    expect(history.error).toBeNull();
    expect(history.data).toEqual([
      {
        actor_id: userId,
        previous_status: "pending",
        next_status: "confirmed",
        previous_version: version,
        next_version: version + 1,
      },
    ]);

    await page.getByRole("link", { name: "New booking", exact: true }).click();
    await expect(page).toHaveURL(/\/manager\/bookings\/new/);
    const servicePicker = page.getByLabel("Service", { exact: true });
    await expect(servicePicker).toBeEnabled();
    await servicePicker.selectOption(serviceId, { timeout: 10_000 });
    await page
      .getByLabel("Professional", { exact: true })
      .selectOption(professionalId, { timeout: 10_000 });
    await page.getByLabel("Date", { exact: true }).fill(day);
    const times = page.getByLabel(/^Time \(/);
    await expect.poll(() => times.locator("option").count()).toBeGreaterThan(1);
    await times.selectOption({ index: 1 });
    await page.getByLabel("Customer name").fill("Operator appointment");
    await page.getByLabel("Topic (required)", { exact: true }).fill("Manager fixture answer");
    await page.getByLabel("Notes", { exact: true }).fill(`manager-e2e-${marker}`);
    await page.getByRole("button", { name: "Create booking", exact: true }).click();
    await expect(page.getByText(/Booking created. Reference/)).toBeVisible();
    const saved = await admin
      .from("bookings")
      .select("location_id, staff_id, question_answers")
      .eq("notes", `manager-e2e-${marker}`)
      .single();
    expect(saved.error).toBeNull();
    expect(saved.data).toEqual({
      location_id: assigned,
      staff_id: professionalId,
      question_answers: { topic: "Manager fixture answer" },
    });
  } finally {
    // A test timeout closes the contexts itself, so close() throws here;
    // that must not skip the fixture deletes below (it did in gate run
    // 48997534888, leaving the professional behind for the retry).
    await Promise.allSettled([ownerContext.close(), managerContext.close()]);
    await admin
      .from("bookings")
      .delete()
      .in("id", [ownBooking, otherBooking, cancelledBooking, noShowBooking, racedBooking]);
    await admin.from("bookings").delete().eq("notes", `manager-e2e-${marker}`);
    await admin.from("services").delete().eq("id", serviceId);
    await admin.from("staff_members").delete().eq("id", professionalId);
    await admin.from("invite_tokens").delete().eq("email", email);
    await admin.from("locations").delete().in("id", [assigned, outside]);
    if (userId) await admin.auth.admin.deleteUser(userId);
  }
});

import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const { BASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NOTIFICATIONS_CRON_SECRET } =
  process.env;
const offerMode = process.env.QUE_RECOVERY_PROOF_MODE ?? "sweep";
if (!["sweep", "manual"].includes(offerMode)) throw new Error("Use sweep or manual offer mode.");
if (
  !BASE_URL ||
  !SUPABASE_URL ||
  !SUPABASE_SERVICE_ROLE_KEY ||
  (offerMode === "sweep" && !NOTIFICATIONS_CRON_SECRET) ||
  ![BASE_URL, SUPABASE_URL].every((url) =>
    ["localhost", "127.0.0.1"].includes(new URL(url).hostname),
  )
)
  throw new Error(
    "Requires the seeded disposable app and Supabase. Sweep mode also requires the local cron key.",
  );

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const company = await read(
  admin.from("companies").select("id,timezone").eq("slug", "acme-studio").single(),
);
const marker = randomUUID().slice(0, 8);
const branch = randomUUID(),
  otherBranch = randomUUID(),
  staff = randomUUID(),
  service = randomUUID(),
  oldBooking = randomUUID(),
  entry = randomUUID();
await read(
  admin.from("locations").insert([
    { id: branch, company_id: company.id, name: `Release branch ${marker}` },
    { id: otherBranch, company_id: company.id, name: `Other branch ${marker}` },
  ]),
);
await read(
  admin.from("staff_members").insert({
    id: staff,
    company_id: company.id,
    display_name: `Recovery contract ${marker}`,
  }),
);
await read(
  admin.from("staff_availability").insert(
    Array.from({ length: 7 }, (_, weekday) => ({
      staff_id: staff,
      weekday,
      start_time: "09:00",
      end_time: "17:00",
    })),
  ),
);
await read(
  admin.from("services").insert({
    id: service,
    company_id: company.id,
    name: `Recovery contract ${marker}`,
    assigned_staff_ids: [staff],
    capacity: 1,
    duration_minutes: 30,
    min_notice_minutes: 0,
  }),
);
const fields = new Intl.DateTimeFormat("en", {
  timeZone: company.timezone ?? "UTC",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
const day = ["year", "month", "day"]
  .map((part) => fields.find((field) => field.type === part).value)
  .join("-");
async function offeredStarts() {
  return (
    await read(
      admin.rpc("availability_slots_authoritative", {
        _company_id: company.id,
        _service_id: service,
        _staff_id: staff,
        _local_date: day,
        _party_size: 1,
        _location_id: branch,
      }),
    )
  ).map((row) => row.start_at);
}
let [start] = await offeredStarts();
expect(start).toBeTruthy();
const customer = `Release donor ${marker}`;
await read(
  admin.from("bookings").insert({
    id: oldBooking,
    company_id: company.id,
    service_id: service,
    staff_id: staff,
    assigned_staff_ids: [staff],
    location_id: branch,
    customer_name: customer,
    scheduled_at: start,
    status: "confirmed",
  }),
);
await read(
  admin.from("waitlist").insert({
    id: entry,
    company_id: company.id,
    service_id: service,
    staff_id: staff,
    status: "waiting",
    customer_name: `Refill customer ${marker}`,
    customer_email: `refill-${marker}@example.invalid`,
    notify_token: randomUUID().replaceAll("-", ""),
  }),
);
expect(await offeredStarts()).not.toContain(start);
expect(
  await read(admin.from("released_slots").select("status").eq("booking_id", oldBooking)),
).toEqual([]);

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});
try {
  const owner = await browser.newPage({
    baseURL: BASE_URL,
    storageState: process.env.QUE_RECOVERY_OWNER_STATE ?? "tests/.artifacts/owner.json",
    timezoneId: "Pacific/Honolulu",
  });
  await owner.goto("/dashboard/bookings");
  await owner.getByRole("button", { name: `View details for ${customer}`, exact: true }).click();
  const sheet = owner.getByRole("dialog");
  await sheet.getByText("Reschedule booking", { exact: true }).click();
  await sheet.getByLabel("New date").fill(day);
  const picker = sheet.getByLabel("Offered time");
  await expect.poll(() => picker.locator("option").count()).toBeGreaterThan(2);
  const choices = await picker
    .locator("option")
    .evaluateAll((options) => options.map((option) => option.value));
  const moveTo = choices.find((option) => option && Date.parse(option) !== Date.parse(start));
  expect(moveTo).toBeTruthy();
  await picker.selectOption(moveTo);
  await sheet.getByRole("button", { name: "Confirm new time" }).click();
  await expect(sheet).toBeHidden();
  const moved = await read(
    admin
      .from("bookings")
      .select("scheduled_at,status,operation_version")
      .eq("id", oldBooking)
      .single(),
  );
  expect([moved.status, moved.operation_version, Date.parse(moved.scheduled_at)]).toEqual([
    "pending",
    2,
    Date.parse(moveTo),
  ]);
  start = moved.scheduled_at;
  await owner.getByRole("button", { name: `View details for ${customer}`, exact: true }).click();
  await sheet.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await sheet.getByLabel(/reason/i).fill("Release capacity contract");
  await sheet.getByRole("button", { name: /cancel appointment/i }).click();

  await expect
    .poll(async () => {
      const row = await read(
        admin.from("bookings").select("status,operation_version").eq("id", oldBooking).single(),
      );
      return [row.status, row.operation_version];
    })
    .toEqual(["cancelled", 3]);
  const history = await read(
    admin
      .from("booking_lifecycle_events")
      .select("previous_status,next_status,previous_version,next_version")
      .eq("booking_id", oldBooking)
      .order("next_version"),
  );
  expect(history).toEqual([
    { previous_status: "confirmed", next_status: "pending", previous_version: 1, next_version: 2 },
    { previous_status: "pending", next_status: "cancelled", previous_version: 2, next_version: 3 },
  ]);
  const released = await read(
    admin
      .from("released_slots")
      .select("status,scheduled_at")
      .eq("booking_id", oldBooking)
      .single(),
  );
  expect(released).toEqual({ status: "open", scheduled_at: start });
  expect(await offeredStarts()).toContain(start);

  if (offerMode === "manual") {
    await owner.goto("/dashboard/recovery");
    const slot = owner.getByRole("listitem").filter({
      has: owner.getByRole("heading", { name: new RegExp(`Recovery contract ${marker}`) }),
    });
    await slot.getByLabel("Waitlist customer for this slot").selectOption(entry);
    await slot.getByRole("button", { name: "Send waitlist offer" }).click();
    await expect(slot.getByText("Offer recorded", { exact: true })).toBeVisible();
  } else {
    const swept = await owner.request.post("/api/public/cron/confirm-release", {
      headers: { Authorization: `Bearer ${NOTIFICATIONS_CRON_SECRET}` },
    });
    expect(swept.status()).toBe(200);
  }
  const offer = await read(
    admin
      .from("waitlist")
      .select("status,offered_booking_id,notify_token")
      .eq("id", entry)
      .single(),
  );
  expect(offer.status).toBe("notified");
  expect(offer.offered_booking_id).toBe(oldBooking);
  expect(offer.notify_token).toBeTruthy();

  const customerContext = await browser.newContext({ baseURL: BASE_URL });
  await customerContext.addInitScript(() => {
    localStorage.setItem(
      "que_cookie_consent_v1",
      JSON.stringify({
        necessary: true,
        analytics: false,
        marketing: false,
        ts: Date.now(),
      }),
    );
  });
  const customerPage = await customerContext.newPage();
  await customerPage.goto(`/waitlist/${offer.notify_token}`);
  await expect(customerPage.getByText(`Release branch ${marker}`, { exact: true })).toBeVisible();
  const duplicate = await customerContext.newPage();
  await duplicate.goto(`/waitlist/${offer.notify_token}`);
  await expect(
    duplicate.getByRole("button", { name: "Accept this spot", exact: true }),
  ).toBeVisible();

  const accepted = customerPage.waitForResponse(
    (response) => response.url().includes("/_serverFn/") && response.request().method() === "POST",
  );
  await Promise.all(
    [customerPage, duplicate].map((page) =>
      page.getByRole("button", { name: "Accept this spot", exact: true }).click(),
    ),
  );
  expect((await accepted).status()).toBe(200);
  await expect(customerPage.getByText("You're booked.", { exact: true })).toBeVisible();
  const refill = await read(
    admin
      .from("bookings")
      .select("company_id,service_id,staff_id,location_id,scheduled_at,status,operation_version")
      .eq("idempotency_key", `waitlist:${entry}`)
      .single(),
  );
  expect(refill).toMatchObject({
    company_id: company.id,
    service_id: service,
    staff_id: staff,
    scheduled_at: start,
    location_id: branch,
    status: "confirmed",
  });
  expect(refill.operation_version).toBeGreaterThan(1);
  await duplicate.reload();
  await expect(
    duplicate.getByText("You've already claimed this spot.", { exact: true }),
  ).toBeVisible();
  expect(
    (await read(admin.from("waitlist").select("status").eq("id", entry).single())).status,
  ).toBe("booked");
  expect(
    (
      await read(
        admin.from("released_slots").select("status").eq("booking_id", oldBooking).single(),
      )
    ).status,
  ).toBe("filled");
  expect(await offeredStarts()).not.toContain(start);
  await customerPage.reload();
  await expect(
    customerPage.getByText("You've already claimed this spot.", { exact: true }),
  ).toBeVisible();
  console.log(
    "PASS: Owner protected reschedule, cancellation, released availability, protected offer, browser acceptance and exact refill.",
  );
} finally {
  await browser.close();
}

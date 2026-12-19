/**
 * Marketing capture harness (round 3, 2026-12-19).
 *
 * Seeds a clearly fictional sample salon into the DISPOSABLE,
 * loopback-only Supabase + app stack (scripts/qa/phase01/disposable.ts)
 * and captures genuine product screens for the public marketing pages:
 *   1. the public booking page (service list, then time selection);
 *   2. the signed-in workspace day view and bookings queue;
 *   3. the calendar day view;
 *   4. the public pricing page (canonical seeded plans, disposable DB).
 *
 * Safety: identity is asserted with the phase01 env guards BEFORE any
 * write (loopback hosts only, forbidden production/staging ports and
 * project ids, live disposable probe). There is no fallback target.
 * Never point this at production: it seeds a fresh sample company
 * on every run.
 *
 * Usage (from repo root):
 *   bun scripts/qa/marketing-capture.ts [--stop-stack]
 * Raw captures land in $QUE_CAPTURE_OUT (default
 * tests/.artifacts/marketing-captures). The stack is kept running for
 * iteration unless --stop-stack is passed; stop a kept stack with
 *   bun scripts/qa/phase01/run.ts --stop-stack
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright-core";
import { ensureDisposableStack } from "./phase01/disposable";
import { assertDisposableIdentity, isLoopbackHost, probeDisposableDatabase } from "./phase01/env";
import { QA_FIXTURE_PASSWORD } from "./phase01/tenant";

// Fresh sample tenant per run: bookings cannot be deleted through the
// API (communication intents are FK-linked and service-role delete is
// revoked), so each run seeds its own company in the disposable stack
// and teardown wipes the lot. Set QUE_CAPTURE_RUN to reuse a tenant.
const RUN = (process.env.QUE_CAPTURE_RUN || Date.now().toString(36)).replace(/[^a-z0-9-]/g, "");
const SLUG = `marlowe-and-main-${RUN}`;
const COMPANY_NAME = "Marlowe & Main Studio";
const TZ = "America/Toronto";
const ARTIFACTS_ROOT = path.resolve(process.cwd(), "tests/.artifacts");
const OUT = path.resolve(
  process.env.QUE_CAPTURE_OUT || path.join(ARTIFACTS_ROOT, "marketing-captures"),
);
if (!OUT.startsWith(ARTIFACTS_ROOT + path.sep)) {
  throw new Error(`QUE_CAPTURE_OUT must be under ${ARTIFACTS_ROOT}`);
}

function log(msg: string) {
  console.log(`[capture] ${msg}`);
}

async function must<T>(
  label: string,
  q: PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(`${label}: ${error.message}`);
  if (data === null || data === undefined) throw new Error(`${label}: no row returned`);
  return data;
}

/** UTC instant for a wall-clock time in TZ on the given local date. */
function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number): Date {
  let guess = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
    const target = Date.UTC(y, mo - 1, d, h, mi);
    guess += target - asUtc;
  }
  return new Date(guess);
}

function todayInTz(): { y: number; mo: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), mo: get("month"), d: get("day") };
}

async function ensureUser(sb: SupabaseClient, email: string, displayName: string): Promise<string> {
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    const hit = data.users.find((u) => u.email === email);
    if (hit) {
      await sb
        .from("profiles")
        .upsert({ id: hit.id, display_name: displayName }, { onConflict: "id" });
      return hit.id;
    }
    if (data.users.length < 200) break;
  }
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password: QA_FIXTURE_PASSWORD,
    email_confirm: true,
    user_metadata: { marketing_sample: SLUG },
  });
  if (error || !data?.user) throw new Error(`create user ${email}: ${error?.message}`);
  await sb
    .from("profiles")
    .upsert({ id: data.user.id, display_name: displayName }, { onConflict: "id" });
  return data.user.id;
}

const STAFF = [
  {
    key: "maya",
    name: "Maya Chen",
    title: "Senior stylist",
    email: `maya-${RUN}@marlowe-sample.example`,
    start: "09:00",
    end: "17:00",
  },
  {
    key: "jordan",
    name: "Jordan Ellis",
    title: "Colourist",
    email: `jordan-${RUN}@marlowe-sample.example`,
    start: "10:00",
    end: "18:00",
  },
  {
    key: "priya",
    name: "Priya Nair",
    title: "Stylist",
    email: `priya-${RUN}@marlowe-sample.example`,
    start: "09:00",
    end: "16:00",
  },
  {
    key: "sam",
    name: "Sam Okafor",
    title: "Esthetician",
    email: `sam-${RUN}@marlowe-sample.example`,
    start: "10:00",
    end: "17:00",
  },
] as const;

const SERVICES = [
  {
    name: "Haircut & finish",
    description: "Consultation, cut, wash and styled finish.",
    minutes: 60,
    cents: 7500,
    staff: ["maya", "jordan", "priya"],
  },
  {
    name: "Colour & gloss",
    description: "Full colour service with a gloss treatment.",
    minutes: 120,
    cents: 14500,
    staff: ["jordan", "priya"],
  },
  {
    name: "Balayage",
    description: "Hand-painted highlights with toner and finish.",
    minutes: 150,
    cents: 18500,
    staff: ["maya", "jordan"],
  },
  {
    name: "Blowout",
    description: "Wash, blow-dry and styling.",
    minutes: 45,
    cents: 5500,
    staff: ["maya", "priya"],
  },
  {
    name: "Manicure",
    description: "Shape, cuticle care and polish.",
    minutes: 45,
    cents: 4500,
    staff: ["sam", "priya"],
  },
  {
    name: "Facial treatment",
    description: "Deep-cleanse facial tailored to your skin.",
    minutes: 75,
    cents: 11000,
    staff: ["sam"],
  },
] as const;

async function seed(sb: SupabaseClient) {
  const ownerEmail = `owner-${RUN}@marlowe-sample.example`;
  const ownerId = await ensureUser(sb, ownerEmail, "Alex Marlowe");
  const staffUserIds = new Map<string, string>();
  for (const s of STAFF) staffUserIds.set(s.key, await ensureUser(sb, s.email, s.name));

  for (const [userId, role] of [
    [ownerId, "owner"],
    ...STAFF.map((s) => [staffUserIds.get(s.key)!, "staff"] as const),
  ] as const) {
    const { error } = await sb
      .from("user_roles")
      .upsert({ user_id: userId, role }, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (error) throw new Error(`user_role ${role}: ${error.message}`);
  }

  const plan = await must(
    "resolve premium plan",
    sb.from("plans").select("id").eq("code", "premium").single(),
  );

  let company = (await sb.from("companies").select("id").eq("slug", SLUG).maybeSingle()).data;
  if (!company) {
    company = await must(
      "create sample company",
      sb
        .from("companies")
        .insert({
          owner_id: ownerId,
          slug: SLUG,
          name: COMPANY_NAME,
          tagline: "Hair, colour and skin — sample business",
          description: "Fictional sample salon used for QUE marketing captures. Sample data only.",
          accent_color: "#166534",
          phone: "+1 416 555 0100",
          email: "hello@marlowe-sample.example",
          address: "214 Sample Street, Toronto, ON",
          is_published: true,
          timezone: TZ,
        })
        .select("id")
        .single(),
    );
  } else {
    const { error } = await sb
      .from("companies")
      .update({ name: COMPANY_NAME, is_published: true, timezone: TZ, accent_color: "#166534" })
      .eq("id", company.id);
    if (error) throw new Error(`update sample company: ${error.message}`);
  }
  const companyId = company.id as string;

  const { data: existingSub } = await sb
    .from("subscriptions")
    .select("id")
    .eq("company_id", companyId)
    .maybeSingle();
  if (!existingSub) {
    const { error } = await sb
      .from("subscriptions")
      .insert({ company_id: companyId, plan_id: plan.id as string, status: "active" });
    if (error) throw new Error(`subscription: ${error.message}`);
  }

  for (const [userId, role] of [
    [ownerId, "owner"],
    ...STAFF.map((s) => [staffUserIds.get(s.key)!, "staff"] as const),
  ] as const) {
    const { data: member } = await sb
      .from("company_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!member) {
      const { error } = await sb
        .from("company_members")
        .insert({ company_id: companyId, user_id: userId, role });
      if (error) throw new Error(`membership ${role}: ${error.message}`);
    }
  }

  // Branch (location).
  let location = (
    await sb
      .from("locations")
      .select("id")
      .eq("company_id", companyId)
      .eq("name", "Downtown")
      .maybeSingle()
  ).data;
  if (!location) {
    location = await must(
      "create branch",
      sb
        .from("locations")
        .insert({
          company_id: companyId,
          name: "Downtown",
          address: "214 Sample Street, Toronto, ON",
          is_active: true,
          sort_order: 0,
        })
        .select("id")
        .single(),
    );
  }
  const locationId = location.id as string;

  // Staff members + availability (every weekday so the populated day
  // is "today" whenever the capture runs; this is sample data).
  const staffIds = new Map<string, string>();
  for (const [i, s] of STAFF.entries()) {
    let row = (
      await sb
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("display_name", s.name)
        .maybeSingle()
    ).data;
    if (!row) {
      row = await must(
        `create staff ${s.name}`,
        sb
          .from("staff_members")
          .insert({
            company_id: companyId,
            user_id: staffUserIds.get(s.key),
            location_id: locationId,
            display_name: s.name,
            title: s.title,
            is_active: true,
            sort_order: i,
          })
          .select("id")
          .single(),
      );
    }
    staffIds.set(s.key, row.id as string);
    await sb.from("staff_availability").delete().eq("staff_id", row.id);
    const { error } = await sb.from("staff_availability").insert(
      Array.from({ length: 7 }, (_, weekday) => ({
        staff_id: row.id,
        weekday,
        start_time: s.start,
        end_time: s.end,
      })),
    );
    if (error) throw new Error(`availability ${s.name}: ${error.message}`);
  }

  // Business hours.
  const { error: hoursError } = await sb.from("company_business_hours").upsert(
    Array.from({ length: 7 }, (_, weekday) => ({
      company_id: companyId,
      weekday,
      start_time: "09:00",
      end_time: "18:00",
    })),
    { onConflict: "company_id,weekday" },
  );
  if (hoursError) log(`business hours upsert skipped: ${hoursError.message}`);

  // Services.
  const serviceIds = new Map<string, string>();
  for (const [i, svc] of SERVICES.entries()) {
    const assigned = svc.staff.map((k) => staffIds.get(k)!);
    let row = (
      await sb
        .from("services")
        .select("id")
        .eq("company_id", companyId)
        .eq("name", svc.name)
        .maybeSingle()
    ).data;
    if (!row) {
      row = await must(
        `create service ${svc.name}`,
        sb
          .from("services")
          .insert({
            company_id: companyId,
            location_id: locationId,
            name: svc.name,
            description: svc.description,
            duration_minutes: svc.minutes,
            price_cents: svc.cents,
            is_active: true,
            sort_order: i,
            assigned_staff_ids: assigned,
          })
          .select("id")
          .single(),
      );
    } else {
      const { error } = await sb
        .from("services")
        .update({
          description: svc.description,
          duration_minutes: svc.minutes,
          price_cents: svc.cents,
          is_active: true,
          sort_order: i,
          location_id: locationId,
          assigned_staff_ids: assigned,
        })
        .eq("id", row.id);
      if (error) throw new Error(`update service ${svc.name}: ${error.message}`);
    }
    serviceIds.set(svc.name, row.id as string);
  }

  // A populated day of fictional bookings (today, Toronto time).
  const today = todayInTz();
  const at = (h: number, mi: number) => zonedToUtc(today.y, today.mo, today.d, h, mi).toISOString();
  const deadline = new Date(Date.now() + 72 * 3600_000).toISOString();
  const day: Array<{
    customer: string;
    service: string;
    staff: string;
    h: number;
    mi: number;
    status: string;
  }> = [
    {
      customer: "Ava Thompson",
      service: "Haircut & finish",
      staff: "maya",
      h: 9,
      mi: 0,
      status: "confirmed",
    },
    {
      customer: "Noah Williams",
      service: "Blowout",
      staff: "priya",
      h: 9,
      mi: 30,
      status: "confirmed",
    },
    {
      customer: "Emma Davis",
      service: "Colour & gloss",
      staff: "jordan",
      h: 10,
      mi: 0,
      status: "confirmed",
    },
    {
      customer: "Liam Brown",
      service: "Facial treatment",
      staff: "sam",
      h: 10,
      mi: 15,
      status: "confirmed",
    },
    {
      customer: "Sofia Garcia",
      service: "Balayage",
      staff: "maya",
      h: 11,
      mi: 0,
      status: "pending",
    },
    {
      customer: "Mia Johnson",
      service: "Manicure",
      staff: "priya",
      h: 11,
      mi: 30,
      status: "confirmed",
    },
    {
      customer: "Lucas Miller",
      service: "Haircut & finish",
      staff: "jordan",
      h: 13,
      mi: 0,
      status: "confirmed",
    },
    {
      customer: "Amelia Wilson",
      service: "Facial treatment",
      staff: "sam",
      h: 13,
      mi: 30,
      status: "pending",
    },
    {
      customer: "Ethan Moore",
      service: "Colour & gloss",
      staff: "priya",
      h: 14,
      mi: 0,
      status: "confirmed",
    },
    {
      customer: "Harper Taylor",
      service: "Haircut & finish",
      staff: "maya",
      h: 15,
      mi: 0,
      status: "cancelled",
    },
    {
      customer: "James Anderson",
      service: "Blowout",
      staff: "jordan",
      h: 15,
      mi: 30,
      status: "confirmed",
    },
    {
      customer: "Isabella Thomas",
      service: "Haircut & finish",
      staff: "priya",
      h: 16,
      mi: 0,
      status: "confirmed",
    },
  ];
  for (const b of day) {
    const row: Record<string, unknown> = {
      company_id: companyId,
      location_id: locationId,
      service_id: serviceIds.get(b.service),
      staff_id: staffIds.get(b.staff),
      assigned_staff_ids: [staffIds.get(b.staff)],
      customer_name: b.customer,
      customer_email: `${b.customer.toLowerCase().replace(/[^a-z]+/g, ".")}.${RUN}@example.com`,
      status: b.status,
      scheduled_at: at(b.h, b.mi),
      notes: "marketing-sample",
      party_size: 1,
    };
    if (b.status === "pending") row.confirm_deadline = deadline;
    if (b.status === "cancelled") {
      row.cancelled_at = new Date().toISOString();
      row.cancel_reason = "Customer asked to move the appointment";
    }
    const { error } = await sb.from("bookings").insert(row);
    if (error) throw new Error(`booking ${b.customer}: ${error.message}`);
  }

  // Customer records, each backed by its own fictional auth user
  // (customer_accounts.user_id is NOT NULL).
  for (const b of day) {
    const email = `${b.customer.toLowerCase().replace(/[^a-z]+/g, ".")}.${RUN}@example.com`;
    const userId = await ensureUser(sb, email, b.customer);
    const { data: existing } = await sb
      .from("customer_accounts")
      .select("id")
      .eq("company_id", companyId)
      .eq("email", email)
      .maybeSingle();
    if (!existing) {
      const { error } = await sb
        .from("customer_accounts")
        .insert({ company_id: companyId, user_id: userId, email, display_name: b.customer });
      if (error) log(`customer account ${b.customer} skipped: ${error.message}`);
    }
  }

  const { error: wlError } = await sb.from("waitlist").insert({
    company_id: companyId,
    service_id: serviceIds.get("Balayage"),
    staff_id: staffIds.get("maya"),
    customer_name: "Olivia Martin",
    customer_email: `olivia.martin.${RUN}@example.com`,
    status: "waiting",
    preferred_from: at(14, 0),
    preferred_to: at(17, 0),
    party_size: 1,
  });
  if (wlError) log(`waitlist entry skipped: ${wlError.message}`);

  const { data: plans } = await sb
    .from("plans")
    .select("code, name, price_cents, currency, is_active")
    .order("sort_order");
  log(
    `seeded ${COMPANY_NAME}: ${SERVICES.length} services, ${STAFF.length} staff, ${day.length} bookings today (${TZ})`,
  );
  log(`disposable plans: ${JSON.stringify(plans ?? [])}`);
  return { companyId, ownerEmail };
}

function chromiumExecutable(): string {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const browsersJson = path.join(process.cwd(), "node_modules", "playwright-core", "browsers.json");
  const parsed = JSON.parse(fs.readFileSync(browsersJson, "utf8")) as {
    browsers: Array<{ name: string; revision: string }>;
  };
  const rev = parsed.browsers.find((b) => b.name === "chromium")?.revision;
  const home = process.env.HOME || "/root";
  const base = path.join(home, ".cache", "ms-playwright", `chromium-${rev}`);
  const candidate = ["chrome-linux64/chrome", "chrome-linux/chrome"]
    .map((rel) => path.join(base, rel))
    .find((p) => fs.existsSync(p));
  if (!candidate)
    throw new Error(`Chromium for playwright revision ${rev} not found under ${base}`);
  return candidate;
}

async function settle(page: Page, ms = 2500) {
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function shot(page: Page, name: string) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file });
  const text = await page.evaluate(() => document.body?.innerText?.slice(0, 4000) ?? "");
  fs.writeFileSync(file.replace(/\.png$/, ".txt"), `${page.url()}\n\n${text}`);
  log(`captured ${name} (${page.url()})`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const stopAfter = process.argv.includes("--stop-stack");
  const stack = await ensureDisposableStack({ log, keepStack: !stopAfter, needApp: true });
  try {
    const env = stack.env;
    // Fail closed before ANY write: loopback identity + live probe.
    assertDisposableIdentity(env);
    await probeDisposableDatabase(env);
    for (const url of [env.supabaseUrl, env.baseUrl]) {
      const host = new URL(url).hostname;
      if (!isLoopbackHost(host)) throw new Error(`Refusing non-loopback target: ${url}`);
    }
    log(`disposable stack verified loopback-only: app ${env.baseUrl}, supabase ${env.supabaseUrl}`);

    const sb = createClient(env.supabaseUrl, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { ownerEmail } = await seed(sb);

    const browser = await chromium.launch({ executablePath: chromiumExecutable() });
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1100 },
        deviceScaleFactor: 2,
        timezoneId: TZ,
      });
      const page = await context.newPage();
      // Pin the browser clock to 08:15 on the seeded day (Toronto) so
      // "upcoming today" and same-day time selection render as they
      // would that morning. Date only; timers stay real.
      const t = todayInTz();
      await page.clock.setFixedTime(zonedToUtc(t.y, t.mo, t.d, 8, 15));
      await page.addInitScript(() => {
        try {
          localStorage.setItem(
            "que_cookie_consent_v1",
            JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
          );
        } catch {
          /* consent preset is best-effort in captures */
        }
      });

      // (a) Public booking page: service list, then time selection.
      await page.goto(`${env.baseUrl}/u/${SLUG}/book`, { waitUntil: "domcontentloaded" });
      await page.getByText("Haircut & finish").first().waitFor({ timeout: 30_000 });
      await settle(page);
      await shot(page, "raw-booking-services.png");
      const serviceCard = page.getByText("Haircut & finish").first();
      await serviceCard.click().catch(() => {});
      await settle(page, 2000);
      await shot(page, "raw-booking-provider.png");
      await page
        .getByText("Maya Chen")
        .first()
        .click()
        .catch(() => {});
      await settle(page, 2500);
      // Pick a day two days out so time selection shows real available
      // slots regardless of the wall-clock time the capture runs at.
      const pick = new Date(zonedToUtc(t.y, t.mo, t.d, 12, 0).getTime() + 2 * 86400_000);
      const pickLabel = new Intl.DateTimeFormat("en-US", {
        timeZone: TZ,
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(pick);
      await page.getByRole("button", { name: pickLabel }).first().click();
      await settle(page, 3000);
      await shot(page, "raw-booking-times.png");
      await page.setViewportSize({ width: 780, height: 1100 });
      await settle(page, 1500);
      await shot(page, "raw-booking-narrow.png");
      await page.setViewportSize({ width: 1440, height: 1100 });

      // (b) Workspace: sign in as the sample owner.
      await page.goto(`${env.baseUrl}/auth`, { waitUntil: "domcontentloaded" });
      await page
        .getByRole("button", { name: /^sign in$/i })
        .first()
        .click();
      await page.locator('input[type="email"]').first().fill(ownerEmail);
      await page.locator('input[type="password"]').first().fill(QA_FIXTURE_PASSWORD);
      await page.locator('form button[type="submit"]').first().click();
      await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 30_000 });
      await settle(page, 3500);
      await shot(page, "raw-workspace-landing.png");

      await page.goto(`${env.baseUrl}/dashboard`, { waitUntil: "domcontentloaded" });
      await settle(page, 4000);
      await shot(page, "raw-workspace-day.png");

      await page.goto(`${env.baseUrl}/dashboard/bookings`, { waitUntil: "domcontentloaded" });
      await settle(page, 4000);
      await shot(page, "raw-workspace-bookings.png");

      // (c) Calendar day view.
      await page.goto(`${env.baseUrl}/dashboard/calendar`, { waitUntil: "domcontentloaded" });
      await settle(page, 4000);
      await shot(page, "raw-workspace-calendar.png");

      await page.goto(`${env.baseUrl}/dashboard/customers`, { waitUntil: "domcontentloaded" });
      await settle(page, 4000);
      await shot(page, "raw-workspace-customers.png");

      // Pricing with canonical seeded plans (disposable DB only).
      await page.goto(`${env.baseUrl}/pricing`, { waitUntil: "domcontentloaded" });
      await settle(page, 4000);
      await shot(page, "raw-pricing-populated.png");
    } finally {
      await browser.close();
    }
    log(`done; raw captures in ${OUT}`);
  } finally {
    await stack.cleanup();
  }
}

main().catch((err) => {
  console.error(`[capture] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

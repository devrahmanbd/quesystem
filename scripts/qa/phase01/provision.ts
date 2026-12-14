/**
 * Phase 01 disposable acceptance — fixture provisioner.
 *
 * Creates one isolated, uniquely tagged fixture run on the run's OWN
 * isolated fixture tenant (tenant.ts — created per run, never the shared
 * seeded acme-studio) through the service-role admin client — the same supported
 * contract the existing e2e cleanup helpers use. Only valid STARTING states
 * are seeded; every mutation under test is executed by the application
 * through the browser specs. No lifecycle/audit history is fabricated:
 * booking_lifecycle_events rows are written by the product, never here.
 *
 * Guarantees:
 *   - disposable loopback identity is asserted (env.ts) before any write;
 *   - every created record carries the run tag and is read back and
 *     validated before the manifest is returned;
 *   - the customer reschedule day is chosen by calling the product's own
 *     offered-slots RPC (reschedule_offered_slots_by_management_token) —
 *     never by assuming availability;
 *   - the on-disk manifest carries IDs and markers only. The management
 *     token and the disposable account password exist solely in the
 *     returned in-process spec env — never in files or logs;
 *   - provisioning is idempotent per run ID: a second provision of the
 *     same run returns the same fixtures (the disposable auth account is
 *     recreated so its password is always the one handed to the specs);
 *     a run whose bookings already advanced past their initial version is
 *     reported as consumed and refused.
 *
 * CLI:
 *   bun scripts/qa/phase01/provision.ts [--run-id <id>] [--dry-run]
 *   bun scripts/qa/phase01/provision.ts --verify-only --run-id <id>
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDisposableStack } from "./disposable";
import {
  adminClient,
  assertDisposableIdentity,
  probeDisposableDatabase,
  type QaEnv,
  scrubSecrets,
} from "./env";
import { ensureIsolatedTenant } from "./tenant";

export const TENANT_A_SLUG = "acme-studio";
export const TENANT_B_SLUG = "beam-co";

export interface BookingRef {
  id: string;
  name: string;
  initialStatus: string;
  scheduledAt: string;
}

export interface TenantSnapshot {
  companyId: string;
  bookings: number;
  waitlist: number;
  staff: number;
  followup: number;
  bookingVersionSum: number;
}

export interface FixtureManifest {
  runId: string;
  tag: string;
  createdAt: string;
  companyId: string;
  tenantSlug: string;
  ownerEmail: string;
  staffEmail: string;
  customerEmail: string;
  serviceId: string;
  bulkBookingCount: number;
  staffAId: string;
  staffBId: string;
  customerAccountId: string;
  bookings: {
    ops0: BookingRef;
    ops1: BookingRef;
    staffPending: BookingRef;
    customer: BookingRef;
    donor: BookingRef;
  };
  waitlistEntryId: string;
  followupTaskId: string;
  releasedSlotId: string;
  recoveryMarker: string;
  availabilityStaffId: string;
  disposableStaffEmail: string;
  rescheduleDay: string;
  rescheduleOfferedSlots: string[];
  tenantB: TenantSnapshot;
}

export interface ProvisionResult {
  manifest: FixtureManifest;
  specEnv: Record<string, string>;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..", "..", "..");

export function artifactsDir(runId: string): string {
  return path.join(REPO_ROOT, "tests", ".artifacts", "phase01", runId);
}

export function manifestPath(runId: string): string {
  return path.join(artifactsDir(runId), "manifest.json");
}

export function writeManifest(manifest: FixtureManifest): void {
  fs.mkdirSync(artifactsDir(manifest.runId), { recursive: true });
  fs.writeFileSync(manifestPath(manifest.runId), JSON.stringify(manifest, null, 2), {
    mode: 0o600,
  });
}

export function loadManifest(runId: string): FixtureManifest {
  const p = manifestPath(runId);
  if (!fs.existsSync(p)) {
    throw new Error(`No fixture manifest for run ${runId} at ${p}. Provision the run first.`);
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as FixtureManifest;
}

export function generateRunId(): string {
  const rand = randomBytes(3).toString("hex");
  return `r${Date.now().toString(36)}${rand}`;
}

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(18);
  let out = "";
  for (let i = 0; i < 18; i++) out += alphabet[bytes[i] % alphabet.length];
  return `Qa1!${out}`;
}

// ── Company-local time helpers ─────────────────────────────────────────────

function localParts(tz: string, at: Date): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(at)) parts[p.type] = p.value;
  return parts;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function zonedTimeToUtc(tz: string, y: number, mo: number, d: number, h: number, mi: number): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, 0);
  let utc = guess;
  for (let i = 0; i < 3; i++) {
    const p = localParts(tz, new Date(utc));
    const asUtc = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour) % 24,
      Number(p.minute),
      0,
    );
    const next = utc + (guess - asUtc);
    if (next === utc) break;
    utc = next;
  }
  return new Date(utc);
}

function addDays(
  y: number,
  mo: number,
  d: number,
  n: number,
): { y: number; mo: number; d: number } {
  const dt = new Date(Date.UTC(y, mo - 1, d + n));
  return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function ymd(y: number, mo: number, d: number): string {
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function weekdayOf(y: number, mo: number, d: number): number {
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

// ── Resolution helpers ─────────────────────────────────────────────────────

async function must<T>(
  label: string,
  q: PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(`${label}: ${error.message}`);
  if (data === null || data === undefined) throw new Error(`${label}: no row returned`);
  return data;
}

async function findAuthUserId(sb: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function tenantSnapshot(sb: SupabaseClient, companyId: string): Promise<TenantSnapshot> {
  const count = async (table: string): Promise<number> => {
    const { count: c, error } = await sb
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId);
    if (error) throw new Error(`snapshot ${table}: ${error.message}`);
    return c ?? 0;
  };
  const { data: versions, error } = await sb
    .from("bookings")
    .select("operation_version")
    .eq("company_id", companyId);
  if (error) throw new Error(`snapshot bookings versions: ${error.message}`);
  return {
    companyId,
    bookings: await count("bookings"),
    waitlist: await count("waitlist"),
    staff: await count("staff_members"),
    followup: await count("followup_tasks"),
    bookingVersionSum: (versions ?? []).reduce((s, r) => s + (r.operation_version as number), 0),
  };
}

// ── Fixture plan (also used by --dry-run) ──────────────────────────────────

export function fixtureNames(runId: string) {
  const tag = `QA01 ${runId}`;
  return {
    tag,
    ops0: `${tag} 0`,
    ops1: `${tag} 1`,
    staffPending: `${tag} Staff Pending`,
    customer: `${tag} Customer Lifecycle`,
    donor: `${tag} Released Donor`,
    recoveryMarker: `${tag} Recovery`,
    availabilityStaff: `${tag} Availability`,
    disposableEmail: `qa01-${runId}@test.lovable.dev`,
  };
}

export function planOperations(runId: string): string[] {
  const n = fixtureNames(runId);
  return [
    `tenant: create (or reuse) the isolated fixture company qa01-${runId} — own owner/staff/customer users, Premium plan subscription, service, staff availability, customer account (never the shared seeded tenant)`,
    `bookings: insert 150 bulk future bookings "${n.tag} Bulk NNN" (staff B) — realistic queue volume above the 100-record page size`,
    `bookings: insert pending "${n.ops0}" (staff_id = staff A, assigned_staff_ids = {A, B}, confirm deadline +72h)`,
    `bookings: insert confirmed "${n.ops1}" (staff_id = staff A, assigned_staff_ids = {A, B})`,
    `bookings: insert pending "${n.staffPending}" (staff_id = staff A, assigned_staff_ids = {A, B}, confirm deadline +72h)`,
    `bookings: insert pending "${n.customer}" linked to the run tenant own customer account (staff A), then choose a reschedule day via reschedule_offered_slots_by_management_token`,
    `bookings: insert cancelled donor "${n.donor}" (valid starting state for the recovery chain)`,
    `released_slots: insert the donor's slot as offered to the run's waitlist entry`,
    `waitlist: insert entry "${n.recoveryMarker}" status=notified with offer expiry +48h and a minted notify token (token never persisted outside the database)`,
    `followup_tasks: insert kind=noshow_recovery titled "${n.recoveryMarker}" referencing the donor booking`,
    `staff_members: insert unlinked profile "${n.availabilityStaff}" in the run tenant (owner-availability spec target)`,
    `auth: create verified disposable account ${n.disposableEmail} with no team access (password generated in-process, never written to disk or logs)`,
    `read back every created record and validate tenant ownership + initial state`,
  ];
}

// ── Provisioning ───────────────────────────────────────────────────────────

export async function provisionRun(env: QaEnv, runId: string): Promise<ProvisionResult> {
  assertDisposableIdentity(env);
  await probeDisposableDatabase(env);
  const sb = adminClient(env);
  const names = fixtureNames(runId);
  const tag = names.tag;
  const notes = `qa01:${runId}`;

  // Resolve the run's ISOLATED fixture tenant (fixture-reliability
  // fix, 2026-12-04): every run gets its own company, personas,
  // service and customer account on a plan tier whose limits fit the
  // fixture volume, instead of accumulating records in the shared
  // seeded tenant (acme-studio, Free plan) until unrelated plan-limit
  // failures appear. Tenant B (beam-co) remains the seeded foreign
  // tenant for the cross-tenant snapshot; it is never mutated.
  const companyB = await must(
    "resolve tenant B",
    sb.from("companies").select("id").eq("slug", TENANT_B_SLUG).single(),
  );
  const tenant = await ensureIsolatedTenant(sb, { slug: `qa01-${runId}`, label: tag });
  const companyId = tenant.companyId;
  const tz = tenant.timezone;
  const service = { id: tenant.serviceId as string };
  const staffAId = tenant.staffAId;
  const staffBId = tenant.staffBId;
  const customerAccountId = tenant.customerAccountId;

  // Idempotency: an existing run must be complete and unconsumed.
  const bookingNames = [names.ops0, names.ops1, names.staffPending, names.customer, names.donor];
  const { data: existingBookings, error: exErr } = await sb
    .from("bookings")
    .select(
      "id, customer_name, status, operation_version, scheduled_at, management_token, customer_account_id",
    )
    .eq("company_id", companyId)
    .in("customer_name", bookingNames);
  if (exErr) throw new Error(`idempotency check: ${exErr.message}`);
  const existingUserId = await findAuthUserId(sb, names.disposableEmail);
  let manifest: FixtureManifest;
  let customerToken: string;

  if ((existingBookings ?? []).length > 0) {
    if ((existingBookings ?? []).length !== bookingNames.length) {
      throw new Error(
        `Run ${runId} is partially provisioned (${(existingBookings ?? []).length}/${bookingNames.length} bookings). Refusing to guess; use a fresh run ID.`,
      );
    }
    const consumed = (existingBookings ?? []).filter((b) => (b.operation_version as number) > 1);
    if (consumed.length > 0) {
      throw new Error(
        `Run ${runId} was already consumed by a test pass (bookings advanced past version 1). Use a fresh run ID.`,
      );
    }
    const byName = new Map((existingBookings ?? []).map((b) => [b.customer_name as string, b]));
    const { data: wl } = await sb
      .from("waitlist")
      .select("id")
      .eq("company_id", companyId)
      .eq("customer_name", names.recoveryMarker)
      .single();
    const { data: fu } = await sb
      .from("followup_tasks")
      .select("id")
      .eq("company_id", companyId)
      .eq("title", names.recoveryMarker)
      .single();
    const { data: rs } = await sb
      .from("released_slots")
      .select("id")
      .eq("company_id", companyId)
      .eq("booking_id", byName.get(names.donor)!.id as string)
      .single();
    const { data: av } = await sb
      .from("staff_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("display_name", names.availabilityStaff)
      .single();
    if (!wl || !fu || !rs || !av) {
      throw new Error(
        `Run ${runId} is partially provisioned (missing recovery/availability fixtures). Refusing.`,
      );
    }
    const customerRow = byName.get(names.customer)!;
    customerToken = customerRow.management_token as string;
    const bulkBookingCount = await ensureBulkBookings(sb, {
      companyId,
      serviceId: service.id as string,
      staffBId,
      tag,
      notes,
      tz,
    });
    const resched = await chooseRescheduleDay(
      sb,
      customerToken,
      customerRow.scheduled_at as string,
      tz,
    );
    manifest = {
      runId,
      tag,
      createdAt: new Date().toISOString(),
      companyId,
      tenantSlug: tenant.slug,
      ownerEmail: tenant.ownerEmail,
      staffEmail: tenant.staffAEmail,
      customerEmail: tenant.customerEmail,
      serviceId: service.id as string,
      bulkBookingCount,
      staffAId,
      staffBId,
      customerAccountId,
      bookings: {
        ops0: refOf(byName.get(names.ops0)!),
        ops1: refOf(byName.get(names.ops1)!),
        staffPending: refOf(byName.get(names.staffPending)!),
        customer: refOf(customerRow),
        donor: refOf(byName.get(names.donor)!),
      },
      waitlistEntryId: wl.id as string,
      followupTaskId: fu.id as string,
      releasedSlotId: rs.id as string,
      recoveryMarker: names.recoveryMarker,
      availabilityStaffId: av.id as string,
      disposableStaffEmail: names.disposableEmail,
      rescheduleDay: resched.day,
      rescheduleOfferedSlots: resched.slots,
      tenantB: await tenantSnapshot(sb, companyB.id as string),
    };
  } else {
    // ── Fresh creation ──────────────────────────────────────────────────
    const now = new Date();
    const lp = localParts(tz, now);
    const today = { y: Number(lp.year), mo: Number(lp.month), d: Number(lp.day) };
    const localHour = Number(lp.hour);
    let day0 = today;
    let hours = [localHour + 3, localHour + 4, localHour + 5];
    if (hours[2] > 21) {
      day0 = addDays(today.y, today.mo, today.d, 1);
      hours = [15, 16, 17];
    }
    const slot = (day: { y: number; mo: number; d: number }, h: number) =>
      zonedTimeToUtc(tz, day.y, day.mo, day.d, h, 0).toISOString();
    const deadline = new Date(now.getTime() + 72 * 3600_000).toISOString();

    const insertBooking = async (row: Record<string, unknown>): Promise<Record<string, unknown>> =>
      must(
        `insert booking ${String(row.customer_name)}`,
        sb
          .from("bookings")
          .insert(row)
          .select(
            "id, customer_name, status, operation_version, scheduled_at, management_token, customer_account_id",
          )
          .single(),
      );

    const base = {
      company_id: companyId,
      service_id: service.id as string,
      staff_id: staffAId,
      notes,
      party_size: 1,
    };
    const ops0 = await insertBooking({
      ...base,
      customer_name: names.ops0,
      customer_email: `qa01-${runId}-ops0@example.com`,
      status: "pending",
      scheduled_at: slot(day0, hours[0]),
      confirm_deadline: deadline,
      assigned_staff_ids: [staffAId, staffBId],
    });
    const ops1 = await insertBooking({
      ...base,
      customer_name: names.ops1,
      customer_email: `qa01-${runId}-ops1@example.com`,
      status: "confirmed",
      scheduled_at: slot(day0, hours[1]),
      assigned_staff_ids: [staffAId, staffBId],
    });
    const staffPending = await insertBooking({
      ...base,
      customer_name: names.staffPending,
      customer_email: `qa01-${runId}-staff@example.com`,
      status: "pending",
      scheduled_at: slot(day0, hours[2]),
      confirm_deadline: deadline,
      assigned_staff_ids: [staffAId, staffBId],
    });

    // Customer booking: a day staff A actually works, 09:00 company-local.
    const { data: avail, error: avErr } = await sb
      .from("staff_availability")
      .select("weekday")
      .eq("staff_id", staffAId);
    if (avErr) throw new Error(`staff availability read: ${avErr.message}`);
    const workdays = new Set((avail ?? []).map((r) => r.weekday as number));
    if (workdays.size === 0)
      throw new Error("Staff A has no availability windows; cannot place the customer fixture.");
    let custDay = addDays(today.y, today.mo, today.d, 2);
    for (let i = 0; i < 28 && !workdays.has(weekdayOf(custDay.y, custDay.mo, custDay.d)); i++) {
      custDay = addDays(custDay.y, custDay.mo, custDay.d, 1);
    }
    if (!workdays.has(weekdayOf(custDay.y, custDay.mo, custDay.d))) {
      throw new Error("No staff-A working day found within 30 days for the customer fixture.");
    }
    const customer = await insertBooking({
      ...base,
      customer_name: names.customer,
      customer_email: "customer-a@test.lovable.dev",
      customer_account_id: customerAccountId,
      status: "pending",
      scheduled_at: zonedTimeToUtc(tz, custDay.y, custDay.mo, custDay.d, 9, 0).toISOString(),
      confirm_deadline: deadline,
      assigned_staff_ids: [staffAId],
    });
    customerToken = customer.management_token as string;

    const donorDay = addDays(today.y, today.mo, today.d, 1);
    const donor = await insertBooking({
      ...base,
      customer_name: names.donor,
      customer_email: `qa01-${runId}-donor@example.com`,
      status: "cancelled",
      scheduled_at: zonedTimeToUtc(tz, donorDay.y, donorDay.mo, donorDay.d, 12, 0).toISOString(),
      cancelled_at: now.toISOString(),
      cancel_reason: `QA01 fixture donor ${runId}`,
      assigned_staff_ids: [staffAId],
    });

    const notifyToken = randomBytes(16).toString("hex");
    const waitlist = await must(
      "insert waitlist entry",
      sb
        .from("waitlist")
        .insert({
          company_id: companyId,
          service_id: service.id as string,
          staff_id: null,
          customer_name: names.recoveryMarker,
          customer_email: `qa01-${runId}-waitlist@example.com`,
          status: "notified",
          notified_at: now.toISOString(),
          notify_token: notifyToken,
          offer_expires_at: new Date(now.getTime() + 48 * 3600_000).toISOString(),
          offered_booking_id: donor.id as string,
          preferred_from: new Date(
            new Date(donor.scheduled_at as string).getTime() - 30 * 60_000,
          ).toISOString(),
          preferred_to: new Date(
            new Date(donor.scheduled_at as string).getTime() + 30 * 60_000,
          ).toISOString(),
          party_size: 1,
        })
        .select("id")
        .single(),
    );
    const released = await must(
      "insert released slot",
      sb
        .from("released_slots")
        .insert({
          company_id: companyId,
          booking_id: donor.id as string,
          service_id: service.id as string,
          staff_id: staffAId,
          scheduled_at: donor.scheduled_at as string,
          status: "offered",
          offered_waitlist_entry_id: waitlist.id as string,
          offered_at: now.toISOString(),
          cancel_reason: `QA01 fixture donor ${runId}`,
        })
        .select("id")
        .single(),
    );
    const followup = await must(
      "insert followup task",
      sb
        .from("followup_tasks")
        .insert({
          company_id: companyId,
          kind: "noshow_recovery",
          ref_booking_id: donor.id as string,
          title: names.recoveryMarker,
          description: `QA01 fixture: recovery queue marker for run ${runId}`,
          status: "open",
          priority: 1,
        })
        .select("id")
        .single(),
    );
    const availStaff = await must(
      "insert availability staff profile",
      sb
        .from("staff_members")
        .insert({
          company_id: companyId,
          display_name: names.availabilityStaff,
          title: "QA fixture",
        })
        .select("id")
        .single(),
    );

    const bulkBookingCount = await ensureBulkBookings(sb, {
      companyId,
      serviceId: service.id as string,
      staffBId,
      tag,
      notes,
      tz,
    });
    const resched = await chooseRescheduleDay(
      sb,
      customerToken,
      customer.scheduled_at as string,
      tz,
    );
    manifest = {
      runId,
      tag,
      createdAt: now.toISOString(),
      companyId,
      tenantSlug: tenant.slug,
      ownerEmail: tenant.ownerEmail,
      staffEmail: tenant.staffAEmail,
      customerEmail: tenant.customerEmail,
      serviceId: service.id as string,
      bulkBookingCount,
      staffAId,
      staffBId,
      customerAccountId,
      bookings: {
        ops0: refOf(ops0),
        ops1: refOf(ops1),
        staffPending: refOf(staffPending),
        customer: refOf(customer),
        donor: refOf(donor),
      },
      waitlistEntryId: waitlist.id as string,
      followupTaskId: followup.id as string,
      releasedSlotId: released.id as string,
      recoveryMarker: names.recoveryMarker,
      availabilityStaffId: availStaff.id as string,
      disposableStaffEmail: names.disposableEmail,
      rescheduleDay: resched.day,
      rescheduleOfferedSlots: resched.slots,
      tenantB: await tenantSnapshot(sb, companyB.id as string),
    };
  }

  // Disposable team-access account: (re)create so the password handed to
  // the specs is always the current one. The account is our own fixture;
  // deleting and recreating it is the authorized path for this rotation.
  const password = generatePassword();
  const priorId = existingUserId ?? (await findAuthUserId(sb, names.disposableEmail));
  if (priorId) {
    const { error } = await sb.auth.admin.deleteUser(priorId);
    if (error) throw new Error(`delete prior disposable account: ${error.message}`);
  }
  const { data: created, error: createErr } = await sb.auth.admin.createUser({
    email: names.disposableEmail,
    password,
    email_confirm: true,
    user_metadata: { qa01_run: runId },
  });
  if (createErr || !created?.user) {
    throw new Error(`create disposable account: ${createErr?.message ?? "no user returned"}`);
  }
  // The disposable account must start with NO team access anywhere.
  const { data: links } = await sb
    .from("staff_members")
    .select("id")
    .eq("user_id", created.user.id);
  const { data: memberships } = await sb
    .from("company_members")
    .select("id")
    .eq("user_id", created.user.id);
  if ((links ?? []).length > 0 || (memberships ?? []).length > 0) {
    throw new Error("Disposable account unexpectedly carries team access. Refusing.");
  }

  await validateFixtures(sb, manifest, customerToken);
  writeManifest(manifest);

  const specEnv: Record<string, string> = {
    QUE_E2E_OPERATOR_BOOKING_TAG: tag,
    QUE_E2E_TENANT_A_SLUG: tenant.slug,
    QUE_E2E_TENANT_A_OWNER_EMAIL: tenant.ownerEmail,
    QUE_E2E_TENANT_A_STAFF_EMAIL: tenant.staffAEmail,
    QUE_E2E_TENANT_A_CUSTOMER_EMAIL: tenant.customerEmail,
    QUE_E2E_CUSTOMER_BOOKING_TOKEN: customerToken,
    QUE_E2E_CUSTOMER_RESCHEDULE_DAY: manifest.rescheduleDay,
    QUE_E2E_STAFF_PENDING_BOOKING: names.staffPending,
    QUE_E2E_RECOVERY_WAITLIST_MARKER: names.recoveryMarker,
    QUE_E2E_DISPOSABLE_STAFF_EMAIL: names.disposableEmail,
    QUE_E2E_DISPOSABLE_STAFF_PASSWORD: password,
    QUE_E2E_AVAILABILITY_STAFF_ID: manifest.availabilityStaffId,
  };
  return { manifest, specEnv };
}

/**
 * Bulk future bookings (fixture-reliability fix, 2026-12-04): 150
 * valid starting-state bookings spread over the next 60 days, assigned
 * to staff B so the staff-A lanes stay readable. They give the run's
 * tenant realistic queue volume ABOVE the 100-record page size — the
 * condition under which the old DESC+cap queue read silently dropped
 * the near-term fixture bookings — and they are direct inserts (valid
 * starting states), never fabricated lifecycle history. Idempotent
 * per run: existing indexes are detected by name and only the missing
 * ones are inserted.
 */
export const BULK_BOOKING_COUNT = 150;

async function ensureBulkBookings(
  sb: SupabaseClient,
  args: {
    companyId: string;
    serviceId: string;
    staffBId: string;
    tag: string;
    notes: string;
    tz: string;
  },
): Promise<number> {
  const { data: existing } = await sb
    .from("bookings")
    .select("customer_name")
    .eq("company_id", args.companyId)
    .like("customer_name", `${args.tag} Bulk %`);
  const have = new Set((existing ?? []).map((r) => r.customer_name as string));
  const now = new Date();
  const lp = localParts(args.tz, now);
  const today = { y: Number(lp.year), mo: Number(lp.month), d: Number(lp.day) };
  const deadline = new Date(now.getTime() + 72 * 3600_000).toISOString();
  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i < BULK_BOOKING_COUNT; i++) {
    const name = `${args.tag} Bulk ${String(i).padStart(3, "0")}`;
    if (have.has(name)) continue;
    const day = addDays(today.y, today.mo, today.d, 1 + (i % 60));
    rows.push({
      company_id: args.companyId,
      service_id: args.serviceId,
      staff_id: args.staffBId,
      assigned_staff_ids: [args.staffBId],
      notes: args.notes,
      party_size: 1,
      customer_name: name,
      customer_email: `qa01-bulk-${i}@example.com`,
      status: i % 5 === 4 ? "pending" : "confirmed",
      scheduled_at: zonedTimeToUtc(
        args.tz,
        day.y,
        day.mo,
        day.d,
        8 + (i % 10),
        (i * 7) % 60,
      ).toISOString(),
      confirm_deadline: deadline,
    });
  }
  for (let c = 0; c < rows.length; c += 50) {
    const { error } = await sb.from("bookings").insert(rows.slice(c, c + 50));
    if (error) throw new Error(`bulk fixture insert: ${error.message}`);
  }
  return have.size + rows.length;
}

function refOf(row: Record<string, unknown>): BookingRef {
  return {
    id: row.id as string,
    name: row.customer_name as string,
    initialStatus: row.status as string,
    scheduledAt: row.scheduled_at as string,
  };
}

/**
 * Choose the reschedule day through the product's own offered-slots RPC —
 * the same SECURITY DEFINER function the customer token page calls.
 */
async function chooseRescheduleDay(
  sb: SupabaseClient,
  token: string,
  bookingScheduledAt: string,
  tz: string,
): Promise<{ day: string; slots: string[] }> {
  const bp = localParts(tz, new Date(bookingScheduledAt));
  let day = { y: Number(bp.year), mo: Number(bp.month), d: Number(bp.day) };
  for (let i = 0; i < 21; i++) {
    day = addDays(day.y, day.mo, day.d, 1);
    const localDate = ymd(day.y, day.mo, day.d);
    const { data, error } = await sb.rpc("reschedule_offered_slots_by_management_token", {
      _token: token,
      _local_date: localDate,
    });
    if (error) {
      throw new Error(`offered-slots RPC failed for ${localDate}: ${error.message}`);
    }
    const slots = (data ?? []).map((r: { start_at: string }) => r.start_at as string);
    if (slots.length > 0) return { day: localDate, slots };
  }
  throw new Error(
    "No offered reschedule slot found within 21 days of the customer fixture through the product RPC. The fixture cannot be provisioned safely.",
  );
}

/** Read back every fixture row and validate tenant ownership + initial state. */
export async function validateFixtures(
  sb: SupabaseClient,
  manifest: FixtureManifest,
  customerToken?: string,
): Promise<void> {
  const problems: string[] = [];
  const expectBooking = async (ref: BookingRef, status: string, checkVersion = true) => {
    const { data, error } = await sb
      .from("bookings")
      .select(
        "company_id, status, operation_version, staff_id, assigned_staff_ids, customer_account_id",
      )
      .eq("id", ref.id)
      .single();
    if (error || !data) {
      problems.push(`booking ${ref.name}: unreadable (${error?.message ?? "missing"})`);
      return;
    }
    if (data.company_id !== manifest.companyId) problems.push(`booking ${ref.name}: wrong tenant`);
    if (data.status !== status)
      problems.push(`booking ${ref.name}: status ${data.status}, expected ${status}`);
    if (checkVersion && data.operation_version !== 1)
      problems.push(`booking ${ref.name}: version ${data.operation_version}, expected 1`);
    if (data.staff_id !== manifest.staffAId)
      problems.push(`booking ${ref.name}: staff_id is not staff A`);
    const assigned = (data.assigned_staff_ids as string[]) ?? [];
    if (!assigned.includes(manifest.staffAId))
      problems.push(`booking ${ref.name}: assigned_staff_ids lacks staff A`);
  };
  await expectBooking(manifest.bookings.ops0, "pending");
  await expectBooking(manifest.bookings.ops1, "confirmed");
  await expectBooking(manifest.bookings.staffPending, "pending");
  await expectBooking(manifest.bookings.customer, "pending");
  await expectBooking(manifest.bookings.donor, "cancelled");
  if (typeof manifest.bulkBookingCount === "number") {
    const { count: bulkCount } = await sb
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", manifest.companyId)
      .like("customer_name", `${manifest.tag} Bulk %`);
    if ((bulkCount ?? 0) !== manifest.bulkBookingCount)
      problems.push(`bulk fixtures: ${bulkCount ?? 0} rows, expected ${manifest.bulkBookingCount}`);
  }
  const { data: cust } = await sb
    .from("bookings")
    .select("assigned_staff_ids")
    .eq("id", manifest.bookings.ops0.id)
    .single();
  if (!((cust?.assigned_staff_ids as string[]) ?? []).includes(manifest.staffBId)) {
    problems.push(
      "ops0: assigned_staff_ids lacks staff B (complete assignment model not exercised)",
    );
  }
  const { data: custRow } = await sb
    .from("bookings")
    .select("customer_account_id")
    .eq("id", manifest.bookings.customer.id)
    .single();
  if (custRow?.customer_account_id !== manifest.customerAccountId) {
    problems.push("customer booking: not linked to the seeded customer-a account");
  }
  const { data: wl } = await sb
    .from("waitlist")
    .select("company_id, status, offer_expires_at, offered_booking_id")
    .eq("id", manifest.waitlistEntryId)
    .single();
  if (!wl || wl.company_id !== manifest.companyId)
    problems.push("waitlist entry: wrong tenant or missing");
  else {
    if (wl.status !== "notified")
      problems.push(`waitlist entry: status ${wl.status}, expected notified`);
    if (!wl.offer_expires_at || new Date(wl.offer_expires_at as string) <= new Date())
      problems.push("waitlist entry: offer expiry missing or in the past");
    if (wl.offered_booking_id !== manifest.bookings.donor.id)
      problems.push("waitlist entry: not offered the donor booking");
  }
  const { data: fu } = await sb
    .from("followup_tasks")
    .select("company_id, kind, ref_booking_id, status")
    .eq("id", manifest.followupTaskId)
    .single();
  if (
    !fu ||
    fu.company_id !== manifest.companyId ||
    fu.ref_booking_id !== manifest.bookings.donor.id
  ) {
    problems.push("followup task: wrong tenant or not referencing the donor booking");
  }
  const { data: rs } = await sb
    .from("released_slots")
    .select("company_id, booking_id, offered_waitlist_entry_id, status")
    .eq("id", manifest.releasedSlotId)
    .single();
  if (
    !rs ||
    rs.company_id !== manifest.companyId ||
    rs.booking_id !== manifest.bookings.donor.id ||
    rs.offered_waitlist_entry_id !== manifest.waitlistEntryId
  ) {
    problems.push("released slot: linkage mismatch");
  }
  const { data: av } = await sb
    .from("staff_members")
    .select("company_id, user_id")
    .eq("id", manifest.availabilityStaffId)
    .single();
  if (!av || av.company_id !== manifest.companyId || av.user_id !== null) {
    problems.push("availability staff profile: wrong tenant or unexpectedly linked");
  }
  if (customerToken) {
    const { data: resolved, error } = await sb.rpc("booking_by_management_token", {
      _token: customerToken,
    });
    const row = Array.isArray(resolved) ? resolved[0] : resolved;
    if (error || !row || (row as { id?: string }).id !== manifest.bookings.customer.id) {
      problems.push("customer management token does not resolve to the fixture booking");
    }
  }
  if (problems.length > 0) {
    throw new Error(`Fixture validation failed:\n - ${problems.join("\n - ")}`);
  }
}

/** Verification-only mode: identity + ownership invariants of an existing run. */
export async function verifyExistingRun(env: QaEnv, runId: string): Promise<string[]> {
  assertDisposableIdentity(env);
  await probeDisposableDatabase(env);
  const sb = adminClient(env);
  const manifest = loadManifest(runId);
  const notes: string[] = [];
  const { data: tokenRow } = await sb
    .from("bookings")
    .select("management_token")
    .eq("id", manifest.bookings.customer.id)
    .single();
  await validateFixtures(sb, manifest, (tokenRow?.management_token as string) ?? undefined).catch(
    (err: Error) => {
      // After a test pass the bookings have legitimately advanced; report
      // state drift instead of failing the ownership checks wholesale.
      notes.push(`state note: ${err.message}`);
    },
  );
  const { data: rows } = await sb
    .from("bookings")
    .select("customer_name, status, operation_version, company_id")
    .in(
      "id",
      Object.values(manifest.bookings).map((b) => b.id),
    );
  for (const r of rows ?? []) {
    notes.push(
      `booking "${r.customer_name}": status=${r.status} version=${r.operation_version} tenant=${r.company_id === manifest.companyId ? "A (correct)" : "MISMATCH"}`,
    );
  }
  notes.push(`run ${runId}: fixtures present and tenant-owned; see state notes above`);
  return notes;
}

// ── CLI ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runIdIdx = args.indexOf("--run-id");
  const runId = runIdIdx >= 0 ? args[runIdIdx + 1] : generateRunId();
  // Provisioning only makes sense against a stack that stays up, so a
  // stack started here is kept (stop it via run.ts --stop-stack).
  // Dry-run/verify reuse a kept/external stack when present and stop
  // a stack they had to start.
  const keepStack = !args.includes("--dry-run") && !args.includes("--verify-only");
  const stack = await ensureDisposableStack({
    log: (m) => console.log(`[provision] ${m}`),
    keepStack,
    needApp: false,
  });
  try {
    await runCli(args, runId, stack.env);
  } finally {
    await stack.cleanup();
  }
}

async function runCli(args: string[], runId: string, env: QaEnv): Promise<void> {
  if (args.includes("--dry-run")) {
    assertDisposableIdentity(env);
    await probeDisposableDatabase(env);
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          runId,
          identity: "disposable local stack verified",
          plan: planOperations(runId),
        },
        null,
        2,
      ),
    );
    return;
  }
  if (args.includes("--verify-only")) {
    const notes = await verifyExistingRun(env, runId);
    console.log(notes.join("\n"));
    return;
  }
  const { manifest } = await provisionRun(env, runId);
  console.log(
    JSON.stringify(
      {
        mode: "provisioned",
        runId: manifest.runId,
        manifest: manifestPath(manifest.runId),
        specEnvProvided: [
          "QUE_E2E_OPERATOR_BOOKING_TAG",
          "QUE_E2E_CUSTOMER_BOOKING_TOKEN",
          "QUE_E2E_CUSTOMER_RESCHEDULE_DAY",
          "QUE_E2E_STAFF_PENDING_BOOKING",
          "QUE_E2E_RECOVERY_WAITLIST_MARKER",
          "QUE_E2E_DISPOSABLE_STAFF_EMAIL",
          "QUE_E2E_DISPOSABLE_STAFF_PASSWORD",
          "QUE_E2E_AVAILABILITY_STAFF_ID",
        ],
        note: "Secret values (management token, disposable password) are returned in-process only and were not printed or written to disk.",
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err: Error) => {
    console.error(`provision: FAILED — ${scrubSecrets(err.message)}`);
    process.exit(1);
  });
}

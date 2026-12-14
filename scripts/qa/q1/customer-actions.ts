/**
 * Phase Q1 — disposable-stack qualification of customer account actions.
 *
 * Exercises the customer action surfaces against real disposable Auth +
 * PostgREST with database readback for every property:
 *   (a) ownership — a customer session acts only on bookings linked to
 *       its own customer_accounts identity;
 *   (b) tenant scope — no action or read crosses tenants;
 *   (c) unlink + history privacy — after unlink the account branch no
 *       longer resolves history; reads never expose another customer;
 *   (d) confirm / reschedule / cancel — policy (deadlines, windows,
 *       allowed states) + operation_version checks on each action;
 *   (e) audit — every session action writes booking_lifecycle_events
 *       with actor_kind 'customer_session' and actor_id = the user;
 *   (f) slot release + recovery — a session cancellation releases the
 *       slot and the confirm-release sweep offers it to the waitlist,
 *       the same path as an operator cancellation;
 *   (g) concurrency — a stale session action racing an operator update
 *       is rejected PT409, never silently applied.
 *
 * Existing surfaces are qualified as-is (management-token RPCs are the
 * Phase 01 browser suite's subject; session reads replicate the
 * listMyCustomerBookings handler's two parameterized lookups through
 * the caller's own JWT, which is exactly the client the handler uses).
 * The session mutation RPCs come from migration
 * 20261203210000_customer_session_booking_actions.sql.
 *
 * Disposable loopback stack only (../phase01/disposable), fail-closed
 * identity via ../phase01/env. Secrets
 * (passwords, tokens) live in process memory only; the manifest and
 * reports carry IDs and markers only.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { ensureDisposableStack } from "../phase01/disposable";
import { DISPOSABLE_IDENTITY_LABEL, adminClient, type QaEnv, scrubSecrets } from "../phase01/env";
import { REPO_ROOT, generateRunId } from "../phase01/provision";
import { ensureIsolatedTenant } from "../phase01/tenant";

const SEEDED_PASSWORD = "Test1234!";

interface Check {
  property: string;
  name: string;
  ok: boolean;
  detail: string;
}

const checks: Check[] = [];
function check(property: string, name: string, ok: boolean, detail: string): void {
  checks.push({ property, name, ok, detail });
  console.log(`[q1] ${ok ? "PASS" : "FAIL"} (${property}) ${name} — ${detail}`);
}

interface Session {
  email: string;
  userId: string;
  accessToken: string;
}

async function signIn(env: QaEnv, email: string, password: string): Promise<Session> {
  const res = await fetch(`${env.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in failed for a fixture actor (HTTP ${res.status})`);
  const body = (await res.json()) as { access_token: string; user: { id: string } };
  return { email, userId: body.user.id, accessToken: body.access_token };
}

interface RpcResult {
  status: number;
  body: unknown;
  errorCode: string | null;
  errorMessage: string | null;
}

/** Narrow an RPC body to a record for single-field reads. */
function bodyRecord(body: unknown): Record<string, unknown> | null {
  return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null;
}

async function rpc(
  env: QaEnv,
  token: string | null,
  fn: string,
  args: Record<string, unknown>,
): Promise<RpcResult> {
  const headers: Record<string, string> = {
    apikey: env.publishableKey,
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return {
    status: res.status,
    body,
    errorCode: (bodyRecord(body)?.code ?? null) as string | null,
    errorMessage: (bodyRecord(body)?.message ?? null) as string | null,
  };
}

async function restGet(
  env: QaEnv,
  token: string,
  query: string,
): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(`${env.supabaseUrl}/rest/v1/${query}`, {
    headers: { apikey: env.publishableKey, Authorization: `Bearer ${token}` },
  });
  if (!res.ok)
    throw new Error(`PostgREST read failed (HTTP ${res.status}) for ${query.split("?")[0]}`);
  return (await res.json()) as Array<Record<string, unknown>>;
}

/** The listMyCustomerBookings handler's account lookup, via the caller's JWT.
 * The handler is account-only (no verified-email branch) and returns []
 * when the caller has no customer_accounts row; link suppressions
 * additionally hide suppressed companies server-side. */
async function sessionVisibleBookingIds(env: QaEnv, s: Session): Promise<Set<string>> {
  const accounts = await restGet(
    env,
    s.accessToken,
    `customer_accounts?select=id&user_id=eq.${s.userId}`,
  );
  const ids = new Set<string>();
  if (!accounts.length) return ids;
  const inList = accounts.map((a) => a.id).join(",");
  const byAccount = await restGet(
    env,
    s.accessToken,
    `bookings?select=id&customer_account_id=in.(${inList})`,
  );
  for (const r of byAccount) ids.add(r.id as string);
  return ids;
}

function zonedParts(tz: string, d: Date): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(d);
  const map: Record<string, number> = {};
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  for (const p of parts) {
    if (p.type === "weekday") map.weekday = weekdayMap[p.value];
    else if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  return map;
}

function zonedTimeToUtc(tz: string, y: number, mo: number, d: number, h: number, mi: number): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, 0);
  const actual = zonedParts(tz, new Date(guess));
  const actualUtc = Date.UTC(
    actual.year,
    actual.month - 1,
    actual.day,
    actual.hour,
    actual.minute,
    actual.second,
  );
  return new Date(guess + (guess - actualUtc));
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runIdIdx = args.indexOf("--run-id");
  const runId = runIdIdx >= 0 ? args[runIdIdx + 1] : generateRunId();
  const publish = args.includes("--publish-evidence");
  // Same disposable environment as Phase 01: reuse a kept/external
  // stack when present, otherwise start one (app included — the
  // sweep step calls the app's confirm-release cron endpoint) and
  // stop it afterwards unless --keep-stack.
  const stack = await ensureDisposableStack({
    log: (m) => console.log(`[q1] ${m}`),
    keepStack: args.includes("--keep-stack"),
  });
  try {
    await runQ1(runId, publish, stack.env);
  } finally {
    await stack.cleanup();
  }
}

async function runQ1(runId: string, publish: boolean, env: QaEnv): Promise<void> {
  const admin = adminClient(env);
  const tag = `Q1 ${runId}`;
  const notes = `q1:${runId}`;
  console.log(`[q1] run ${runId}: identity ok (${DISPOSABLE_IDENTITY_LABEL})`);

  // ── Resolve tenants, service, staff, customer ──────────────────────
  // Tenant A is an ISOLATED per-run fixture tenant (own personas,
  // Premium plan) from the shared scaffolding — never the shared
  // seeded tenant, whose accumulated history produced unrelated
  // plan-limit (P0001) failures in this harness (accumulated December
  // fixtures pushed acme-studio past its 50/month Free cap). Tenant B
  // stays the seeded beam-co for the cross-tenant control checks.
  const tenant = await ensureIsolatedTenant(admin, { slug: `qa01-q1-${runId}`, label: tag });
  const tenantA = { id: tenant.companyId, timezone: tenant.timezone };
  const { data: companies } = await admin.from("companies").select("id, slug, timezone");
  const tenantB = (companies ?? []).find((c) => c.slug === "beam-co");
  if (!tenantB) throw new Error("seeded tenant B not found");
  const tzA = tenantA.timezone;
  const svcA = { id: tenant.serviceId };
  const { data: svcB } = await admin
    .from("services")
    .select("id")
    .eq("company_id", tenantB.id)
    .limit(1)
    .maybeSingle();
  const staffAId = tenant.staffAId;
  const { data: staffBRow } = await admin
    .from("staff_members")
    .select("id")
    .eq("company_id", tenantB.id)
    .limit(1)
    .maybeSingle();
  const customerAAccountId = tenant.customerAccountId;
  const customerAEmail = tenant.customerEmail;

  // ── Disposable customers: B (tenant A), C (tenant B) ─────────────────
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const genPassword = (): string => {
    let out = "Qa1!";
    for (let i = 0; i < 18; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  };
  async function makeCustomer(
    label: string,
    companyId: string,
  ): Promise<{ session: Session; accountId: string }> {
    const email = `q1-${label}-${runId}@test.lovable.dev`;
    const password = genPassword();
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error || !created?.user)
      throw new Error(`disposable customer create failed: ${error?.message}`);
    const { data: acct, error: acctErr } = await admin
      .from("customer_accounts")
      .insert({ user_id: created.user.id, company_id: companyId, email })
      .select("id")
      .single();
    if (acctErr || !acct) throw new Error(`disposable account link failed: ${acctErr?.message}`);
    const session = await signIn(env, email, password);
    return { session, accountId: acct.id as string };
  }
  const custB = await makeCustomer("b", tenantA.id);
  const custC = svcB && staffBRow ? await makeCustomer("c", tenantB.id) : null;

  const sessionA = await signIn(env, tenant.customerEmail, SEEDED_PASSWORD);
  const sessionOwner = await signIn(env, tenant.ownerEmail, SEEDED_PASSWORD);
  const sessionStaff = await signIn(env, tenant.staffAEmail, SEEDED_PASSWORD);

  // ── Fixture bookings ─────────────────────────────────────────────────
  const { data: avail } = await admin
    .from("staff_availability")
    .select("weekday")
    .eq("staff_id", staffAId);
  const workdays = new Set((avail ?? []).map((a: { weekday: number }) => a.weekday));
  function workingDay(daysAhead: number, hour: number): Date {
    for (let i = daysAhead; i < daysAhead + 14; i++) {
      const probe = new Date(Date.now() + i * 86_400_000);
      const p = zonedParts(tzA, probe);
      if (workdays.has(p.weekday)) {
        return zonedTimeToUtc(tzA, p.year, p.month, p.day, hour, 0);
      }
    }
    throw new Error("no working day found for fixture");
  }
  let fixtureSeq = 0;
  async function makeBooking(opts: {
    companyId: string;
    serviceId: string;
    staffId: string;
    accountId: string | null;
    email: string;
    name: string;
    when: Date;
    status: string;
    confirmDeadline?: Date | null;
  }): Promise<string> {
    fixtureSeq += 1;
    const { data, error } = await admin
      .from("bookings")
      .insert({
        company_id: opts.companyId,
        service_id: opts.serviceId,
        staff_id: opts.staffId,
        assigned_staff_ids: [opts.staffId],
        customer_account_id: opts.accountId,
        customer_name: `${tag} ${opts.name}`,
        customer_email: opts.email,
        scheduled_at: opts.when.toISOString(),
        status: opts.status,
        confirm_deadline:
          opts.confirmDeadline === undefined ? null : (opts.confirmDeadline?.toISOString() ?? null),
        party_size: 1,
        notes,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`fixture booking failed: ${error?.message}`);
    return data.id as string;
  }

  const in72h = new Date(Date.now() + 72 * 3_600_000);
  const bkConfirm = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: customerAAccountId,
    email: customerAEmail,
    name: "Confirm",
    when: workingDay(3, 9),
    status: "pending",
    confirmDeadline: in72h,
  });
  const bkDeadline = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: customerAAccountId,
    email: customerAEmail,
    name: "Deadline",
    when: workingDay(3, 10),
    status: "pending",
    confirmDeadline: new Date(Date.now() - 3_600_000),
  });
  const bkReschedule = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: customerAAccountId,
    email: customerAEmail,
    name: "Reschedule",
    when: workingDay(3, 11),
    status: "confirmed",
  });
  // The cancel fixture needs an instant no other live booking holds for
  // staff A: the sweep closes a released slot as "rebooked" when the
  // instant is occupied, which is correct behavior — so pick a free
  // late-afternoon instant on a working day and verify it is unheld.
  async function freeInstant(): Promise<Date> {
    for (let dayOff = 4; dayOff < 18; dayOff++) {
      for (const [h, m] of [
        [15, 30],
        [16, 0],
        [15, 0],
        [16, 30],
        [14, 30],
      ] as const) {
        const candidate = workingDay(dayOff, h);
        candidate.setUTCMinutes(m === 0 ? candidate.getUTCMinutes() : m);
        const { data: clash } = await admin
          .from("bookings")
          .select("id")
          .eq("staff_id", staffAId)
          .eq("scheduled_at", candidate.toISOString())
          .in("status", ["pending", "confirmed"])
          .limit(1);
        if (!clash || clash.length === 0) return candidate;
      }
    }
    throw new Error("no free fixture instant found");
  }
  const bkCancel = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: customerAAccountId,
    email: customerAEmail,
    name: "Cancel",
    when: await freeInstant(),
    status: "confirmed",
  });
  const bkStale = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: customerAAccountId,
    email: customerAEmail,
    name: "Stale",
    when: workingDay(4, 10),
    status: "pending",
    confirmDeadline: in72h,
  });
  const bkRace = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: customerAAccountId,
    email: customerAEmail,
    name: "Race",
    when: workingDay(4, 11),
    status: "pending",
    confirmDeadline: in72h,
  });
  const bkForeign = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: custB.accountId,
    email: custB.session.email,
    name: "Foreign",
    when: workingDay(5, 9),
    status: "pending",
    confirmDeadline: in72h,
  });
  const bkUnlinked = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: null,
    email: customerAEmail,
    name: "Unlinked",
    when: workingDay(5, 10),
    status: "pending",
    confirmDeadline: in72h,
  });
  const bkB = await makeBooking({
    companyId: tenantA.id,
    serviceId: svcA!.id,
    staffId: staffAId,
    accountId: custB.accountId,
    email: custB.session.email,
    name: "Bee",
    when: workingDay(5, 11),
    status: "pending",
    confirmDeadline: in72h,
  });
  let bkTenantB: string | null = null;
  if (custC && svcB && staffBRow) {
    bkTenantB = await makeBooking({
      companyId: tenantB.id,
      serviceId: svcB.id,
      staffId: staffBRow.id,
      accountId: custC.accountId,
      email: custC.session.email,
      name: "TenantB",
      when: new Date(Date.now() + 4 * 86_400_000),
      status: "pending",
      confirmDeadline: in72h,
    });
  }

  /** Booking row fields this harness reads back from the database. */
  interface BookingRow {
    id: string;
    status: string;
    operation_version: number;
    scheduled_at: string;
    customer_account_id: string | null;
    cancel_reason?: string | null;
  }

  async function bookingRow(id: string): Promise<BookingRow> {
    const { data } = await admin.from("bookings").select("*").eq("id", id).single();
    return data as BookingRow;
  }
  /** Lifecycle event fields this harness asserts on. */
  interface LifecycleEventRow {
    actor_kind?: string;
    actor_id?: string;
    previous_status?: string;
    next_status?: string;
    previous_version?: number;
    next_version?: number;
  }

  async function eventsOf(id: string): Promise<LifecycleEventRow[]> {
    const { data } = await admin
      .from("booking_lifecycle_events")
      .select("*")
      .eq("booking_id", id)
      .order("created_at", { ascending: true });
    return data ?? [];
  }

  // ── (a)/(b) ownership + tenant scope on actions ──────────────────────
  const foreignAttempt = await rpc(
    env,
    sessionA.accessToken,
    "confirm_booking_for_session_customer",
    {
      _booking_id: bkForeign,
      _expected_version: 1,
    },
  );
  check(
    "a",
    "session confirm on another customer's booking is refused as not found",
    foreignAttempt.errorMessage === "Booking not found." &&
      (await bookingRow(bkForeign)).status === "pending",
    `error=${foreignAttempt.errorMessage}; foreign booking still pending v${(await bookingRow(bkForeign)).operation_version}`,
  );

  const unlinkedAttempt = await rpc(
    env,
    sessionA.accessToken,
    "confirm_booking_for_session_customer",
    {
      _booking_id: bkUnlinked,
      _expected_version: 1,
    },
  );
  check(
    "a",
    "email-matched but UNLINKED booking is not session-actionable (linked identity only)",
    unlinkedAttempt.errorMessage === "Booking not found." &&
      (await bookingRow(bkUnlinked)).status === "pending",
    `error=${unlinkedAttempt.errorMessage}`,
  );

  const staffAttempt = await rpc(
    env,
    sessionStaff.accessToken,
    "confirm_booking_for_session_customer",
    {
      _booking_id: bkConfirm,
      _expected_version: 1,
    },
  );
  check(
    "a",
    "staff session (no customer identity) cannot session-confirm",
    staffAttempt.errorMessage === "Booking not found.",
    `error=${staffAttempt.errorMessage}`,
  );

  const anonAttempt = await rpc(env, null, "confirm_booking_for_session_customer", {
    _booking_id: bkConfirm,
    _expected_version: 1,
  });
  check(
    "a",
    "anonymous callers hold no EXECUTE on the session RPCs",
    anonAttempt.status >= 400 && (await bookingRow(bkConfirm)).status === "pending",
    `HTTP ${anonAttempt.status}; booking untouched`,
  );

  if (bkTenantB && custC) {
    const crossAttempt = await rpc(
      env,
      sessionA.accessToken,
      "confirm_booking_for_session_customer",
      {
        _booking_id: bkTenantB,
        _expected_version: 1,
      },
    );
    check(
      "b",
      "tenant A customer cannot act on a tenant B booking",
      crossAttempt.errorMessage === "Booking not found." &&
        (await bookingRow(bkTenantB)).status === "pending",
      `error=${crossAttempt.errorMessage}`,
    );
    const ownB = await rpc(env, custC.session.accessToken, "confirm_booking_for_session_customer", {
      _booking_id: bkTenantB,
      _expected_version: 1,
    });
    check(
      "b",
      "tenant B customer CAN act on their own tenant B booking (control)",
      ownB.status === 200 && (await bookingRow(bkTenantB)).status === "confirmed",
      `HTTP ${ownB.status}; status=${(await bookingRow(bkTenantB)).status}`,
    );
  } else {
    check(
      "b",
      "tenant B control fixtures available",
      false,
      "tenant B lacks a service or staff row to seed the control booking",
    );
  }

  // ── (a)/(b)/(c) session reads ────────────────────────────────────────
  const visibleA = await sessionVisibleBookingIds(env, sessionA);
  check(
    "a",
    "session read resolves the customer's own linked bookings",
    visibleA.has(bkConfirm) && visibleA.has(bkReschedule),
    `${visibleA.size} bookings visible to customer A`,
  );
  check(
    "b",
    "session read never exposes another customer's bookings",
    !visibleA.has(bkForeign) && !visibleA.has(bkB) && (bkTenantB ? !visibleA.has(bkTenantB) : true),
    "foreign + tenant-B bookings absent from customer A's read set",
  );
  const visibleB = await sessionVisibleBookingIds(env, custB.session);
  check(
    "c",
    "second customer's read set contains only their own bookings",
    visibleB.has(bkB) && !visibleB.has(bkConfirm) && !visibleB.has(bkReschedule),
    `${visibleB.size} bookings visible to customer B`,
  );

  // ── (d)/(e) confirm: happy path, version + audit ─────────────────────
  const confirmRes = await rpc(env, sessionA.accessToken, "confirm_booking_for_session_customer", {
    _booking_id: bkConfirm,
    _expected_version: 1,
  });
  const afterConfirm = await bookingRow(bkConfirm);
  const confirmEvents = await eventsOf(bkConfirm);
  check(
    "d",
    "session confirm succeeds with the current version",
    confirmRes.status === 200 &&
      afterConfirm.status === "confirmed" &&
      afterConfirm.operation_version === 2,
    `HTTP ${confirmRes.status}; status=${afterConfirm.status} v${afterConfirm.operation_version}`,
  );
  check(
    "e",
    "session confirm writes a customer_session event attributed to the user",
    confirmEvents.length === 1 &&
      confirmEvents[0].actor_kind === "customer_session" &&
      confirmEvents[0].actor_id === sessionA.userId &&
      confirmEvents[0].previous_status === "pending" &&
      confirmEvents[0].next_status === "confirmed" &&
      confirmEvents[0].previous_version === 1 &&
      confirmEvents[0].next_version === 2,
    JSON.stringify(
      confirmEvents.map((e) => `${e.actor_kind}/${e.previous_status}->${e.next_status}`),
    ),
  );

  const replayRes = await rpc(env, sessionA.accessToken, "confirm_booking_for_session_customer", {
    _booking_id: bkConfirm,
    _expected_version: afterConfirm.operation_version,
  });
  check(
    "d",
    "session confirm replay with the current version is idempotent (already_confirmed, no second event)",
    replayRes.status === 200 &&
      bodyRecord(replayRes.body)?.already_confirmed === true &&
      (await eventsOf(bkConfirm)).length === 1,
    `HTTP ${replayRes.status}; events=${(await eventsOf(bkConfirm)).length}`,
  );

  const deadlineRes = await rpc(env, sessionA.accessToken, "confirm_booking_for_session_customer", {
    _booking_id: bkDeadline,
    _expected_version: 1,
  });
  check(
    "d",
    "session confirm past the confirm deadline is rejected by policy",
    deadlineRes.errorMessage === "Confirmation deadline has passed." &&
      (await bookingRow(bkDeadline)).status === "pending",
    `error=${deadlineRes.errorMessage}`,
  );

  const nullVersionRes = await rpc(
    env,
    sessionA.accessToken,
    "confirm_booking_for_session_customer",
    {
      _booking_id: bkStale,
      _expected_version: null,
    },
  );
  check(
    "d",
    "session actions require an expected version (no legacy NULL skip)",
    nullVersionRes.errorMessage === "expected_version_required",
    `error=${nullVersionRes.errorMessage}`,
  );

  // ── (d)/(e) reschedule via the session offered-slots read ────────────
  const beforeResched = await bookingRow(bkReschedule);
  let offered: Array<Record<string, unknown>> = [];
  let offeredDay = "";
  for (let i = 1; i <= 14 && offered.length === 0; i++) {
    const day = new Date(Date.parse(beforeResched.scheduled_at) + i * 86_400_000);
    offeredDay = day.toISOString().slice(0, 10);
    const res = await rpc(
      env,
      sessionA.accessToken,
      "reschedule_offered_slots_for_session_customer",
      {
        _booking_id: bkReschedule,
        _local_date: offeredDay,
      },
    );
    if (res.status === 200 && Array.isArray(res.body) && res.body.length > 0) offered = res.body;
  }
  check(
    "d",
    "session offered-slots read returns genuine offered slots for an owned booking",
    offered.length > 0,
    `${offered.length} slots on ${offeredDay}`,
  );
  const foreignSlots = await rpc(
    env,
    sessionA.accessToken,
    "reschedule_offered_slots_for_session_customer",
    {
      _booking_id: bkForeign,
      _local_date: offeredDay,
    },
  );
  check(
    "a",
    "session offered-slots read on another customer's booking returns empty (no oracle)",
    foreignSlots.status === 200 &&
      Array.isArray(foreignSlots.body) &&
      foreignSlots.body.length === 0,
    `HTTP ${foreignSlots.status}; rows=${Array.isArray(foreignSlots.body) ? foreignSlots.body.length : "?"}`,
  );
  if (offered.length > 0) {
    const target = offered[0].start_at as string;
    const reschedRes = await rpc(
      env,
      sessionA.accessToken,
      "reschedule_booking_for_session_customer",
      {
        _booking_id: bkReschedule,
        _expected_version: beforeResched.operation_version,
        _scheduled_at: target,
      },
    );
    const afterResched = await bookingRow(bkReschedule);
    const reschedEvents = await eventsOf(bkReschedule);
    check(
      "d",
      "session reschedule lands exactly on an offered slot and demotes confirmed -> pending",
      reschedRes.status === 200 &&
        afterResched.scheduled_at === target &&
        afterResched.status === "pending" &&
        afterResched.operation_version === beforeResched.operation_version + 1,
      `HTTP ${reschedRes.status}; at=${afterResched.scheduled_at} status=${afterResched.status} v${afterResched.operation_version}`,
    );
    check(
      "e",
      "session reschedule writes a customer_session event",
      reschedEvents.length === 1 &&
        reschedEvents[0].actor_kind === "customer_session" &&
        reschedEvents[0].actor_id === sessionA.userId &&
        reschedEvents[0].next_status === "pending",
      JSON.stringify(
        reschedEvents.map((e) => `${e.actor_kind}/${e.previous_status}->${e.next_status}`),
      ),
    );
    const notOffered = new Date(Date.parse(afterResched.scheduled_at) + 47 * 60_000).toISOString();
    const badSlotRes = await rpc(
      env,
      sessionA.accessToken,
      "reschedule_booking_for_session_customer",
      {
        _booking_id: bkReschedule,
        _expected_version: afterResched.operation_version,
        _scheduled_at: notOffered,
      },
    );
    check(
      "d",
      "session reschedule to a non-offered instant is refused by strict admission",
      badSlotRes.status >= 400 && (await bookingRow(bkReschedule)).scheduled_at === target,
      `error=${badSlotRes.errorMessage}; booking unmoved`,
    );
  }

  // ── (f) cancel: slot release + recovery sweep ────────────────────────
  const { data: waitRow } = await admin
    .from("waitlist")
    .insert({
      company_id: tenantA.id,
      service_id: svcA!.id,
      staff_id: staffAId,
      customer_name: `${tag} Waiter`,
      customer_email: `q1-waiter-${runId}@test.lovable.dev`,
      preferred_from: new Date(
        Date.parse((await bookingRow(bkCancel)).scheduled_at) - 30 * 60_000,
      ).toISOString(),
      preferred_to: new Date(
        Date.parse((await bookingRow(bkCancel)).scheduled_at) + 30 * 60_000,
      ).toISOString(),
      // The product join flow (joinWaitlist in workflows.functions.ts)
      // mints the notify token at entry creation; the sweep only
      // offers the slot. Mirror that starting state exactly.
      notify_token: crypto.randomUUID().replace(/-/g, ""),
      status: "waiting",
      party_size: 1,
    })
    .select("id")
    .single();
  const waitlistId = waitRow.id as string;
  const cancelVersion = (await bookingRow(bkCancel)).operation_version as number;
  const cancelRes = await rpc(env, sessionA.accessToken, "cancel_booking_for_session_customer", {
    _booking_id: bkCancel,
    _expected_version: cancelVersion,
    _reason: "Q1 session cancel",
  });
  const afterCancel = await bookingRow(bkCancel);
  const cancelEvents = await eventsOf(bkCancel);
  check(
    "d",
    "session cancel succeeds with the current version and records the reason",
    cancelRes.status === 200 &&
      afterCancel.status === "cancelled" &&
      afterCancel.cancel_reason === "Q1 session cancel" &&
      afterCancel.operation_version === cancelVersion + 1,
    `HTTP ${cancelRes.status}; status=${afterCancel.status} v${afterCancel.operation_version}`,
  );
  check(
    "e",
    "session cancel writes a customer_session event",
    cancelEvents.length === 1 &&
      cancelEvents[0].actor_kind === "customer_session" &&
      cancelEvents[0].actor_id === sessionA.userId &&
      cancelEvents[0].next_status === "cancelled",
    JSON.stringify(
      cancelEvents.map((e) => `${e.actor_kind}/${e.previous_status}->${e.next_status}`),
    ),
  );
  const { data: released } = await admin
    .from("released_slots")
    .select("*")
    .eq("booking_id", bkCancel);
  check(
    "f",
    "session cancellation releases the slot (released_slots row, open)",
    (released ?? []).length === 1 && released[0].status === "open",
    `released rows=${(released ?? []).length} status=${released?.[0]?.status}`,
  );
  const cronSecret = env.fileEnv.NOTIFICATIONS_CRON_SECRET;
  if (cronSecret && (released ?? []).length === 1) {
    const sweep = await fetch(`${env.baseUrl}/api/public/cron/confirm-release`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cronSecret}` },
    });
    const { data: slotAfter } = await admin
      .from("released_slots")
      .select("*")
      .eq("booking_id", bkCancel)
      .single();
    const { data: waitAfter } = await admin
      .from("waitlist")
      .select("*")
      .eq("id", waitlistId)
      .single();
    check(
      "f",
      "the confirm-release sweep offers the session-released slot to the waitlist (same recovery path)",
      sweep.status === 200 &&
        slotAfter?.status === "offered" &&
        waitAfter?.status === "notified" &&
        Boolean(waitAfter?.offer_expires_at) &&
        Boolean(waitAfter?.notify_token) &&
        waitAfter?.offered_booking_id === bkCancel,
      `sweep HTTP ${sweep.status}; slot=${slotAfter?.status} waitlist=${waitAfter?.status}`,
    );
  } else {
    check(
      "f",
      "the confirm-release sweep offers the session-released slot to the waitlist (same recovery path)",
      false,
      cronSecret
        ? "no released slot to sweep"
        : "NOTIFICATIONS_CRON_SECRET unavailable to the harness",
    );
  }

  // ── (g) concurrency: stale version + a true race ─────────────────────
  const opId = crypto.randomUUID();
  const opRes = await rpc(env, sessionOwner.accessToken, "transition_booking_for_operator", {
    _booking_id: bkStale,
    _expected_version: 1,
    _next_status: "confirmed",
    _operation_id: opId,
  });
  check(
    "g",
    "operator transition lands first (control)",
    opRes.status === 200 && (await bookingRow(bkStale)).operation_version === 2,
    `HTTP ${opRes.status}; v${(await bookingRow(bkStale)).operation_version}`,
  );
  const staleRes = await rpc(env, sessionA.accessToken, "confirm_booking_for_session_customer", {
    _booking_id: bkStale,
    _expected_version: 1,
  });
  const staleRow = await bookingRow(bkStale);
  const staleEvents = await eventsOf(bkStale);
  check(
    "g",
    "stale session action (old version) is rejected PT409 and changes nothing",
    staleRes.errorCode === "PT409" &&
      staleRow.operation_version === 2 &&
      staleEvents.length === 1 &&
      staleEvents[0].actor_kind === "operator",
    `code=${staleRes.errorCode} msg=${staleRes.errorMessage}; v${staleRow.operation_version}; events=${staleEvents.length}`,
  );

  const raceOpId = crypto.randomUUID();
  const [raceCustomer, raceOperator] = await Promise.all([
    rpc(env, sessionA.accessToken, "confirm_booking_for_session_customer", {
      _booking_id: bkRace,
      _expected_version: 1,
    }),
    rpc(env, sessionOwner.accessToken, "transition_booking_for_operator", {
      _booking_id: bkRace,
      _expected_version: 1,
      _next_status: "confirmed",
      _operation_id: raceOpId,
    }),
  ]);
  const raceRow = await bookingRow(bkRace);
  const raceEvents = await eventsOf(bkRace);
  const successes = [raceCustomer, raceOperator].filter((r) => r.status === 200).length;
  const conflicts = [raceCustomer, raceOperator].filter((r) => r.errorCode === "PT409").length;
  check(
    "g",
    "concurrent operator + session confirms: exactly one lands, the loser gets PT409, version advances once, one event",
    successes === 1 &&
      conflicts === 1 &&
      raceRow.operation_version === 2 &&
      raceRow.status === "confirmed" &&
      raceEvents.length === 1,
    `customer HTTP ${raceCustomer.status}/${raceCustomer.errorCode}; operator HTTP ${raceOperator.status}/${raceOperator.errorCode}; v${raceRow.operation_version}; events=${raceEvents.length} (${raceEvents[0]?.actor_kind})`,
  );

  // ── (c) unlink + history privacy (disposable customer B) ─────────────
  const { error: clearErr } = await admin
    .from("bookings")
    .update({ customer_account_id: null })
    .eq("company_id", tenantA.id)
    .eq("customer_account_id", custB.accountId);
  const { error: delErr } = await admin
    .from("customer_accounts")
    .delete()
    .eq("id", custB.accountId)
    .eq("company_id", tenantA.id);
  // The two admin steps above replicate unbindCustomerAccount's
  // privileged effects exactly (clear links, delete account row); the
  // handler itself was qualified end-to-end in the muse-frontend
  // Slice C round. What is qualified HERE is the post-unlink
  // resolution + privacy contract at the data layer.
  check(
    "c",
    "unlink steps execute (links cleared, account row deleted)",
    !clearErr && !delErr,
    `clear=${clearErr?.message ?? "ok"} delete=${delErr?.message ?? "ok"}`,
  );
  const visibleBAfter = await sessionVisibleBookingIds(env, custB.session);
  const bkBRow = await bookingRow(bkB);
  check(
    "c",
    "after unlink, the account branch no longer resolves the booking (row retained, unlinked)",
    bkBRow.customer_account_id === null && bkBRow.status === "pending",
    `booking retained with account link = ${bkBRow.customer_account_id}`,
  );
  check(
    "c",
    "history reads never expose another customer's data (before or after unlink)",
    !visibleBAfter.has(bkConfirm) &&
      !visibleBAfter.has(bkReschedule) &&
      !visibleBAfter.has(bkCancel),
    "customer A's bookings absent from customer B's post-unlink read set",
  );
  check(
    "c",
    "after unlink, the customer's OWN unlinked booking no longer surfaces (account-only read, no email fallback)",
    !visibleBAfter.has(bkB),
    visibleBAfter.has(bkB)
      ? "own unlinked booking still resolves after unlink — email fallback has returned"
      : "account-only read resolves nothing after unlink (F-Q1-1 divergence closed)",
  );

  // ── Report ───────────────────────────────────────────────────────────
  const failed = checks.filter((c) => !c.ok);
  const outDir = path.join(REPO_ROOT, "tests", ".artifacts", "qa-q1", runId);
  fs.mkdirSync(outDir, { recursive: true });
  const result = {
    runId,
    identity: DISPOSABLE_IDENTITY_LABEL,
    migration:
      "20261203210000_customer_session_booking_actions.sql (in the disposable migration chain)",
    checks,
    totals: { passed: checks.length - failed.length, failed: failed.length },
    verdict: failed.length === 0 ? "PASS" : "FAIL",
  };
  fs.writeFileSync(path.join(outDir, "result.json"), JSON.stringify(result, null, 2), {
    mode: 0o600,
  });
  const md = [
    `# Phase Q1 customer account actions — run ${runId}`,
    "",
    `- Verdict: **${result.verdict}** (${result.totals.passed} passed, ${result.totals.failed} failed)`,
    `- Environment: ${DISPOSABLE_IDENTITY_LABEL}`,
    `- Backend under test: migration 20261203210000 session RPCs (disposable chain) + existing session read contracts`,
    "",
    "| Property | Check | Result | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.property} | ${c.name} | ${c.ok ? "PASS" : "FAIL"} | ${c.detail} |`),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(outDir, "report.md"), md, { mode: 0o600 });
  if (publish) {
    const dest = path.join(REPO_ROOT, "docs", "evidence", "qa-phase01", `q1-${runId}`);
    fs.mkdirSync(dest, { recursive: true });
    fs.writeFileSync(path.join(dest, "result.json"), JSON.stringify(result, null, 2));
    fs.writeFileSync(path.join(dest, "report.md"), md);
    console.log(`[q1] evidence published to docs/evidence/qa-phase01/q1-${runId}/`);
  }
  console.log(
    `[q1] run ${runId}: ${result.verdict} — ${result.totals.passed}/${checks.length} checks passed`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((err: Error) => {
  console.error("[q1] FAILED — see tests/.artifacts/qa-q1 for details");
  process.exit(1);
});

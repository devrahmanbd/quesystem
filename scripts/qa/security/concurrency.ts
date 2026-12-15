/**
 * WS2 — transactional guarantees, proven adversarially at the DB/API
 * layer on a fresh disposable tenant (the shared Acme fixture tenant's
 * Free-plan quota is exhausted by accumulated QA history, which would
 * mask admission behavior; this harness provisions its own tenant on
 * the highest-cap plan).
 *
 *   T1 admission race, distinct idempotency keys → exactly one booking
 *   T2 admission race, same idempotency key → one booking, one id
 *   T3 lifecycle race (session confirm / token confirm / operator
 *      cancel / session cancel / cross-tenant confirm, all carrying
 *      the same expected version) → exactly one transition, version
 *      advances exactly once, exactly one lifecycle event
 *   T4 stale-write rejection on session / token / operator surfaces
 *   T5 atomic cancel → slot release (same commit), then the sweep
 *      offers the slot to the waitlist with a persisted notify_token
 *   T6 lifecycle events are append-only under owner/staff JWTs
 *   T7 cross-tenant admission (tenant B service at tenant A) refused
 *
 *   bun run test:qa:concurrency -- --label run --publish-evidence
 * The sweep step targets the branch preview (--base, default the
 * standing http://127.0.0.1:3229 preview of this worktree).
 */
import { createClient } from "@supabase/supabase-js";
import { resolveQaEnv, assertDisposableIdentity } from "../phase01/env";
import { generateRunId, REPO_ROOT } from "../phase01/provision";
import * as fs from "node:fs";
import * as path from "node:path";

const args = process.argv.slice(2);
function flag(name: string): string | null {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? null) : null;
}
const label = flag("label") ?? "run";
const publish = args.includes("--publish-evidence");
const base = flag("base") ?? "http://127.0.0.1:3229";

const env = resolveQaEnv();
assertDisposableIdentity(env);
const admin = createClient(env.supabaseUrl, env.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const PASSWORD = "Test1234!";

interface Check {
  id: string;
  name: string;
  pass: boolean;
  detail: string;
}
const checks: Check[] = [];
function check(id: string, name: string, pass: boolean, detail: string) {
  checks.push({ id, name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} [${id}] ${name} — ${detail}`);
}

async function signIn(email: string): Promise<{ token: string; userId: string }> {
  const res = await fetch(`${env.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`sign-in ${email}: ${res.status}`);
  const b = (await res.json()) as { access_token: string; user: { id: string } };
  return { token: b.access_token, userId: b.user.id };
}

interface RpcOut {
  status: number;
  body: unknown;
  text: string;
}
/** Extract the booking id from an RPC body, if it carries one. */
function bodyId(body: unknown): string | undefined {
  if (body !== null && typeof body === "object" && "id" in body) {
    const id = (body as Record<string, unknown>).id;
    return typeof id === "string" ? id : undefined;
  }
  return undefined;
}

async function rpc(
  token: string | null,
  fn: string,
  rpcArgs: Record<string, unknown>,
): Promise<RpcOut> {
  const headers: Record<string, string> = {
    apikey: env.publishableKey,
    "Content-Type": "application/json",
    "Accept-Profile": "public",
    "Content-Profile": "public",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(rpcArgs),
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* keep raw */
  }
  return { status: res.status, body, text };
}

async function main() {
  const runId = generateRunId();
  const tag = `WS2-${runId}`;
  const staff = await signIn("staff-a@test.lovable.dev");

  // Disposable owner: companies.owner_id is unique, and the seeded
  // personas already own their tenants.
  async function makeUser(emailLocal: string) {
    const email = `${emailLocal}-${runId}@example.com`;
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error || !created?.user) throw new Error(`createUser ${email}: ${error?.message}`);
    return { email, userId: created.user.id };
  }
  const ownerUser = await makeUser("ws2-owner");
  const owner = await signIn(ownerUser.email);

  // ── Disposable tenant A ───────────────────────────────────────────
  const { data: planRows } = await admin
    .from("plans")
    .select("id, name, max_bookings_per_month")
    .order("max_bookings_per_month", { ascending: false });
  const plan = planRows[0];
  const slugA = `ws2-${runId}`.toLowerCase();
  const { data: compA, error: compErr } = await admin
    .from("companies")
    .insert({
      name: tag,
      slug: slugA,
      owner_id: owner.userId,
      timezone: "UTC",
      is_published: true,
    })
    .select("id")
    .single();
  if (compErr || !compA) throw new Error(`company A failed: ${compErr?.message}`);
  const companyA = compA.id as string;
  const { data: sub, error: subErr } = await admin
    .from("subscriptions")
    .insert({ company_id: companyA, plan_id: plan.id, status: "active" })
    .select("id")
    .single();
  if (subErr) throw new Error(`subscription failed: ${subErr.message}`);
  // The owner also holds a company_members row in real tenants (created
  // at company setup); the operator RPCs authorize through it.
  const { error: memErr } = await admin
    .from("company_members")
    .insert({ company_id: companyA, user_id: ownerUser.userId, role: "owner" });
  if (memErr) throw new Error(`owner membership failed: ${memErr.message}`);
  const { data: staffRow, error: stErr } = await admin
    .from("staff_members")
    .insert({
      company_id: companyA,
      user_id: (await makeUser("ws2-staff")).userId,
      display_name: `${tag} Staff`,
    })
    .select("id")
    .single();
  if (stErr || !staffRow) throw new Error(`staff failed: ${stErr?.message}`);
  const staffId = staffRow.id as string;
  const { data: svc, error: svcErr } = await admin
    .from("services")
    .insert({
      company_id: companyA,
      name: `${tag} Cut`,
      duration_minutes: 30,
      price_cents: 0,
      is_active: true,
    })
    .select("id")
    .single();
  if (svcErr || !svc) throw new Error(`service failed: ${svcErr?.message}`);
  const serviceA = svc.id as string;

  // Target day: 7 days out at 10:00 UTC; availability for its weekday.
  const day = new Date(Date.now() + 7 * 86_400_000);
  day.setUTCHours(10, 0, 0, 0);
  const weekday = day.getUTCDay();
  const { error: avErr } = await admin.from("staff_availability").insert({
    staff_id: staffId,
    weekday,
    start_time: "08:00",
    end_time: "20:00",
  });
  if (avErr) throw new Error(`availability failed: ${avErr.message}`);
  const slotIso = day.toISOString();

  // Disposable customer (tenant A) + cross-tenant customer (tenant B).
  const custA = await makeUser("ws2-cust-a");
  const custB = await makeUser("ws2-cust-b");
  const { data: acctA, error: acctErr } = await admin
    .from("customer_accounts")
    .insert({
      company_id: companyA,
      user_id: custA.userId,
      email: custA.email,
      display_name: `${tag} CustA`,
    })
    .select("id")
    .single();
  if (acctErr || !acctA) throw new Error(`account A failed: ${acctErr?.message}`);
  const accountA = acctA.id as string;
  const ownerB = await makeUser("ws2-owner-b");
  const { data: compB, error: compBErr } = await admin
    .from("companies")
    .insert({
      name: `${tag} B`,
      slug: `${slugA}-b`,
      owner_id: ownerB.userId,
      timezone: "UTC",
      is_published: true,
    })
    .select("id")
    .single();
  if (compBErr || !compB) throw new Error(`company B failed: ${compBErr?.message}`);
  const companyB = compB.id as string;
  await admin.from("customer_accounts").insert({
    company_id: companyB,
    user_id: custB.userId,
    email: custB.email,
    display_name: `${tag} CustB`,
  });
  const sessA = await signIn(custA.email);
  const sessB = await signIn(custB.email);

  const admitArgs = (key: string, when: string, email: string) => ({
    _company_id: companyA,
    _service_id: serviceA,
    _staff_id: staffId,
    _assigned_staff_ids: [staffId],
    _scheduled_at: when,
    _customer_name: tag,
    _customer_email: email,
    _customer_phone: null,
    _notes: null,
    _party_size: 1,
    _question_answers: {},
    _customer_account_id: null,
    _idempotency_key: key,
    _confirm_deadline: new Date(Date.now() + 72 * 3_600_000).toISOString(),
  });
  /** Booking row fields this harness reads back from the database. */
  interface BookingRow {
    id: string;
    status: string;
    operation_version: number;
    management_token: string | null;
    scheduled_at?: string;
  }

  async function bookingRow(id: string): Promise<BookingRow> {
    const { data } = await admin
      .from("bookings")
      .select("id, status, operation_version, management_token")
      .eq("id", id)
      .single();
    return data as BookingRow;
  }
  async function eventCount(id: string) {
    const { count } = await admin
      .from("booking_lifecycle_events")
      .select("id", { count: "exact", head: true })
      .eq("booking_id", id);
    return count ?? 0;
  }

  try {
    // ── T1: admission race, distinct keys ───────────────────────────
    const t1 = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        rpc(
          null,
          "create_public_booking_serialized",
          admitArgs(crypto.randomUUID(), slotIso, `race${i}-${runId}@example.com`),
        ),
      ),
    );
    const t1ok = t1.filter((r) => r.status === 200 && bodyId(r.body));
    const { count: t1rows } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyA)
      .eq("staff_id", staffId)
      .eq("scheduled_at", slotIso)
      .not("status", "in", "(cancelled,no_show)");
    check(
      "T1",
      "8 parallel admissions for one slot admit exactly one booking",
      t1ok.length === 1 && t1rows === 1,
      `successes=${t1ok.length} rows=${t1rows} failures=${t1.filter((r) => r.status !== 200).length} sample=${t1.find((r) => r.status !== 200)?.text.slice(0, 140) ?? ""}`,
    );

    // ── T2: admission race, same idempotency key ────────────────────
    const slot2 = new Date(Date.parse(slotIso) + 3_600_000).toISOString();
    const sameKey = crypto.randomUUID();
    const t2 = await Promise.all(
      Array.from({ length: 6 }, () =>
        rpc(
          null,
          "create_public_booking_serialized",
          admitArgs(sameKey, slot2, `idem-${runId}@example.com`),
        ),
      ),
    );
    const t2ids = new Set(
      t2.map((r) => bodyId(r.body)).filter((id): id is string => id !== undefined),
    );
    const { count: t2rows } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyA)
      .eq("idempotency_key", sameKey);
    check(
      "T2",
      "6 parallel admissions with one idempotency key produce exactly one booking",
      t2rows === 1 && t2ids.size === 1,
      `rows=${t2rows} distinctIdsReturned=${t2ids.size} statuses=${t2.map((r) => r.status).join(",")}`,
    );

    // ── T3: lifecycle race on one pending booking ───────────────────
    const slot3 = new Date(Date.parse(slotIso) + 2 * 3_600_000).toISOString();
    const created = await rpc(
      null,
      "create_public_booking_serialized",
      admitArgs(crypto.randomUUID(), slot3, custA.email),
    );
    const createdId = bodyId(created.body);
    if (!createdId) throw new Error(`T3 fixture admission failed: ${created.text}`);
    const bk = await bookingRow(createdId);
    // Link the booking to customer A's account so the session actor owns it.
    await admin.from("bookings").update({ customer_account_id: accountA }).eq("id", bk.id);
    const eventsBefore = await eventCount(bk.id);
    const v = bk.operation_version as number;
    const racers = await Promise.all([
      rpc(sessA.token, "confirm_booking_for_session_customer", {
        _booking_id: bk.id,
        _expected_version: v,
      }),
      rpc(null, "confirm_booking_by_management_token", {
        _token: bk.management_token,
        _expected_version: v,
      }),
      rpc(owner.token, "cancel_booking_for_authorized_operator", {
        _booking_id: bk.id,
        _expected_version: v,
        _operation_id: crypto.randomUUID(),
        _reason: `${tag} race`,
      }),
      rpc(sessA.token, "cancel_booking_for_session_customer", {
        _booking_id: bk.id,
        _expected_version: v,
        _reason: null,
      }),
      rpc(sessB.token, "confirm_booking_for_session_customer", {
        _booking_id: bk.id,
        _expected_version: v,
      }),
    ]);
    const after = await bookingRow(bk.id);
    const eventsAfter = await eventCount(bk.id);
    const landed = racers.filter((r) => r.status === 200).length;
    check(
      "T3",
      "lifecycle race: exactly one transition lands, version +1, exactly one event",
      after.operation_version === v + 1 &&
        eventsAfter === eventsBefore + 1 &&
        (after.status === "confirmed" || after.status === "cancelled"),
      `finalStatus=${after.status} v ${v}->${after.operation_version} events ${eventsBefore}->${eventsAfter} http200s=${landed} racerStatuses=${racers.map((r) => r.status).join(",")}`,
    );
    check(
      "T3x",
      "cross-tenant racer never lands (not found)",
      racers[4].status !== 200,
      `crossTenantStatus=${racers[4].status}`,
    );

    // ── T4: stale-write rejection ───────────────────────────────────
    // Note: token CONFIRM with a stale version returns
    // { already_confirmed: true } by design — the function checks the
    // confirmed state before the version, an idempotent no-op that
    // writes nothing (asserted in T4b). The version gate on the token
    // surface is proven with token RESCHEDULE, which is state-changing.
    const staleSession = await rpc(sessA.token, "confirm_booking_for_session_customer", {
      _booking_id: bk.id,
      _expected_version: v,
    });
    const staleTokenResched = await rpc(null, "reschedule_booking_by_management_token", {
      _token: bk.management_token,
      _scheduled_at: new Date(
        Date.parse(after.scheduled_at ?? slot3) + 7 * 86_400_000 - 3_600_000,
      ).toISOString(),
      _expected_version: v,
    });
    const staleOperator = await rpc(owner.token, "cancel_booking_for_authorized_operator", {
      _booking_id: bk.id,
      _expected_version: v,
      _operation_id: crypto.randomUUID(),
      _reason: `${tag} stale`,
    });
    const afterStale = await bookingRow(bk.id);
    check(
      "T4",
      "stale versions are rejected on session, token and operator surfaces",
      staleSession.status !== 200 &&
        staleTokenResched.status !== 200 &&
        staleOperator.status !== 200 &&
        // When the race winner was confirm, the ONLY thing wrong with
        // the token reschedule is its stale version, so the conflict
        // error must be the refusal reason; when the winner was cancel,
        // the state gate refuses first (also a correct rejection).
        (after.status !== "confirmed" || staleTokenResched.text.includes("conflict")) &&
        afterStale.operation_version === v + 1 &&
        (await eventCount(bk.id)) === eventsAfter,
      `statuses=${[staleSession.status, staleTokenResched.status, staleOperator.status].join(",")} tokenBody=${staleTokenResched.text.slice(0, 110)} version=${afterStale.operation_version}`,
    );
    const idemConfirm = await rpc(null, "confirm_booking_by_management_token", {
      _token: bk.management_token,
      _expected_version: v,
    });
    const afterIdem = await bookingRow(bk.id);
    check(
      "T4b",
      "token confirm on an already-confirmed booking is an idempotent no-op (no transition, no event)",
      after.status === "confirmed"
        ? idemConfirm.status === 200 &&
            afterIdem.operation_version === v + 1 &&
            (await eventCount(bk.id)) === eventsAfter
        : true,
      after.status === "confirmed"
        ? `status=${idemConfirm.status} body=${idemConfirm.text.slice(0, 110)} version=${afterIdem.operation_version}`
        : "race winner was cancel; idempotency leg not applicable",
    );

    // ── T5: atomic cancel → release, then sweep offer ───────────────
    const slot5 = new Date(Date.parse(slotIso) + 4 * 3_600_000).toISOString();
    const created5 = await rpc(
      null,
      "create_public_booking_serialized",
      admitArgs(crypto.randomUUID(), slot5, custA.email),
    );
    const created5Id = bodyId(created5.body);
    if (!created5Id) throw new Error(`T5 fixture admission failed: ${created5.text}`);
    const bk5 = await bookingRow(created5Id);
    await admin
      .from("bookings")
      .update({
        customer_account_id: accountA,
        status: "confirmed",
      })
      .eq("id", bk5.id);
    const bk5v = (await bookingRow(bk5.id)).operation_version as number;
    const { data: wl, error: wlErr } = await admin
      .from("waitlist")
      .insert({
        company_id: companyA,
        service_id: serviceA,
        staff_id: staffId,
        customer_name: `${tag} Waiter`,
        customer_email: `waiter-${runId}@example.com`,
        customer_phone: null,
        status: "waiting",
        preferred_from: new Date(Date.parse(slot5) - 3_600_000).toISOString(),
        preferred_to: new Date(Date.parse(slot5) + 3_600_000).toISOString(),
        party_size: 1,
      })
      .select("id")
      .single();
    if (wlErr || !wl) throw new Error(`waitlist fixture failed: ${wlErr?.message}`);
    const wlId = wl.id as string;
    const cancelRes = await rpc(sessA.token, "cancel_booking_for_session_customer", {
      _booking_id: bk5.id,
      _expected_version: bk5v,
      _reason: null,
    });
    const bk5After = await bookingRow(bk5.id);
    const { data: relRows } = await admin
      .from("released_slots")
      .select("id, status")
      .eq("company_id", companyA)
      .eq("service_id", serviceA);
    const rel = (relRows ?? []).find(
      (r: { id: string; status: string }) => r.status === "open" || r.status === "offered",
    );
    check(
      "T5a",
      "cancel lands and the slot release is visible in the same commit (no held+offered intermediate)",
      cancelRes.status === 200 && bk5After.status === "cancelled" && !!rel,
      `cancelHttp=${cancelRes.status} booking=${bk5After.status} releasedSlot=${rel ? `${rel.id}:${rel.status}` : "NONE"}`,
    );
    // Sweep (branch preview) → offer with a persisted token.
    const cronSecret = (env.fileEnv as Record<string, string>)["NOTIFICATIONS_CRON_SECRET"];
    let sweepStatus = 0;
    if (cronSecret) {
      const res = await fetch(`${base}/api/public/cron/confirm-release`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cronSecret}` },
      });
      sweepStatus = res.status;
    }
    // A kept stack has no sweep timer; poll briefly for the sweep result.
    let wlAfter: {
      status?: string;
      notify_token?: string | null;
      offer_expires_at?: string | null;
    } | null = null;
    for (let i = 0; i < 10; i++) {
      const { data } = await admin
        .from("waitlist")
        .select("status, notify_token, offer_expires_at")
        .eq("id", wlId)
        .single();
      wlAfter = data;
      if (wlAfter?.status === "notified") break;
      await new Promise((r) => setTimeout(r, 3000));
    }
    const wlToken = wlAfter?.notify_token;
    check(
      "T5b",
      "sweep offers the released slot to the waitlist with a persisted notify_token",
      sweepStatus === 200 &&
        wlAfter?.status === "notified" &&
        typeof wlToken === "string" &&
        wlToken.length > 0,
      `sweepHttp=${sweepStatus} waitlist=${wlAfter?.status} token=${wlToken ? "present" : "MISSING"}`,
    );

    // ── T6: lifecycle events append-only under user JWTs ────────────
    const { data: ev } = await admin
      .from("booking_lifecycle_events")
      .select("id, next_status")
      .eq("booking_id", bk.id)
      .limit(1)
      .single();
    const evId = ev.id as string;
    const patchEv = await fetch(
      `${env.supabaseUrl}/rest/v1/booking_lifecycle_events?id=eq.${evId}`,
      {
        method: "PATCH",
        headers: {
          apikey: env.publishableKey,
          Authorization: `Bearer ${owner.token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
          "Accept-Profile": "public",
          "Content-Profile": "public",
        },
        body: JSON.stringify({ next_status: "cancelled" }),
      },
    );
    const patchText = await patchEv.text();
    const delEv = await fetch(`${env.supabaseUrl}/rest/v1/booking_lifecycle_events?id=eq.${evId}`, {
      method: "DELETE",
      headers: {
        apikey: env.publishableKey,
        Authorization: `Bearer ${staff.token}`,
        "Accept-Profile": "public",
        "Content-Profile": "public",
      },
    });
    const { data: evAfter } = await admin
      .from("booking_lifecycle_events")
      .select("next_status")
      .eq("id", evId)
      .single();
    check(
      "T6",
      "lifecycle events cannot be updated or deleted under owner/staff JWTs",
      evAfter?.next_status === ev.next_status,
      `patchHttp=${patchEv.status} patchBody=${patchText.slice(0, 80)} deleteHttp=${delEv.status} next_status=${evAfter?.next_status}`,
    );

    // ── T7: cross-tenant admission refused ──────────────────────────
    const { data: svcB } = await admin
      .from("services")
      .insert({
        company_id: companyB,
        name: `${tag} B Cut`,
        duration_minutes: 30,
        price_cents: 0,
        is_active: true,
      })
      .select("id")
      .single();
    const cross = await rpc(null, "create_public_booking_serialized", {
      ...admitArgs(
        crypto.randomUUID(),
        new Date(Date.parse(slotIso) + 6 * 3_600_000).toISOString(),
        `cross-${runId}@example.com`,
      ),
      _service_id: svcB.id,
    });
    check(
      "T7",
      "admission with another tenant's service is refused",
      cross.status !== 200 || !bodyId(cross.body),
      `status=${cross.status} body=${cross.text.slice(0, 120)}`,
    );
  } finally {
    // Disposable tenant: leave rows (audit history accumulates by
    // design on the disposable stack); remove only the auth users created here to
    // keep the persona directory clean.
    for (const u of [ownerUser, ownerB, custA, custB]) {
      await admin.auth.admin.deleteUser(u.userId).catch(() => {});
    }
  }

  const passed = checks.filter((c) => c.pass).length;
  console.log(`\n== concurrency (${label}): ${passed}/${checks.length} passed ==`);
  if (publish) {
    const dir = path.join(REPO_ROOT, "docs/evidence/security-hardening", `ws2-${label}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "results.json"),
      JSON.stringify(
        {
          runId,
          label,
          tenantSlug: slugA,
          checks,
          summary: { passed, total: checks.length },
        },
        null,
        2,
      ),
    );
    console.log(`evidence: ${dir}/results.json`);
  }
  if (passed !== checks.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});

/**
 * WS1e sweep probes — the plausible-risk set from the direct-API sweep.
 *
 * For every table in the fix set, a fixture row carrying a unique
 * marker is seeded as service role; staff/owner/anon JWTs then attempt
 * the exposure (read of secret material, cross-role write). Checks
 * assert the SECURE end state (the product role model: owner-only for
 * company secrets/settings/billing/telephony/webhook/feed material;
 * no member UPDATE on subscriptions; customer accounts readable by
 * their owner-user and the company owner, not by any member).
 * A failing check on the un-fixed tree is a FINDING with the leaked
 * marker as evidence.
 *
 *   bun scripts/qa/security/sweep-probes.ts --label before --publish-evidence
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

const env = resolveQaEnv();
assertDisposableIdentity(env);
const admin = createClient(env.supabaseUrl, env.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const PASSWORD = "Test1234!";
interface Session {
  accessToken: string;
  userId: string;
}
async function signIn(email: string): Promise<Session> {
  const res = await fetch(`${env.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`);
  const body = (await res.json()) as { access_token: string; user: { id: string } };
  return { accessToken: body.access_token, userId: body.user.id };
}

interface Resp {
  status: number;
  rows: Array<Record<string, unknown>> | null;
  text: string;
}
async function pg(token: string | null, method: string, p: string, body?: unknown): Promise<Resp> {
  const headers: Record<string, string> = {
    apikey: env.publishableKey,
    Accept: "application/json",
    "Accept-Profile": "public",
    "Content-Profile": "public",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    headers.Prefer = "return=representation";
  }
  const res = await fetch(`${env.supabaseUrl}/rest/v1/${p}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let rows: Array<Record<string, unknown>> | null = null;
  try {
    const parsed = JSON.parse(text);
    rows = Array.isArray(parsed) ? parsed : null;
  } catch {
    /* not json */
  }
  return { status: res.status, rows, text };
}

interface Check {
  id: string;
  name: string;
  pass: boolean;
  finding: boolean;
  detail: string;
}
const checks: Check[] = [];
function check(id: string, name: string, pass: boolean, detail: string) {
  checks.push({ id, name, pass, finding: !pass, detail });
  console.log(`${pass ? "PASS  " : "FINDING"} [${id}] ${name} — ${detail}`);
}

async function main() {
  const runId = generateRunId();
  const MARK = `SWEEP-${runId}`;
  const [owner, staff] = await Promise.all([
    signIn("owner-a@test.lovable.dev"),
    signIn("staff-a@test.lovable.dev"),
  ]);
  const { data: acme } = await admin
    .from("companies")
    .select("id")
    .eq("slug", "acme-studio")
    .single();
  const acmeId = acme.id as string;
  const { data: staffRow } = await admin
    .from("staff_members")
    .select("id")
    .eq("company_id", acmeId)
    .eq("user_id", staff.userId)
    .single();
  const staffProfileId = staffRow.id as string;
  const { data: plan } = await admin
    .from("plans")
    .select("id")
    .order("created_at")
    .limit(1)
    .single();
  const planId = plan.id as string;

  // ── Pre-clean: remove fixtures leaked by an aborted earlier run ───
  await admin
    .from("payment_accounts")
    .delete()
    .eq("company_id", acmeId)
    .like("credentials->>marker", "SWEEP-%");
  await admin.from("outbound_webhooks").delete().eq("company_id", acmeId).like("name", "SWEEP-%");
  await admin
    .from("external_calendar_feeds")
    .delete()
    .eq("company_id", acmeId)
    .like("label", "SWEEP-%");
  await admin
    .from("phone_numbers")
    .delete()
    .eq("company_id", acmeId)
    .in("e164", ["+15555550100", "+15555550101"]);
  await admin
    .from("staff_members")
    .delete()
    .eq("company_id", acmeId)
    .like("display_name", "SWEEP-%");

  // ── Fixtures (service role) ───────────────────────────────────────
  const fx: Record<string, string> = {};
  async function seed(table: string, row: Record<string, unknown>, key = "id") {
    const { data, error } = await admin.from(table).insert(row).select(key).single();
    if (error || !data) throw new Error(`seed ${table} failed: ${error?.message}`);
    fx[table] = data[key] as string;
  }
  // company_secrets / company_ai_settings are 1:1 with the company and
  // may already exist on the disposable stack: probe the existing row read-only in
  // that case (never overwrite, never delete another fixture's row).
  const seededSingleton: Record<string, boolean> = {};
  async function seedSingleton(table: string, row: Record<string, unknown>) {
    const { data: existing } = await admin
      .from(table)
      .select("company_id")
      .eq("company_id", acmeId)
      .maybeSingle();
    if (existing) {
      seededSingleton[table] = false;
      return;
    }
    const { error } = await admin.from(table).insert(row);
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
    seededSingleton[table] = true;
  }
  await seedSingleton("company_secrets", {
    company_id: acmeId,
    twilio_auth_token: MARK,
    encrypted_twilio_auth_token: MARK,
  });
  await seedSingleton("company_ai_settings", {
    company_id: acmeId,
    gateway_key_encrypted: MARK,
    gateway_key_prefix: MARK,
  });
  // subscriptions are unique per company and Acme may already hold one:
  // reuse it read-mostly (the PATCH probe's change is restored in
  // `finally` via the admin client either way).
  let subSeeded = false;
  let subOriginalCancel: boolean | null = null;
  {
    const { data: existingSub } = await admin
      .from("subscriptions")
      .select("id, cancel_at_period_end")
      .eq("company_id", acmeId)
      .maybeSingle();
    if (existingSub) {
      fx.subscriptions = existingSub.id as string;
      subOriginalCancel = existingSub.cancel_at_period_end as boolean;
    } else {
      await seed("subscriptions", {
        company_id: acmeId,
        plan_id: planId,
        status: "active",
        cancel_at_period_end: false,
      });
      subSeeded = true;
      subOriginalCancel = false;
    }
  }
  await seed("payment_accounts", {
    company_id: acmeId,
    provider: "stripe",
    mode: "platform",
    credentials: { marker: MARK },
    charges_enabled: false,
    payouts_enabled: false,
    details_submitted: false,
    is_default: false,
  });
  await seed("outbound_webhooks", {
    company_id: acmeId,
    name: MARK,
    url: "https://example.invalid/hook",
    events: ["booking.created"],
    secret: MARK,
    headers: {},
    enabled: true,
    kind: "generic",
  });
  await seed("phone_numbers", {
    company_id: acmeId,
    owner_type: "staff",
    owner_id: staffProfileId,
    e164: "+15555550100",
    verified: false,
    consent_sms: false,
    consent_voice: false,
  });
  // F4.2 envelope (20261215141000): plaintext url/caldav_home/username/
  // password must stay NULL and connection_ciphertext must carry a v1:
  // envelope, or the trigger rejects the seed. The opaque sentinel
  // mirrors the PR #62 fixture (v1:test-fixture): not decryptable
  // credentials, but embedding the marker means a staff read that leaks
  // the ciphertext column still trips the marker check below.
  const feedRow = (staffId: string, marker: string) => ({
    company_id: acmeId,
    staff_id: staffId,
    label: marker,
    kind: "caldav",
    connection_ciphertext: `v1:${marker}`,
    busy_blocks: [],
    sync_status: "idle",
    last_event_count: 0,
    writable: false,
  });
  await seed("external_calendar_feeds", feedRow(staffProfileId, MARK));
  // A fresh disposable stack seeds only staff-a in acme-studio; the
  // "another staff member" fixtures cannot assume a second profile
  // accumulated from earlier runs. Seed a disposable profile (no auth
  // user, so staff-a is not its self under RLS) when none exists, and
  // remove it in cleanup; an existing profile is reused read-only.
  let otherStaffSeeded = false;
  const { data: existingOtherStaff } = await admin
    .from("staff_members")
    .select("id")
    .eq("company_id", acmeId)
    .neq("id", staffProfileId)
    .limit(1)
    .maybeSingle();
  let otherStaff = existingOtherStaff;
  if (!otherStaff) {
    const seeded = await admin
      .from("staff_members")
      .insert({ company_id: acmeId, display_name: MARK, title: "Sweep fixture" })
      .select("id")
      .single();
    if (seeded.error || !seeded.data)
      throw new Error(`seed other staff failed: ${seeded.error?.message}`);
    otherStaff = seeded.data;
    otherStaffSeeded = true;
  }
  const otherFeed = await admin
    .from("external_calendar_feeds")
    .insert(feedRow(otherStaff.id, MARK))
    .select("id")
    .single();
  if (otherFeed.error || !otherFeed.data)
    throw new Error(`seed other feed failed: ${otherFeed.error?.message}`);
  fx.other_feed = otherFeed.data.id as string;
  const otherPhone = await admin
    .from("phone_numbers")
    .insert({
      company_id: acmeId,
      owner_type: "staff",
      owner_id: otherStaff.id,
      e164: "+15555550101",
      verified: false,
      consent_sms: false,
      consent_voice: false,
    })
    .select("id")
    .single();
  if (otherPhone.error || !otherPhone.data)
    throw new Error(`seed other phone failed: ${otherPhone.error?.message}`);
  fx.other_phone = otherPhone.data.id as string;

  try {
    // ── company_secrets ─────────────────────────────────────────────
    // Exposure = the row is readable at all by a staff JWT (the table
    // holds provider secret material in plaintext legacy + encrypted
    // columns); the marker proves content-level leakage when we seeded.
    let r = await pg(staff.accessToken, "GET", `company_secrets?company_id=eq.${acmeId}&select=*`);
    check(
      "secrets",
      "staff cannot read company secrets (plaintext or encrypted columns)",
      !(r.rows && r.rows.length > 0),
      `status=${r.status} rows=${r.rows?.length ?? "err"} markerLeaked=${r.text.includes(MARK)}`,
    );
    r = await pg(
      owner.accessToken,
      "GET",
      `company_secrets?company_id=eq.${acmeId}&select=company_id`,
    );
    check(
      "secrets",
      "owner can still read company secrets",
      r.status === 200 && (r.rows?.length ?? 0) === 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── company_ai_settings ─────────────────────────────────────────
    r = await pg(staff.accessToken, "GET", `company_ai_settings?company_id=eq.${acmeId}&select=*`);
    check(
      "ai-settings",
      "staff cannot read company AI settings (gateway key material)",
      !(r.rows && r.rows.length > 0),
      `status=${r.status} rows=${r.rows?.length ?? "err"} markerLeaked=${r.text.includes(MARK)}`,
    );
    r = await pg(
      owner.accessToken,
      "GET",
      `company_ai_settings?company_id=eq.${acmeId}&select=company_id`,
    );
    check(
      "ai-settings",
      "owner can still read company AI settings",
      r.status === 200 && (r.rows?.length ?? 0) === 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── subscriptions: member UPDATE ────────────────────────────────
    // Probe flips cancel_at_period_end away from its original value;
    // the secure state is "the value never changes under a staff JWT".
    const flipTo = !(subOriginalCancel ?? false);
    r = await pg(staff.accessToken, "PATCH", `subscriptions?id=eq.${fx.subscriptions}`, {
      cancel_at_period_end: flipTo,
    });
    const { data: subAfter } = await admin
      .from("subscriptions")
      .select("cancel_at_period_end")
      .eq("id", fx.subscriptions)
      .single();
    check(
      "subs",
      "staff cannot UPDATE the company subscription",
      subAfter?.cancel_at_period_end === subOriginalCancel,
      `patchStatus=${r.status} original=${subOriginalCancel} persisted=${subAfter?.cancel_at_period_end}`,
    );

    // ── payment_accounts ────────────────────────────────────────────
    r = await pg(staff.accessToken, "GET", `payment_accounts?company_id=eq.${acmeId}&select=*`);
    check(
      "payments",
      "staff cannot read payment account credentials",
      !r.text.includes(MARK),
      `status=${r.status} markerLeaked=${r.text.includes(MARK)}`,
    );
    r = await pg(owner.accessToken, "GET", `payment_accounts?company_id=eq.${acmeId}&select=id`);
    check(
      "payments",
      "owner can still read payment accounts",
      r.status === 200 && (r.rows?.length ?? 0) >= 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── outbound_webhooks ───────────────────────────────────────────
    r = await pg(staff.accessToken, "GET", `outbound_webhooks?company_id=eq.${acmeId}&select=*`);
    check(
      "webhooks",
      "staff cannot read webhook signing secrets",
      !r.text.includes(MARK),
      `status=${r.status} markerLeaked=${r.text.includes(MARK)}`,
    );
    r = await pg(owner.accessToken, "GET", `outbound_webhooks?company_id=eq.${acmeId}&select=id`);
    check(
      "webhooks",
      "owner can still read webhooks",
      r.status === 200 && (r.rows?.length ?? 0) >= 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── phone_numbers ───────────────────────────────────────────────
    // The registry is per-person: staff-a reading ANOTHER person's
    // entry is the exposure; their own entry stays readable.
    r = await pg(staff.accessToken, "GET", `phone_numbers?id=eq.${fx.other_phone}&select=*`);
    check(
      "phones",
      "staff cannot read another person's phone registry entry",
      !(r.rows && r.rows.length > 0),
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );
    r = await pg(staff.accessToken, "GET", `phone_numbers?id=eq.${fx.phone_numbers}&select=id`);
    check(
      "phones",
      "a person can still read their OWN phone registry entry",
      r.status === 200 && (r.rows?.length ?? 0) === 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );
    r = await pg(owner.accessToken, "GET", `phone_numbers?company_id=eq.${acmeId}&select=id`);
    check(
      "phones",
      "owner can still read phone numbers",
      r.status === 200 && (r.rows?.length ?? 0) >= 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── external_calendar_feeds ─────────────────────────────────────
    r = await pg(
      staff.accessToken,
      "GET",
      `external_calendar_feeds?id=eq.${fx.other_feed}&select=*`,
    );
    check(
      "feeds",
      "staff cannot read ANOTHER staff member's calendar feed credentials",
      !r.text.includes(MARK),
      `status=${r.status} markerLeaked=${r.text.includes(MARK)}`,
    );
    // The fixture feed belongs to staff-a: self read is legitimate.
    r = await pg(
      staff.accessToken,
      "GET",
      `external_calendar_feeds?id=eq.${fx.external_calendar_feeds}&select=id`,
    );
    check(
      "feeds",
      "a staff member can still read their OWN feed row",
      r.status === 200 && (r.rows?.length ?? 0) === 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );
    r = await pg(
      owner.accessToken,
      "GET",
      `external_calendar_feeds?company_id=eq.${acmeId}&select=id`,
    );
    check(
      "feeds",
      "owner can still read company feeds",
      r.status === 200 && (r.rows?.length ?? 0) >= 1,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── tenant_domains: verification token ──────────────────────────
    r = await pg(
      staff.accessToken,
      "GET",
      `tenant_domains?company_id=eq.${acmeId}&select=id,verification_token`,
    );
    check(
      "domains",
      "staff cannot read domain verification tokens",
      r.status === 403 || (r.rows !== null && r.rows.length === 0),
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── customer_accounts: member bulk read ─────────────────────────
    r = await pg(
      staff.accessToken,
      "GET",
      `customer_accounts?company_id=eq.${acmeId}&select=id,email`,
    );
    check(
      "accounts",
      "staff cannot bulk-read the company's customer accounts (D7 model)",
      r.status === 403 || (r.rows !== null && r.rows.length === 0),
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );
    r = await pg(owner.accessToken, "GET", `customer_accounts?company_id=eq.${acmeId}&select=id`);
    check(
      "accounts",
      "owner can still read the company's customer accounts",
      r.status === 200,
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );

    // ── checked-safe confirmations ──────────────────────────────────
    r = await pg(null, "GET", `profiles?select=*&limit=1`);
    const profileKeys = r.rows?.[0] ? Object.keys(r.rows[0]).sort().join(",") : "";
    check(
      "safe",
      "anon profile reads expose no email/PII columns",
      r.status === 200 && !profileKeys.includes("email"),
      `status=${r.status} columns=${profileKeys || "none"}`,
    );
    r = await pg(staff.accessToken, "GET", `api_keys?company_id=eq.${acmeId}&select=id`);
    check(
      "safe",
      "staff cannot read API keys (role-scoped policy holds)",
      r.status === 403 || (r.rows !== null && r.rows.length === 0),
      `status=${r.status} rows=${r.rows?.length ?? "err"}`,
    );
    r = await pg(null, "GET", `conversation_messages?company_id=is.null&select=id&limit=1`);
    check(
      "safe",
      "anon read of decoupled (company_id NULL) conversation messages — existence recorded for classification",
      true,
      `status=${r.status} rowsVisible=${r.rows?.length ?? "err"} (classification in handoff: owner decision)`,
    );
  } finally {
    // ── Cleanup ─────────────────────────────────────────────────────
    if (seededSingleton["company_secrets"]) {
      await admin.from("company_secrets").delete().eq("company_id", acmeId);
    }
    if (seededSingleton["company_ai_settings"]) {
      await admin.from("company_ai_settings").delete().eq("company_id", acmeId);
    }
    if (subSeeded) {
      await admin.from("subscriptions").delete().eq("id", fx.subscriptions);
    } else if (fx.subscriptions) {
      // Restore the pre-existing row's probed field.
      await admin
        .from("subscriptions")
        .update({ cancel_at_period_end: subOriginalCancel ?? false })
        .eq("id", fx.subscriptions);
    }
    await admin.from("payment_accounts").delete().eq("id", fx.payment_accounts);
    await admin.from("outbound_webhooks").delete().eq("id", fx.outbound_webhooks);
    await admin.from("phone_numbers").delete().eq("id", fx.phone_numbers);
    await admin.from("external_calendar_feeds").delete().eq("id", fx.external_calendar_feeds);
    await admin.from("external_calendar_feeds").delete().eq("id", fx.other_feed);
    await admin.from("phone_numbers").delete().eq("id", fx.other_phone);
    if (otherStaffSeeded) {
      await admin.from("staff_members").delete().eq("id", otherStaff.id);
    }
  }

  const passed = checks.filter((c) => c.pass).length;
  const findings = checks.filter((c) => c.finding).length;
  console.log(
    `\n== sweep probes (${label}): ${passed}/${checks.length} secure, ${findings} findings ==`,
  );
  if (publish) {
    const dir = path.join(REPO_ROOT, "docs/evidence/security-hardening", `ws1e-${label}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "results.json"),
      JSON.stringify(
        {
          runId,
          label,
          checks,
          summary: { passed, findings, total: checks.length },
        },
        null,
        2,
      ),
    );
    console.log(`evidence: ${dir}/results.json`);
  }
  if (findings > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});

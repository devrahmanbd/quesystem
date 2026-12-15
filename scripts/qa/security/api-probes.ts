/**
 * Backend security hardening — WS1 API-layer probes for the Q2 findings
 * (OD-Q2-2 followup_tasks, OD-Q2-3 waitlist, OD-Q2-4 staff_time_off).
 *
 * Every probe runs against real disposable-stack Auth + PostgREST with real JWTs
 * (owner / staff / customer / anon) and asserts the SECURE end state:
 *   1a. A staff JWT can never read waitlist.notify_token, customer_email
 *       or customer_phone, while the six-field member projection and the
 *       owner's reads keep working, and the token stays intact in the DB
 *       for the service-role sweep.
 *   1b. A staff member cannot write another staff member's time-off;
 *       their own rows and the owner's company-wide management work.
 *   1c. followup_tasks: unrelated staff see and create nothing; the
 *       owner manages; an assigned staff member reads/updates only the
 *       task assigned to them.
 *
 * Run BEFORE the fix migrations, the same assertions report FINDING —
 * that output is the exposure evidence. Run after, they must all PASS.
 *
 * Disposable loopback stack only (QUE_QA_ENV_FILE from a kept Phase 01 stack), fail-closed identity via ../phase01/env. Fixture rows
 * are tagged with the run ID and removed by the harness itself (these
 * tables are not append-only). Usage:
 *   bun scripts/qa/security/api-probes.ts [--run-id <id>] [--publish-evidence]
 */
import * as fs from "node:fs";
import * as path from "node:path";
import {
  DISPOSABLE_IDENTITY_LABEL,
  adminClient,
  assertDisposableIdentity,
  probeDisposableDatabase,
  resolveQaEnv,
  type QaEnv,
} from "../phase01/env";
import { REPO_ROOT, generateRunId } from "../phase01/provision";
import { ensureIsolatedTenant } from "../phase01/tenant";

const SEEDED_PASSWORD = "Test1234!";

interface Check {
  area: string;
  name: string;
  ok: boolean;
  detail: string;
}

const checks: Check[] = [];
function check(area: string, name: string, ok: boolean, detail: string): void {
  checks.push({ area, name, ok, detail });
  console.log(`[sec] ${ok ? "PASS" : "FINDING"} (${area}) ${name} — ${detail}`);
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

interface PgResult {
  status: number;
  rows: Array<Record<string, unknown>>;
  raw: string;
  error: string | null;
}

/** Narrow a parsed PostgREST body to a record for error reads. */
function parsedRecord(parsed: unknown): Record<string, unknown> | null {
  return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}

/** PostgREST bodies are row arrays, or a single entity (carries an id), or an error object. */
function parsedRows(parsed: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(parsed)) return parsed as Array<Record<string, unknown>>;
  if (parsed !== null && typeof parsed === "object" && "id" in parsed) {
    return [parsed as Record<string, unknown>];
  }
  return [];
}

async function pg(
  env: QaEnv,
  token: string | null,
  method: string,
  query: string,
  body?: Record<string, unknown>,
): Promise<PgResult> {
  const headers: Record<string, string> = {
    apikey: env.publishableKey,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${env.supabaseUrl}/rest/v1/${query}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  return {
    status: res.status,
    // PostgREST error bodies are single objects with code+message; they
    // are not rows. A returned entity carries an id.
    rows: parsedRows(parsed),
    raw: text,
    error: (parsedRecord(parsed)?.message ?? null) as string | null,
  };
}

const denied = (r: PgResult): boolean => r.status === 400 || r.status === 401 || r.status === 403;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runIdIdx = args.indexOf("--run-id");
  const runId = runIdIdx >= 0 ? args[runIdIdx + 1] : generateRunId();
  const publish = args.includes("--publish-evidence");
  const label = args.includes("--label") ? args[args.indexOf("--label") + 1] : "run";
  const env = resolveQaEnv();
  assertDisposableIdentity(env);
  await probeDisposableDatabase(env);
  const admin = adminClient(env);
  const tag = `SEC ${runId}`;
  console.log(`[sec] run ${runId} (${label}): identity ok (${DISPOSABLE_IDENTITY_LABEL})`);

  // Probes run against an ISOLATED per-run fixture tenant (own
  // personas, Premium plan) from the shared scaffolding — the probes
  // create their own waitlist/time-off/follow-up fixtures, so they no
  // longer depend on, or add to, the shared seeded tenant's history.
  const tenant = await ensureIsolatedTenant(admin, { slug: `qa01-sec-${runId}`, label: tag });
  const tenantA = { id: tenant.companyId };

  const ownerA = await signIn(env, tenant.ownerEmail, SEEDED_PASSWORD);
  const staffA = await signIn(env, tenant.staffAEmail, SEEDED_PASSWORD);
  await signIn(env, tenant.customerEmail, SEEDED_PASSWORD);

  const { data: staffRows } = await admin
    .from("staff_members")
    .select("id, user_id, display_name")
    .eq("company_id", tenantA.id);
  const staffAProfile = (staffRows ?? []).find(
    (s: { id: string; user_id: string; display_name: string }) => s.user_id === staffA.userId,
  );
  const otherProfile = (staffRows ?? []).find(
    (s: { id: string; user_id: string; display_name: string }) => s.user_id !== staffA.userId,
  );
  if (!staffAProfile || !otherProfile) throw new Error("staff profiles for probes not found");

  // ── 1a. waitlist token/contact exposure ─────────────────────────────
  {
    // Fixture: a waitlist entry that definitely carries a token + contacts.
    const { data: svc } = await admin
      .from("services")
      .select("id")
      .eq("company_id", tenantA.id)
      .limit(1)
      .single();
    if (!svc) throw new Error("no service on the seeded tenant for the waitlist fixture");
    const { data: created, error: cErr } = await admin
      .from("waitlist")
      .insert({
        company_id: tenantA.id,
        service_id: svc.id,
        customer_name: `${tag} Waiter`,
        customer_email: `sec-${runId}@example.invalid`,
        customer_phone: "+1-555-0100",
        notify_token: `sec-token-${runId}`,
        status: "waiting",
      })
      .select("id")
      .single();
    if (cErr || !created) throw new Error(`waitlist fixture failed: ${cErr?.message}`);
    const entryId = created.id as string;
    try {
      const byToken = await pg(
        env,
        staffA.accessToken,
        "GET",
        `waitlist?id=eq.${entryId}&select=id,notify_token`,
      );
      check(
        "1a",
        "staff cannot read notify_token",
        denied(byToken) && !byToken.raw.includes(`sec-token-${runId}`),
        `HTTP ${byToken.status}${byToken.error ? ` (${byToken.error})` : ""}`,
      );
      const byContact = await pg(
        env,
        staffA.accessToken,
        "GET",
        `waitlist?id=eq.${entryId}&select=id,customer_email,customer_phone`,
      );
      check(
        "1a",
        "staff cannot read customer contacts",
        denied(byContact) && !byContact.raw.includes(`sec-${runId}@example.invalid`),
        `HTTP ${byContact.status}${byContact.error ? ` (${byContact.error})` : ""}`,
      );
      const star = await pg(env, staffA.accessToken, "GET", `waitlist?id=eq.${entryId}&select=*`);
      check(
        "1a",
        "staff wildcard select carries no token/contacts",
        // Secure in either shape: the request is denied outright (the
        // role no longer holds every column), or it returns rows whose
        // payload contains neither the token nor the contact values.
        denied(star) ||
          (star.status === 200 &&
            !star.raw.includes("notify_token") &&
            !star.raw.includes(`sec-token-${runId}`) &&
            !star.raw.includes(`sec-${runId}@example.invalid`)),
        `HTTP ${star.status}, ${star.rows.length} row(s)`,
      );
      const six = await pg(
        env,
        staffA.accessToken,
        "GET",
        `waitlist?id=eq.${entryId}&select=id,customer_name,service_id,status,offer_expires_at,party_size`,
      );
      check(
        "1a",
        "staff six-field projection still works",
        six.status === 200 && six.rows.length === 1,
        `HTTP ${six.status}, ${six.rows.length} row(s)`,
      );
      const ownerSix = await pg(
        env,
        ownerA.accessToken,
        "GET",
        `waitlist?id=eq.${entryId}&select=id,customer_name,service_id,status,offer_expires_at,party_size`,
      );
      check(
        "1a",
        "owner six-field projection still works",
        ownerSix.status === 200 && ownerSix.rows.length === 1,
        `HTTP ${ownerSix.status}, ${ownerSix.rows.length} row(s)`,
      );
      const anon = await pg(env, null, "GET", `waitlist?id=eq.${entryId}&select=id,notify_token`);
      check(
        "1a",
        "anon reads no waitlist row",
        anon.rows.length === 0 && !anon.raw.includes(`sec-token-${runId}`),
        `HTTP ${anon.status}, ${anon.rows.length} row(s)`,
      );
      const { data: dbRow } = await admin
        .from("waitlist")
        .select("notify_token")
        .eq("id", entryId)
        .single();
      check(
        "1a",
        "token intact in DB for the service-role sweep",
        dbRow?.notify_token === `sec-token-${runId}`,
        "admin readback matches the minted token",
      );
    } finally {
      await admin.from("waitlist").delete().eq("id", entryId);
    }
  }

  // ── 1b. staff_time_off cross-staff write ────────────────────────────
  {
    const mkRow = async (staffId: string, reason: string): Promise<string> => {
      const { data, error } = await admin
        .from("staff_time_off")
        .insert({
          staff_id: staffId,
          starts_at: "2031-01-05T09:00:00Z",
          ends_at: "2031-01-05T17:00:00Z",
          reason,
        })
        .select("id")
        .single();
      if (error || !data) throw new Error(`time-off fixture failed: ${error?.message}`);
      return data.id as string;
    };
    const otherRow = await mkRow(otherProfile.id, `${tag} victim`);
    const ownRow = await mkRow(staffAProfile.id, `${tag} own`);
    try {
      const cross = await pg(env, staffA.accessToken, "PATCH", `staff_time_off?id=eq.${otherRow}`, {
        reason: `${tag} HIJACKED`,
      });
      const { data: victim } = await admin
        .from("staff_time_off")
        .select("reason")
        .eq("id", otherRow)
        .single();
      check(
        "1b",
        "staff cannot modify another staff member's time-off",
        victim?.reason === `${tag} victim`,
        `PATCH HTTP ${cross.status}; DB reason now "${victim?.reason}"`,
      );
      const own = await pg(env, staffA.accessToken, "PATCH", `staff_time_off?id=eq.${ownRow}`, {
        reason: `${tag} own updated`,
      });
      const { data: ownDb } = await admin
        .from("staff_time_off")
        .select("reason")
        .eq("id", ownRow)
        .single();
      check(
        "1b",
        "staff can still modify their own time-off",
        own.status === 200 && ownDb?.reason === `${tag} own updated`,
        `PATCH HTTP ${own.status}`,
      );
      const ownerEdit = await pg(
        env,
        ownerA.accessToken,
        "PATCH",
        `staff_time_off?id=eq.${otherRow}`,
        { reason: `${tag} owner managed` },
      );
      const { data: victim2 } = await admin
        .from("staff_time_off")
        .select("reason")
        .eq("id", otherRow)
        .single();
      check(
        "1b",
        "owner can still manage any staff time-off",
        ownerEdit.status === 200 && victim2?.reason === `${tag} owner managed`,
        `PATCH HTTP ${ownerEdit.status}`,
      );
      const crossDel = await pg(
        env,
        staffA.accessToken,
        "DELETE",
        `staff_time_off?id=eq.${otherRow}`,
      );
      const { data: stillThere } = await admin
        .from("staff_time_off")
        .select("id")
        .eq("id", otherRow)
        .maybeSingle();
      check(
        "1b",
        "staff cannot delete another staff member's time-off",
        !!stillThere,
        `DELETE HTTP ${crossDel.status}; row ${stillThere ? "present" : "GONE"}`,
      );
    } finally {
      await admin.from("staff_time_off").delete().in("id", [otherRow, ownRow]);
    }
  }

  // ── 1c. followup_tasks role boundaries ──────────────────────────────
  {
    const { data: created, error: cErr } = await admin
      .from("followup_tasks")
      .insert({
        company_id: tenantA.id,
        kind: "general",
        title: `${tag} recovery task`,
        description: "probe",
        priority: 3,
        status: "open",
      })
      .select("id")
      .single();
    if (cErr || !created) throw new Error(`followup fixture failed: ${cErr?.message}`);
    const taskId = created.id as string;
    let staffCreatedId: string | null = null;
    try {
      const staffRead = await pg(
        env,
        staffA.accessToken,
        "GET",
        `followup_tasks?company_id=eq.${tenantA.id}&select=id,title`,
      );
      check(
        "1c",
        "unrelated staff cannot read company follow-ups",
        !staffRead.rows.some((r) => r.id === taskId),
        `HTTP ${staffRead.status}, ${staffRead.rows.length} row(s) visible`,
      );
      const staffCreate = await pg(env, staffA.accessToken, "POST", "followup_tasks", {
        company_id: tenantA.id,
        kind: "general",
        title: `${tag} staff-created`,
        priority: 3,
        status: "open",
      });
      if (staffCreate.rows.length > 0) staffCreatedId = staffCreate.rows[0].id;
      check(
        "1c",
        "unrelated staff cannot create follow-ups",
        staffCreatedId === null && (denied(staffCreate) || staffCreate.rows.length === 0),
        `POST HTTP ${staffCreate.status}${staffCreate.error ? ` (${staffCreate.error})` : ""}`,
      );
      const ownerRead = await pg(
        env,
        ownerA.accessToken,
        "GET",
        `followup_tasks?id=eq.${taskId}&select=id,title,status`,
      );
      check(
        "1c",
        "owner can read company follow-ups",
        ownerRead.status === 200 && ownerRead.rows.length === 1,
        `HTTP ${ownerRead.status}, ${ownerRead.rows.length} row(s)`,
      );
      // Assign the task to staff-a: assignee read + update open up for that task only.
      await admin
        .from("followup_tasks")
        .update({ assignee_staff_id: staffAProfile.id })
        .eq("id", taskId);
      const assigneeRead = await pg(
        env,
        staffA.accessToken,
        "GET",
        `followup_tasks?id=eq.${taskId}&select=id,title,status`,
      );
      check(
        "1c",
        "assigned staff can read their assigned task",
        assigneeRead.status === 200 && assigneeRead.rows.length === 1,
        `HTTP ${assigneeRead.status}, ${assigneeRead.rows.length} row(s)`,
      );
      const assigneeUpdate = await pg(
        env,
        staffA.accessToken,
        "PATCH",
        `followup_tasks?id=eq.${taskId}`,
        { status: "in_progress" },
      );
      const { data: dbTask } = await admin
        .from("followup_tasks")
        .select("status")
        .eq("id", taskId)
        .single();
      check(
        "1c",
        "assigned staff can update their assigned task",
        dbTask?.status === "in_progress",
        `PATCH HTTP ${assigneeUpdate.status}; DB status "${dbTask?.status}"`,
      );
    } finally {
      await admin.from("followup_tasks").delete().eq("id", taskId);
      if (staffCreatedId) await admin.from("followup_tasks").delete().eq("id", staffCreatedId);
    }
  }

  const failed = checks.filter((c) => !c.ok);
  console.log(
    `[sec] ${label}: ${checks.length - failed.length}/${checks.length} PASS, ${failed.length} FINDING`,
  );
  if (publish) {
    const dir = path.join(REPO_ROOT, "docs", "evidence", "security-hardening", `ws1-${label}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "results.json"),
      JSON.stringify({ runId, label, identity: DISPOSABLE_IDENTITY_LABEL, checks }, null, 2),
    );
    console.log(`[sec] evidence written to ${dir}`);
  }
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(`[sec] FATAL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
});

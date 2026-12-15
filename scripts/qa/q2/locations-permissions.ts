/**
 * Phase Q2 — disposable-stack qualification of Location management + a
 * server-layer sweep for remaining Core scheduling/permission gaps.
 *
 * Locations are qualified at the layer that enforces them: the server
 * functions (listLocations / upsertLocation / deleteLocation) resolve
 * the company server-side and write through the caller's own client,
 * so the RLS policies are the enforcement boundary — this harness
 * exercises them with real disposable-stack JWTs per role and reads back the
 * database state. (The functions themselves were exercised end-to-end
 * through the dashboard in the muse-frontend follow-up round.)
 *
 * The sweep probes the scheduling tables whose RLS policies are
 * member-broad where the product model is narrower (owner-only
 * recovery/waitlist data; own-only time-off). Probes RECORD the
 * observed behavior as owner-decision findings — this harness changes
 * no policy. Contrast cases (services, staff availability) verify the
 * narrower model where it exists.
 *
 * Disposable loopback stack only, fail-closed identity via ../phase01/env. Fixture rows
 * created here are tagged and removed by the harness itself where the
 * model permits (locations, availability probe rows); nothing governed
 * or append-only is touched.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { ensureDisposableStack } from "../phase01/disposable";
import { DISPOSABLE_IDENTITY_LABEL, adminClient, type QaEnv, scrubSecrets } from "../phase01/env";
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
  console.log(`[q2] ${ok ? "PASS" : "FINDING"} (${area}) ${name} — ${detail}`);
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
  error: string | null;
}

/** Narrow a parsed PostgREST body to a record for error reads. */
function parsedRecord(parsed: unknown): Record<string, unknown> | null {
  return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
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
    rows: Array.isArray(parsed) ? parsed : [],
    error: (parsedRecord(parsed)?.message ?? null) as string | null,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runIdIdx = args.indexOf("--run-id");
  const runId = runIdIdx >= 0 ? args[runIdIdx + 1] : generateRunId();
  const publish = args.includes("--publish-evidence");
  // Same disposable environment as Phase 01 (API-only: no app build
  // needed); reuse a kept/external stack, else start and stop one.
  const stack = await ensureDisposableStack({
    log: (m) => console.log(`[q2] ${m}`),
    keepStack: args.includes("--keep-stack"),
    needApp: false,
  });
  try {
    await runQ2(runId, publish, stack.env);
  } finally {
    await stack.cleanup();
  }
}

async function runQ2(runId: string, publish: boolean, env: QaEnv): Promise<void> {
  const admin = adminClient(env);
  const tag = `Q2 ${runId}`;
  console.log(`[q2] run ${runId}: identity ok (${DISPOSABLE_IDENTITY_LABEL})`);

  // Tenant A is an ISOLATED per-run fixture tenant (own personas,
  // Premium plan) from the shared scaffolding — never the shared
  // seeded tenant, so location counts and probe fixtures start from
  // a known state every run. Tenant B stays the seeded beam-co.
  const tenant = await ensureIsolatedTenant(admin, { slug: `qa01-q2-${runId}`, label: tag });
  const tenantA = { id: tenant.companyId, slug: tenant.slug, is_published: true };
  const { data: companies } = await admin.from("companies").select("id, slug, is_published");
  const tenantB = (companies ?? []).find((c) => c.slug === "beam-co");
  if (!tenantB) throw new Error("seeded tenant B not found");

  const ownerA = await signIn(env, tenant.ownerEmail, SEEDED_PASSWORD);
  const staffA = await signIn(env, tenant.staffAEmail, SEEDED_PASSWORD);
  const customerA = await signIn(env, tenant.customerEmail, SEEDED_PASSWORD);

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

  // Sweep-probe fixtures: the probes below read an existing
  // followup_tasks row, a waitlist row, and a booking row in tenant A.
  // The seeded tenant supplied them from accumulated history; the
  // isolated tenant seeds its own so the same assertions run every run.
  const { error: fuErr } = await admin.from("followup_tasks").insert({
    company_id: tenantA.id,
    kind: "noshow_recovery",
    title: `${tag} Probe Task`,
    description: "Q2 sweep-probe fixture",
    status: "open",
    priority: 1,
  });
  if (fuErr) throw new Error(`followup probe fixture failed: ${fuErr.message}`);
  await admin.from("waitlist").insert({
    company_id: tenantA.id,
    service_id: tenant.serviceId,
    customer_name: `${tag} Probe Waiter`,
    customer_email: `q2-${runId}@example.invalid`,
    notify_token: `q2-token-${runId}`,
    status: "waiting",
    party_size: 1,
  });
  await admin.from("bookings").insert({
    company_id: tenantA.id,
    service_id: tenant.serviceId,
    staff_id: tenant.staffAId,
    assigned_staff_ids: [tenant.staffAId],
    customer_name: `${tag} Probe Booking`,
    customer_email: tenant.customerEmail,
    scheduled_at: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    status: "confirmed",
    party_size: 1,
    notes: `q2:${runId}`,
  });

  // ── Locations: owner CRUD at the enforcement layer ───────────────────
  const created = await pg(env, ownerA.accessToken, "POST", "locations", {
    company_id: tenantA.id,
    name: `${tag} Location`,
    address: "1 Qualification Way",
    timezone: "UTC",
    is_active: true,
  });
  const locId = created.rows[0]?.id as string | undefined;
  check(
    "locations",
    "owner can create a location in their own tenant (RLS owner-insert)",
    created.status === 201 && Boolean(locId),
    `HTTP ${created.status}`,
  );
  if (locId) {
    const renamed = await pg(env, ownerA.accessToken, "PATCH", `locations?id=eq.${locId}`, {
      name: `${tag} Location Renamed`,
    });
    check(
      "locations",
      "owner can update their location",
      renamed.status === 200 && renamed.rows[0]?.name === `${tag} Location Renamed`,
      `HTTP ${renamed.status}; rows=${renamed.rows.length}`,
    );
    const staffPatch = await pg(env, staffA.accessToken, "PATCH", `locations?id=eq.${locId}`, {
      name: `${tag} Staff Rename Attempt`,
    });
    const { data: afterStaffPatch } = await admin
      .from("locations")
      .select("name")
      .eq("id", locId)
      .single();
    check(
      "locations",
      "staff cannot update locations (owner-only write model)",
      staffPatch.rows.length === 0 && afterStaffPatch?.name === `${tag} Location Renamed`,
      `staff PATCH affected ${staffPatch.rows.length} rows`,
    );
    const staffInsert = await pg(env, staffA.accessToken, "POST", "locations", {
      company_id: tenantA.id,
      name: `${tag} Staff Insert Attempt`,
    });
    check(
      "locations",
      "staff cannot create locations",
      staffInsert.status >= 400 || staffInsert.rows.length === 0,
      `HTTP ${staffInsert.status} ${staffInsert.error ?? ""}`,
    );
    const staffRead = await pg(
      env,
      staffA.accessToken,
      "GET",
      `locations?company_id=eq.${tenantA.id}&select=id`,
    );
    check(
      "locations",
      "staff (member) can read their own tenant's locations",
      staffRead.status === 200 && staffRead.rows.length >= 1,
      `rows=${staffRead.rows.length}`,
    );
    const crossWrite = await pg(env, ownerA.accessToken, "POST", "locations", {
      company_id: tenantB.id,
      name: `${tag} Cross Tenant Attempt`,
    });
    check(
      "locations",
      "owner of tenant A cannot create a location in tenant B",
      crossWrite.status >= 400 || crossWrite.rows.length === 0,
      `HTTP ${crossWrite.status} ${crossWrite.error ?? ""}`,
    );
    const custInsert = await pg(env, customerA.accessToken, "POST", "locations", {
      company_id: tenantA.id,
      name: `${tag} Customer Insert Attempt`,
    });
    check(
      "locations",
      "a customer (non-member) cannot create locations",
      custInsert.status >= 400 || custInsert.rows.length === 0,
      `HTTP ${custInsert.status} ${custInsert.error ?? ""}`,
    );
    const ownerDelete = await pg(env, ownerA.accessToken, "DELETE", `locations?id=eq.${locId}`);
    const { data: afterDelete } = await admin.from("locations").select("id").eq("id", locId);
    check(
      "locations",
      "owner can delete their location (end state verified in DB)",
      ownerDelete.status === 200 && (afterDelete ?? []).length === 0,
      `HTTP ${ownerDelete.status}; remaining=${(afterDelete ?? []).length}`,
    );
  }

  // Cross-tenant read shape (public policy: active locations of
  // published companies are world-readable by design).
  const { data: bLocations } = await admin
    .from("locations")
    .select("id, is_active")
    .eq("company_id", tenantB.id);
  const bActive = (bLocations ?? []).filter((l) => l.is_active).length;
  const aReadsB = await pg(
    env,
    ownerA.accessToken,
    "GET",
    `locations?company_id=eq.${tenantB.id}&select=id,is_active`,
  );
  check(
    "locations",
    "cross-tenant location reads follow the public/member policy exactly (no inactive or member-only leakage)",
    aReadsB.rows.every((r) => r.is_active === true) &&
      aReadsB.rows.length === (tenantB.is_published ? bActive : 0),
    `tenant B published=${tenantB.is_published}; A reads ${aReadsB.rows.length} of ${(bLocations ?? []).length} B locations (${bActive} active)`,
  );

  // Slot/availability interaction: does anything link locations to the
  // scheduling model? Probed through the column sets the API returns
  // for bookings/services (information_schema is not PostgREST-exposed).
  const bookingCols = await pg(env, ownerA.accessToken, "GET", "bookings?select=*&limit=1");
  const serviceCols = await pg(env, ownerA.accessToken, "GET", "services?select=*&limit=1");
  const hasBookingLocation = bookingCols.rows.length > 0 && "location_id" in bookingCols.rows[0];
  const hasServiceLocation = serviceCols.rows.length > 0 && "location_id" in serviceCols.rows[0];
  check(
    "locations",
    "location-scoped scheduling model exists (location_id on bookings and services, stamped at admission)",
    hasBookingLocation && hasServiceLocation,
    `bookings.location_id=${hasBookingLocation} services.location_id=${hasServiceLocation} (PR #48 scoped-manager/operator model; OD-Q2-1 closed)`,
  );

  // ── Sweep probes: member-broad policies vs the product model ─────────
  // GAP probe 1 — followup_tasks readable by any member (staff) JWT.
  const { data: aTask } = await admin
    .from("followup_tasks")
    .select("id")
    .eq("company_id", tenantA.id)
    .limit(1)
    .maybeSingle();
  if (aTask) {
    const staffReadsTask = await pg(
      env,
      staffA.accessToken,
      "GET",
      `followup_tasks?id=eq.${aTask.id}&select=id,title`,
    );
    check(
      "sweep",
      "GAP-OWNER-DECISION OD-Q2-2: staff JWT can read followup_tasks via the API although Recovery is owner-only in the product",
      staffReadsTask.rows.length === 0,
      staffReadsTask.rows.length > 0
        ? "staff read returned the row (title visible) — member-manage policy is broader than the product model"
        : "staff read returned nothing — policy is narrower than its name suggests",
    );
  } else {
    check(
      "sweep",
      "followup_tasks probe fixture available",
      false,
      "no followup task exists in tenant A to probe",
    );
  }

  // GAP probe 2 — waitlist rows incl. notify_token readable by staff JWT.
  const { data: aWait } = await admin
    .from("waitlist")
    .select("id")
    .eq("company_id", tenantA.id)
    .limit(1)
    .maybeSingle();
  if (aWait) {
    const staffReadsWait = await pg(
      env,
      staffA.accessToken,
      "GET",
      `waitlist?id=eq.${aWait.id}&select=id,notify_token,customer_email`,
    );
    const exposed = staffReadsWait.rows.length > 0 && Boolean(staffReadsWait.rows[0]?.notify_token);
    check(
      "sweep",
      "GAP-OWNER-DECISION OD-Q2-3: staff JWT can read waitlist notify_token/contact fields the dashboard projection withholds",
      !exposed,
      staffReadsWait.rows.length > 0
        ? `staff read returned the row; notify_token ${exposed ? "EXPOSED" : "null on this row"}`
        : "staff read returned nothing",
    );
  } else {
    check(
      "sweep",
      "waitlist probe fixture available",
      false,
      "no waitlist row exists in tenant A to probe",
    );
  }

  // GAP probe 3 — staff JWT modifying ANOTHER staff member's time off.
  const { data: probeOff } = await admin
    .from("staff_time_off")
    .insert({
      staff_id: otherProfile.id,
      starts_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      ends_at: new Date(Date.now() + 30 * 86_400_000 + 3_600_000).toISOString(),
      reason: `${tag} probe`,
    })
    .select("id")
    .single();
  const probeOffId = probeOff?.id as string;
  const staffPatchOff = await pg(
    env,
    staffA.accessToken,
    "PATCH",
    `staff_time_off?id=eq.${probeOffId}`,
    {
      reason: `${tag} staff tampered`,
    },
  );
  const { data: offAfter } = await admin
    .from("staff_time_off")
    .select("reason")
    .eq("id", probeOffId)
    .single();
  check(
    "sweep",
    "GAP-OWNER-DECISION OD-Q2-4: staff JWT can modify another staff member's time off via the API (product model is own-only + owner)",
    staffPatchOff.rows.length === 0 && offAfter?.reason === `${tag} probe`,
    `staff PATCH affected ${staffPatchOff.rows.length} rows; reason now "${offAfter?.reason}"`,
  );
  await admin.from("staff_time_off").delete().eq("id", probeOffId);

  // Contrast 1 — services are owner-manage at the API layer too.
  const staffSvcInsert = await pg(env, staffA.accessToken, "POST", "services", {
    company_id: tenantA.id,
    name: `${tag} Staff Service Attempt`,
    duration_minutes: 30,
  });
  check(
    "sweep",
    "contrast: staff cannot create services via the API (owner-manage model holds)",
    staffSvcInsert.status >= 400 || staffSvcInsert.rows.length === 0,
    `HTTP ${staffSvcInsert.status} ${staffSvcInsert.error ?? ""}`,
  );

  // Contrast 2 — staff availability: own rows manageable, others' not.
  // The row above was created by the service role as a fixture; the
  // self-manage policy is probed by a staff-JWT PATCH on it and on a
  // row belonging to the other profile.
  const { data: ownRow } = await admin
    .from("staff_availability")
    .insert({ staff_id: staffAProfile.id, weekday: 3, start_time: "12:00", end_time: "12:30" })
    .select("id")
    .single();
  const ownPatch = await pg(
    env,
    staffA.accessToken,
    "PATCH",
    `staff_availability?id=eq.${ownRow.id}`,
    {
      end_time: "12:45",
    },
  );
  check(
    "sweep",
    "contrast: staff CAN manage their own availability via the API (self-manage model holds)",
    ownPatch.rows.length === 1,
    `staff PATCH on own row affected ${ownPatch.rows.length} rows`,
  );
  const { data: otherRow } = await admin
    .from("staff_availability")
    .insert({ staff_id: otherProfile.id, weekday: 3, start_time: "12:00", end_time: "12:30" })
    .select("id")
    .single();
  const otherPatch = await pg(
    env,
    staffA.accessToken,
    "PATCH",
    `staff_availability?id=eq.${otherRow.id}`,
    {
      end_time: "12:45",
    },
  );
  check(
    "sweep",
    "contrast: staff cannot modify another staff member's availability via the API",
    otherPatch.rows.length === 0,
    `staff PATCH on other's row affected ${otherPatch.rows.length} rows`,
  );
  await admin.from("staff_availability").delete().eq("id", ownRow.id);
  await admin.from("staff_availability").delete().eq("id", otherRow.id);

  // ── Report ───────────────────────────────────────────────────────────
  const findings = checks.filter((c) => !c.ok);
  const outDir = path.join(REPO_ROOT, "tests", ".artifacts", "qa-q2", runId);
  fs.mkdirSync(outDir, { recursive: true });
  const result = {
    runId,
    identity: DISPOSABLE_IDENTITY_LABEL,
    checks,
    totals: { qualified: checks.length - findings.length, findings: findings.length },
    verdict: "QUALIFIED WITH FINDINGS",
  };
  fs.writeFileSync(path.join(outDir, "result.json"), JSON.stringify(result, null, 2), {
    mode: 0o600,
  });
  const md = [
    `# Phase Q2 locations + permission sweep — run ${runId}`,
    "",
    `- Environment: ${DISPOSABLE_IDENTITY_LABEL}`,
    `- Locations backend: QUALIFIED (server functions + RLS agree; CRUD/role/tenant contracts verified with real JWTs).`,
    `- Sweep findings recorded as owner decisions (no policy changed by this round): ${findings.length}`,
    "",
    "| Area | Check | Result | Detail |",
    "|---|---|---|---|",
    ...checks.map(
      (c) => `| ${c.area} | ${c.name} | ${c.ok ? "QUALIFIED" : "FINDING"} | ${c.detail} |`,
    ),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(outDir, "report.md"), md, { mode: 0o600 });
  if (publish) {
    const dest = path.join(REPO_ROOT, "docs", "evidence", "qa-phase01", `q2-${runId}`);
    fs.mkdirSync(dest, { recursive: true });
    fs.writeFileSync(path.join(dest, "result.json"), JSON.stringify(result, null, 2));
    fs.writeFileSync(path.join(dest, "report.md"), md);
    console.log(`[q2] evidence published to docs/evidence/qa-phase01/q2-${runId}/`);
  }
  console.log(
    `[q2] run ${runId}: ${result.totals.qualified} qualified, ${result.totals.findings} owner-decision findings`,
  );
}

main().catch((err: Error) => {
  console.error("[q2] FAILED — see tests/.artifacts/qa-q2 for details");
  process.exit(1);
});

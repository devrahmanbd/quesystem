/**
 * Phase 01 staging acceptance runner — the single entry point behind
 * `bun run test:e2e:phase01`.
 *
 * Pipeline (fail-closed at every stage):
 *   1. validate staging identity (static checks + live probe);
 *   2. ensure the QA preview serves THIS branch's staging build
 *      (build stamp keyed to HEAD; rebuild + restart only the QA port's
 *      own process when stale);
 *   3. provision a fresh fixture run and read back every record;
 *   4. run the six Phase 01 specs serially (workers=1, retries=0);
 *   5. reject the run if any required test is skipped, failed, timed out
 *      or not executed — ad hoc spec skips stay legal outside this
 *      command, never inside it;
 *   6. verify the persisted database outcomes (verify.ts);
 *   7. write a sanitized machine-readable result + human report.
 *
 * Secrets (management token, disposable password, service-role key) are
 * held in memory only, passed to the Playwright child via its
 * environment, and scrubbed from any text artifact before it is written.
 *
 * Modes: --dry-run (identity + plan only), --verify-only --run-id <id>,
 * --run-id <id> (default: fresh generated ID), --publish-evidence (copy
 * the sanitized reports + spec-captured screenshots into
 * docs/evidence/qa-phase01/<runId>/).
 */
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  STAGING_IDENTITY_LABEL,
  assertStagingIdentity,
  probeStagingDatabase,
  resolveQaEnv,
  type QaEnv,
} from "./env";
import {
  REPO_ROOT,
  artifactsDir,
  generateRunId,
  loadManifest,
  planOperations,
  provisionRun,
  verifyExistingRun,
} from "./provision";
import { verifyRun, type DbCheck } from "./verify";

const SPECS: Array<{ file: string; label: string }> = [
  { file: "tests/e2e/operator-booking-lifecycle.spec.ts", label: "operator booking lifecycle" },
  { file: "tests/e2e/staff-self-service.spec.ts", label: "staff self-service" },
  { file: "tests/e2e/customer-booking-lifecycle.spec.ts", label: "customer booking lifecycle" },
  { file: "tests/e2e/recovery-waitlist-staging.spec.ts", label: "recovery + waitlist" },
  { file: "tests/e2e/team-access-staging.spec.ts", label: "team access" },
  { file: "tests/e2e/owner-availability.spec.ts", label: "owner availability" },
];

interface SpecOutcome {
  file: string;
  label: string;
  command: string;
  exitCode: number | null;
  tests: Array<{ title: string; status: string }>;
  passed: number;
  failed: number;
  skipped: number;
  notExecuted: boolean;
}

function log(msg: string): void {
  console.log(`[phase01] ${msg}`);
}

function gitHeadSha(): string {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
}

function runToFile(
  cmd: string,
  args: string[],
  opts: {
    cwd: string;
    env: NodeJS.ProcessEnv;
    stdoutFile: string;
    stderrFile: string;
    timeoutMs: number;
  },
): Promise<number | null> {
  return new Promise((resolve) => {
    const out = fs.createWriteStream(opts.stdoutFile);
    const err = fs.createWriteStream(opts.stderrFile);
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: opts.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.pipe(out);
    child.stderr.pipe(err);
    const timer = setTimeout(() => child.kill("SIGKILL"), opts.timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      out.end();
      err.end();
      resolve(code);
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

function resolveChromiumExecutable(): string {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const browsersJson = path.join(REPO_ROOT, "node_modules", "playwright-core", "browsers.json");
  const parsed = JSON.parse(fs.readFileSync(browsersJson, "utf8")) as {
    browsers: Array<{ name: string; revision: string }>;
  };
  const chromium = parsed.browsers.find((b) => b.name === "chromium");
  if (!chromium) throw new Error("playwright-core browsers.json has no chromium entry");
  const home = process.env.HOME || "/root";
  const base = path.join(home, ".cache", "ms-playwright", `chromium-${chromium.revision}`);
  const candidate = ["chrome-linux64/chrome", "chrome-linux/chrome"]
    .map((rel) => path.join(base, rel))
    .find((p) => fs.existsSync(p));
  if (!candidate) {
    throw new Error(
      `Chromium executable for Playwright revision ${chromium.revision} not found under ${base}. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE.`,
    );
  }
  return candidate;
}

function pidOnPort(port: number): number | null {
  try {
    const out = execFileSync("ss", ["-tlnp"], { encoding: "utf8" });
    for (const line of out.split("\n")) {
      if (new RegExp(`:${port}\\s`).test(line)) {
        const m = line.match(/pid=(\d+)/);
        if (m) return Number(m[1]);
      }
    }
  } catch {
    // ss unavailable — treated as "no listener we can identify".
  }
  return null;
}

async function healthzOk(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/api/public/healthz`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { status?: string; db?: string };
    return body.status === "ok" && body.db === "ok";
  } catch {
    return false;
  }
}

async function ensurePreview(
  env: QaEnv,
  runDir: string,
): Promise<{ built: boolean; reused: boolean }> {
  const sha = gitHeadSha();
  const stampPath = path.join(REPO_ROOT, ".output", "qa-stamp.json");
  let stampedSha: string | null = null;
  if (fs.existsSync(stampPath)) {
    try {
      stampedSha = (JSON.parse(fs.readFileSync(stampPath, "utf8")) as { sha?: string }).sha ?? null;
    } catch {
      stampedSha = null;
    }
  }
  if (stampedSha === sha && (await healthzOk(env.baseUrl))) {
    log(`preview: reusing the running build of ${sha.slice(0, 8)} on ${env.baseUrl}`);
    return { built: false, reused: true };
  }
  const existingPid = pidOnPort(env.qaPort);
  if (existingPid !== null) {
    let cwd = "";
    try {
      cwd = fs.readlinkSync(`/proc/${existingPid}/cwd`);
    } catch {
      cwd = "";
    }
    if (cwd !== REPO_ROOT) {
      throw new Error(
        `Port ${env.qaPort} is held by pid ${existingPid} (cwd ${cwd || "unknown"}), which is not this worktree's preview. Refusing to disturb it. Set QUE_QA_PORT to a free port.`,
      );
    }
    log(`preview: stopping stale preview pid ${existingPid}`);
    process.kill(existingPid, "SIGTERM");
    await new Promise((r) => setTimeout(r, 2_000));
  }
  log("preview: building staging bundle for this branch (bun run build:staging)");
  const buildCode = await runToFile("bun", ["run", "build:staging"], {
    cwd: REPO_ROOT,
    env: { ...process.env, QUE_STAGING_ENV_FILE: env.envFile },
    stdoutFile: path.join(runDir, "build.log"),
    stderrFile: path.join(runDir, "build.err.log"),
    timeoutMs: 20 * 60_000,
  });
  if (buildCode !== 0) {
    throw new Error(
      `build:staging failed with exit ${buildCode}; see build.log in the run artifacts`,
    );
  }
  fs.writeFileSync(stampPath, JSON.stringify({ sha, builtAt: new Date().toISOString() }, null, 2));
  log("preview: starting node server on the QA port");
  const serverLog = fs.openSync(path.join(runDir, "preview.log"), "a");
  const child = spawn("node", [".output/server/index.mjs"], {
    cwd: REPO_ROOT,
    env: { ...env.fileEnv, PATH: process.env.PATH, PORT: String(env.qaPort), HOST: "0.0.0.0" },
    detached: true,
    stdio: ["ignore", serverLog, serverLog],
  });
  child.unref();
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await healthzOk(env.baseUrl)) {
      log(`preview: healthy at ${env.baseUrl}`);
      return { built: true, reused: false };
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(
    "Preview did not become healthy within 120s; see preview.log in the run artifacts",
  );
}

interface PwTest {
  title: string;
  status: string;
}

function collectTests(suite: Record<string, unknown>, file: string, out: PwTest[]): void {
  const specs = (suite.specs as Array<Record<string, unknown>>) ?? [];
  for (const spec of specs) {
    const tests = (spec.tests as Array<Record<string, unknown>>) ?? [];
    for (const t of tests) {
      const results = (t.results as Array<Record<string, unknown>>) ?? [];
      const status =
        results.length > 0 ? String(results[results.length - 1].status) : "notExecuted";
      out.push({ title: String(spec.title ?? ""), status });
    }
  }
  const children = (suite.suites as Array<Record<string, unknown>>) ?? [];
  for (const child of children) collectTests(child, file, out);
}

function parsePlaywrightJson(file: string): PwTest[] {
  const raw = fs.readFileSync(file, "utf8");
  const start = raw.indexOf("{");
  if (start < 0) return [];
  const report = JSON.parse(raw.slice(start)) as { suites?: Array<Record<string, unknown>> };
  const out: PwTest[] = [];
  for (const suite of report.suites ?? []) collectTests(suite, file, out);
  return out;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runIdIdx = args.indexOf("--run-id");
  const runId = runIdIdx >= 0 ? args[runIdIdx + 1] : generateRunId();
  const publishEvidence = args.includes("--publish-evidence");
  const env = resolveQaEnv();

  if (args.includes("--dry-run")) {
    assertStagingIdentity(env);
    await probeStagingDatabase(env);
    console.log(
      JSON.stringify(
        { mode: "dry-run", runId, identity: STAGING_IDENTITY_LABEL, plan: planOperations(runId) },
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

  const startedAt = new Date().toISOString();
  const runDir = artifactsDir(runId);
  fs.mkdirSync(runDir, { recursive: true });
  const failures: string[] = [];

  log(`run ${runId}: validating staging identity`);
  assertStagingIdentity(env);
  await probeStagingDatabase(env);

  const preview = await ensurePreview(env, runDir);

  log(`run ${runId}: provisioning fixtures`);
  const { manifest, specEnv } = await provisionRun(env, runId);
  log(
    `run ${runId}: fixtures validated; manifest at tests/.artifacts/phase01/${runId}/manifest.json`,
  );

  const scrub = (text: string): string => {
    let out = text;
    for (const s of [
      specEnv.QUE_E2E_CUSTOMER_BOOKING_TOKEN,
      specEnv.QUE_E2E_DISPOSABLE_STAFF_PASSWORD,
      env.serviceRoleKey,
    ]) {
      if (s) out = out.split(s).join("[redacted]");
    }
    return out;
  };

  const chromium = resolveChromiumExecutable();
  const playwrightArtifacts = path.join(runDir, "playwright");
  fs.mkdirSync(playwrightArtifacts, { recursive: true });
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  delete childEnv.CI;
  Object.assign(childEnv, {
    BASE_URL: env.baseUrl,
    PLAYWRIGHT_CHROMIUM_EXECUTABLE: chromium,
    SUPABASE_URL: env.supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: env.serviceRoleKey,
    ...specEnv,
  });

  const outcomes: SpecOutcome[] = [];
  for (const spec of SPECS) {
    const outFile = path.join(runDir, `results-${path.basename(spec.file, ".spec.ts")}.json`);
    const errFile = `${outFile}.err`;
    const cmdArgs = [
      "playwright",
      "test",
      spec.file,
      "--project=chromium",
      "--workers=1",
      "--retries=0",
      "--reporter=json",
    ];
    log(`spec: ${spec.label} (${spec.file})`);
    // Playwright cleans its outputDir at startup, so each spec gets its
    // own artifacts subdirectory — otherwise a later spec's run would
    // erase an earlier spec's screenshots and failure contexts.
    const specArtifacts = path.join(playwrightArtifacts, path.basename(spec.file, ".spec.ts"));
    fs.mkdirSync(specArtifacts, { recursive: true });
    const code = await runToFile("bunx", cmdArgs, {
      cwd: REPO_ROOT,
      env: { ...childEnv, PLAYWRIGHT_ARTIFACTS_DIR: specArtifacts },
      stdoutFile: outFile,
      stderrFile: errFile,
      timeoutMs: 10 * 60_000,
    });
    let tests: PwTest[] = [];
    try {
      tests = parsePlaywrightJson(outFile);
    } catch {
      tests = [];
    }
    const passed = tests.filter((t) => t.status === "passed").length;
    const skipped = tests.filter((t) => t.status === "skipped").length;
    const failed = tests.length - passed - skipped;
    const outcome: SpecOutcome = {
      file: spec.file,
      label: spec.label,
      command: `bunx playwright test ${spec.file} --project=chromium --workers=1 --retries=0 --reporter=json`,
      exitCode: code,
      tests,
      passed,
      failed,
      skipped,
      notExecuted: tests.length === 0,
    };
    outcomes.push(outcome);
    log(
      `spec: ${spec.label} — ${passed} passed, ${failed} failed, ${skipped} skipped${tests.length === 0 ? ", NOT EXECUTED" : ""}`,
    );
    if (tests.length === 0) failures.push(`${spec.file}: no tests executed`);
    if (skipped > 0) failures.push(`${spec.file}: ${skipped} required test(s) skipped`);
    if (failed > 0) failures.push(`${spec.file}: ${failed} test(s) not passed`);
    if (code !== 0 && failed === 0 && skipped === 0 && tests.length > 0) {
      failures.push(
        `${spec.file}: playwright exited ${code} despite parsed passes (treating as failure)`,
      );
    }
  }

  log("verifying persisted database outcomes");
  let dbChecks: DbCheck[] = [];
  try {
    dbChecks = await verifyRun(env, manifest);
  } catch (err) {
    failures.push(`database verification errored: ${(err as Error).message}`);
  }
  for (const check of dbChecks) {
    log(`db: ${check.ok ? "PASS" : "FAIL"} — ${check.name}`);
    if (!check.ok) failures.push(`db check failed: ${check.name} — ${check.detail}`);
  }

  // Browser evidence captured by the specs themselves (staff self-service
  // screenshots at desktop + mobile, masked by the spec).
  const evidenceDir = path.join(runDir, "browser-evidence");
  fs.mkdirSync(evidenceDir, { recursive: true });
  const copiedShots: string[] = [];
  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/staff-self-service-\d+\.png$/.test(entry.name)) {
        const dest = path.join(evidenceDir, entry.name);
        fs.copyFileSync(p, dest);
        copiedShots.push(dest);
      }
    }
  };
  walk(playwrightArtifacts);

  const verdict = failures.length === 0 ? "PASS" : "FAIL";
  const result = {
    runId,
    commit: gitHeadSha(),
    identity: STAGING_IDENTITY_LABEL,
    baseUrl: env.baseUrl,
    preview,
    startedAt,
    finishedAt: new Date().toISOString(),
    commands: ["bun run test:e2e:phase01", ...outcomes.map((o) => o.command)],
    fixtures: {
      tag: manifest.tag,
      companyId: manifest.companyId,
      bookings: Object.fromEntries(Object.entries(manifest.bookings).map(([k, v]) => [k, v.id])),
      waitlistEntryId: manifest.waitlistEntryId,
      followupTaskId: manifest.followupTaskId,
      releasedSlotId: manifest.releasedSlotId,
      availabilityStaffId: manifest.availabilityStaffId,
      disposableStaffEmail: manifest.disposableStaffEmail,
      rescheduleDay: manifest.rescheduleDay,
    },
    specs: outcomes.map((o) => ({
      file: o.file,
      label: o.label,
      exitCode: o.exitCode,
      passed: o.passed,
      failed: o.failed,
      skipped: o.skipped,
      tests: o.tests,
    })),
    totals: {
      passed: outcomes.reduce((s, o) => s + o.passed, 0),
      failed: outcomes.reduce((s, o) => s + o.failed, 0),
      skipped: outcomes.reduce((s, o) => s + o.skipped, 0),
    },
    dbChecks,
    browserEvidence: copiedShots.map((p) => path.relative(REPO_ROOT, p)),
    failures,
    verdict,
  };
  const resultJson = scrub(JSON.stringify(result, null, 2));
  fs.writeFileSync(path.join(runDir, "result.json"), resultJson, { mode: 0o600 });

  const md: string[] = [
    `# Phase 01 staging acceptance — run ${runId}`,
    "",
    `- Verdict: **${verdict}**`,
    `- Commit: \`${result.commit}\``,
    `- Environment: ${STAGING_IDENTITY_LABEL}`,
    `- App under test: ${env.baseUrl} (branch build:staging preview, built=${preview.built}, reused=${preview.reused})`,
    `- Fixture tag: ${manifest.tag}`,
    `- Reschedule day (via product RPC): ${manifest.rescheduleDay}`,
    "",
    "## Commands",
    "",
    ...result.commands.map((c) => `- \`${c}\``),
    "",
    "## Spec results",
    "",
    "| Spec | Passed | Failed | Skipped |",
    "|---|---|---|---|",
    ...outcomes.map((o) => `| ${o.file} | ${o.passed} | ${o.failed} | ${o.skipped} |`),
    "",
    `Totals: ${result.totals.passed} passed, ${result.totals.failed} failed, ${result.totals.skipped} skipped.`,
    "",
    "## Database readback",
    "",
    ...dbChecks.map((c) => `- ${c.ok ? "PASS" : "FAIL"} — ${c.name}: ${c.detail}`),
    "",
    "## Browser evidence (captured by the specs)",
    "",
    ...(copiedShots.length
      ? copiedShots.map((p) => `- ${path.relative(REPO_ROOT, p)}`)
      : ["- (the staff spec did not produce screenshots this run)"]),
    "",
    ...(failures.length ? ["## Failures", "", ...failures.map((f) => `- ${f}`), ""] : []),
    "Fixture history is retained on staging, tagged with the run ID (governed and append-only records are never deleted by this tooling; see the runbook).",
    "",
  ];
  const reportMd = scrub(md.join("\n"));
  fs.writeFileSync(path.join(runDir, "report.md"), reportMd, { mode: 0o600 });

  if (publishEvidence) {
    const dest = path.join(REPO_ROOT, "docs", "evidence", "qa-phase01", runId);
    fs.mkdirSync(dest, { recursive: true });
    fs.writeFileSync(path.join(dest, "result.json"), resultJson);
    fs.writeFileSync(path.join(dest, "report.md"), reportMd);
    for (const shot of copiedShots) {
      fs.copyFileSync(shot, path.join(dest, path.basename(shot)));
    }
    log(`evidence published to docs/evidence/qa-phase01/${runId}/`);
  }

  log(
    `run ${runId}: ${verdict} — ${result.totals.passed} passed, ${result.totals.failed} failed, ${result.totals.skipped} skipped; report at tests/.artifacts/phase01/${runId}/report.md`,
  );
  if (verdict !== "PASS") process.exit(1);
}

main().catch((err: Error) => {
  console.error(`[phase01] FAILED — ${err.message}`);
  process.exit(1);
});

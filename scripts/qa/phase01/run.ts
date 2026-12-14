/**
 * Phase 01 acceptance runner — the single entry point behind
 * `bun run test:e2e:phase01`.
 *
 * Staging was removed 2026-12-05; this runner now proves the six
 * Phase 01 browser workflows against a disposable, loopback-only
 * Supabase + app stack built from this checkout (disposable.ts).
 *
 * Pipeline (fail-closed at every stage):
 *   1. ensure the disposable stack (start it, reuse a kept stack, or
 *      validate an externally supplied one) and prove its identity;
 *   2. provision a fresh, uniquely tagged fixture run on its own
 *      isolated tenant and read back every record;
 *   3. run the six Phase 01 specs serially (workers=1, retries=0)
 *      in the dedicated `phase01` Playwright project;
 *   4. reject the run if any required test is skipped, failed, timed
 *      out or not executed — ad hoc spec skips stay legal outside
 *      this command, never inside it;
 *   5. verify the persisted database outcomes (verify.ts);
 *   6. write a sanitized machine-readable result + human report;
 *   7. stop a stack this process started (unless --keep-stack).
 *
 * Secrets (management token, disposable password, service-role key)
 * are held in memory only, passed to the Playwright child via its
 * environment, and scrubbed from any text artifact before writing.
 *
 * Modes: --dry-run (stack identity + plan only; starts and stops a
 * disposable stack when none is supplied), --verify-only --run-id
 * <id> (needs the stack that provisioned the run: --keep-stack or
 * QUE_QA_ENV_FILE), --run-id <id> (default: fresh generated ID),
 * --publish-evidence, --keep-stack, --stop-stack.
 */
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { ensureDisposableStack, stopDisposableStack, type DisposableStack } from "./disposable";
import { DISPOSABLE_IDENTITY_LABEL, scrubSecrets } from "./env";
import {
  REPO_ROOT,
  artifactsDir,
  generateRunId,
  planOperations,
  provisionRun,
  verifyExistingRun,
} from "./provision";
import { verifyRun, type DbCheck } from "./verify";

const SPECS: Array<{ file: string; label: string }> = [
  { file: "tests/e2e/operator-booking-lifecycle.spec.ts", label: "operator booking lifecycle" },
  { file: "tests/e2e/staff-self-service.spec.ts", label: "staff self-service" },
  { file: "tests/e2e/customer-booking-lifecycle.spec.ts", label: "customer booking lifecycle" },
  { file: "tests/e2e/recovery-waitlist.spec.ts", label: "recovery + waitlist" },
  { file: "tests/e2e/team-access.spec.ts", label: "team access" },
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
      `Chromium executable for Playwright revision ${chromium.revision} not found under ${base}. ` +
        "Install it (bunx playwright install chromium) or set PLAYWRIGHT_CHROMIUM_EXECUTABLE.",
    );
  }
  return candidate;
}

interface PwTest {
  title: string;
  status: string;
  file: string;
}

function collectTests(suite: Record<string, unknown>, out: PwTest[]): void {
  const specs = (suite.specs as Array<Record<string, unknown>>) ?? [];
  for (const spec of specs) {
    const tests = (spec.tests as Array<Record<string, unknown>>) ?? [];
    for (const t of tests) {
      const results = (t.results as Array<Record<string, unknown>>) ?? [];
      const status =
        results.length > 0 ? String(results[results.length - 1].status) : "notExecuted";
      out.push({
        title: String(spec.title ?? ""),
        status,
        file: String(spec.file ?? suite.file ?? ""),
      });
    }
  }
  const children = (suite.suites as Array<Record<string, unknown>>) ?? [];
  for (const child of children) collectTests(child, out);
}

function parsePlaywrightJson(file: string): PwTest[] {
  const raw = fs.readFileSync(file, "utf8");
  const start = raw.indexOf("{");
  if (start < 0) return [];
  const report = JSON.parse(raw.slice(start)) as { suites?: Array<Record<string, unknown>> };
  const out: PwTest[] = [];
  for (const suite of report.suites ?? []) collectTests(suite, out);
  return out;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runIdIdx = args.indexOf("--run-id");
  const runId = runIdIdx >= 0 ? args[runIdIdx + 1] : generateRunId();
  const publishEvidence = args.includes("--publish-evidence");
  const keepStack = args.includes("--keep-stack");

  if (args.includes("--stop-stack")) {
    await stopDisposableStack(log);
    log("disposable stack stopped");
    return;
  }

  let stack: DisposableStack | null = null;
  try {
    stack = await ensureDisposableStack({ log, keepStack });
    const env = stack.env;

    if (args.includes("--dry-run")) {
      console.log(
        JSON.stringify(
          {
            mode: "dry-run",
            runId,
            identity: DISPOSABLE_IDENTITY_LABEL,
            baseUrl: env.baseUrl,
            supabaseUrl: env.supabaseUrl,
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

    const startedAt = new Date().toISOString();
    const runDir = artifactsDir(runId);
    fs.mkdirSync(runDir, { recursive: true });
    const failures: string[] = [];

    log(`run ${runId}: provisioning fixtures on the disposable stack`);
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
        env.fileEnv.NOTIFICATIONS_CRON_SECRET,
        env.fileEnv.INTEGRATION_SECRET_KEY,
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
      SUPABASE_PUBLISHABLE_KEY: env.publishableKey,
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
        "--project=phase01",
        "--workers=1",
        "--retries=0",
        "--reporter=json",
      ];
      log(`spec: ${spec.label} (${spec.file})`);
      // Playwright cleans its outputDir at startup, so each spec gets
      // its own artifacts subdirectory — otherwise a later spec's run
      // would erase an earlier spec's screenshots/failure contexts.
      const specArtifacts = path.join(playwrightArtifacts, path.basename(spec.file, ".spec.ts"));
      fs.mkdirSync(specArtifacts, { recursive: true });
      const code = await runToFile("bunx", cmdArgs, {
        cwd: REPO_ROOT,
        env: { ...childEnv, PLAYWRIGHT_ARTIFACTS_DIR: specArtifacts },
        stdoutFile: outFile,
        stderrFile: errFile,
        timeoutMs: 10 * 60_000,
      });
      let allTests: PwTest[] = [];
      try {
        allTests = parsePlaywrightJson(outFile);
      } catch {
        allTests = [];
      }
      // The phase01 project depends on the auth setup project; its
      // persona sign-ins are prerequisites, not acceptance tests.
      // Count only this spec's tests, but a failed/skipped setup
      // still fails the run.
      const specBase = path.basename(spec.file);
      const tests = allTests.filter((t) => path.basename(t.file) === specBase);
      const setupTests = allTests.filter((t) => path.basename(t.file) !== specBase);
      const setupBad = setupTests.filter((t) => t.status !== "passed");
      const passed = tests.filter((t) => t.status === "passed").length;
      const skipped = tests.filter((t) => t.status === "skipped").length;
      const failed = tests.length - passed - skipped;
      const outcome: SpecOutcome = {
        file: spec.file,
        label: spec.label,
        command: `bunx playwright test ${spec.file} --project=phase01 --workers=1 --retries=0 --reporter=json`,
        exitCode: code,
        tests: tests.map(({ title, status }) => ({ title, status })),
        passed,
        failed,
        skipped,
        notExecuted: tests.length === 0,
      };
      outcomes.push(outcome);
      log(
        `spec: ${spec.label} — ${passed} passed, ${failed} failed, ${skipped} skipped` +
          `${tests.length === 0 ? ", NOT EXECUTED" : ""}` +
          `${setupTests.length ? ` (setup ${setupTests.length - setupBad.length}/${setupTests.length} passed)` : ""}`,
      );
      if (tests.length === 0) failures.push(`${spec.file}: no tests executed`);
      if (skipped > 0) failures.push(`${spec.file}: ${skipped} required test(s) skipped`);
      if (failed > 0) failures.push(`${spec.file}: ${failed} test(s) not passed`);
      if (setupBad.length > 0) {
        failures.push(
          `${spec.file}: auth setup did not pass (${setupBad.map((t) => `${t.title}: ${t.status}`).join("; ")})`,
        );
      }
      if (
        code !== 0 &&
        failed === 0 &&
        skipped === 0 &&
        tests.length > 0 &&
        setupBad.length === 0
      ) {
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

    // Browser evidence captured by the specs themselves (staff
    // self-service screenshots at desktop + mobile, masked by spec).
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
      identity: DISPOSABLE_IDENTITY_LABEL,
      baseUrl: env.baseUrl,
      supabaseUrl: env.supabaseUrl,
      stack: { owned: stack.owned, reused: stack.reused, kept: keepStack },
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
        notExecuted: o.notExecuted,
        tests: o.tests,
      })),
      totals: {
        passed: outcomes.reduce((s, o) => s + o.passed, 0),
        failed: outcomes.reduce((s, o) => s + o.failed, 0),
        skipped: outcomes.reduce((s, o) => s + o.skipped, 0),
        notExecuted: outcomes.filter((o) => o.notExecuted).length,
      },
      dbChecks,
      browserEvidence: copiedShots.map((p) => path.relative(REPO_ROOT, p)),
      failures,
      verdict,
    };
    const resultJson = scrub(JSON.stringify(result, null, 2));
    fs.writeFileSync(path.join(runDir, "result.json"), resultJson, { mode: 0o600 });

    const md: string[] = [
      `# Phase 01 disposable acceptance — run ${runId}`,
      "",
      `- Verdict: **${verdict}**`,
      `- Commit: \`${result.commit}\``,
      `- Environment: ${DISPOSABLE_IDENTITY_LABEL}`,
      `- App under test: ${env.baseUrl} (Supabase API ${env.supabaseUrl}; stack owned=${stack.owned}, reused=${stack.reused}, kept=${keepStack})`,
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
      `Totals: ${result.totals.passed} passed, ${result.totals.failed} failed, ${result.totals.skipped} skipped, ${result.totals.notExecuted} spec(s) not executed.`,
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
      keepStack
        ? "Fixture history is retained in the kept disposable stack, tagged with the run ID; stop the stack with `bun scripts/qa/phase01/run.ts --stop-stack` to discard it."
        : "The disposable stack was stopped after the run; fixture history was discarded with it. Sanitized evidence above is the retained record.",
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
      `run ${runId}: ${verdict} — ${result.totals.passed} passed, ${result.totals.failed} failed, ` +
        `${result.totals.skipped} skipped; report at tests/.artifacts/phase01/${runId}/report.md`,
    );
    if (verdict !== "PASS") process.exitCode = 1;
  } finally {
    if (stack) await stack.cleanup();
  }
}

main().catch((err: Error) => {
  console.error(`[phase01] FAILED (${err.name}) — see tests/.artifacts/phase01 for details`);
  process.exit(1);
});

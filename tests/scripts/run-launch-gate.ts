/**
 * Production launch gate — Phase 31 checks for the QUE platform.
 *
 * Usage:
 *   bun run tests/scripts/run-launch-gate.ts
 *   node --experimental-strip-types tests/scripts/run-launch-gate.ts
 *
 * Exit codes:
 *   0 — all REQUIRED gates executed and passed.
 *   1 — at least one REQUIRED gate failed, was skipped, or was blocked,
 *       or the evidence itself is invalid (missing/duplicate/unknown
 *       results, contradictory results, or an unresolvable commit).
 *   2 — the runner crashed (e.g. a test harness failed to run at all).
 *
 * The verdict is evaluated by the pure, independently tested evaluator
 * in ./launch-gate-evaluator.ts. Every result carries exactly one
 * status (passed / failed / skipped / blocked); skipped results never
 * count as passes; missing, duplicate, unknown, and contradictory
 * results fail the verdict. The artifact records the exact commit:
 * GIT_COMMIT when set (CI), otherwise `git rev-parse HEAD`. If the
 * commit cannot be determined, no release evidence is claimed — the
 * run writes a FAIL verdict naming the failure and exits 1.
 *
 * Hardening suites run PER GATE so a failure is attributed to the
 * suite that actually failed. A gate whose test file does not exist
 * is reported blocked, not failed: nothing was executed, and a
 * failure would claim a suite ran and failed. The smoke check runs
 * the live smoke script against a running app; there is no
 * route-tree fallback — a compiled route tree proves nothing about
 * a live server.
 *
 * NOTE: skipped gates are recorded honestly. "Skipped" means the check
 * did not run; it is never a pass. Presence checks (a file exists, a
 * string appears in a spec) are recorded as skipped with the reason
 * "exists; not validated" until the check is implemented for real.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";

import {
  evaluateVerdict,
  isGateApplicable,
  summarisePlaywrightReport,
} from "./launch-gate-evaluator.ts";
import type { LaunchGateResult, ReleaseProfile } from "./launch-gate-evaluator.ts";

type LaunchGateCategory = "hardening" | "e2e" | "visual" | "dr" | "compliance" | "infrastructure";

type LaunchGateId =
  | "mcp-server"
  | "hardening-gate-suite"
  | "tenant-isolation"
  | "authorization-gates"
  | "security-headers"
  | "auth-security"
  | "api-protection"
  | "secrets-hygiene"
  | "compliance-legal"
  | "reliability-resilience"
  | "observability-tracing"
  | "disaster-recovery"
  | "performance"
  | "accessibility"
  | "content-quality"
  | "security-operations"
  | "failure-matrices"
  | "formal-spec"
  | "e2e-public-pages"
  | "e2e-dashboard-personas"
  | "e2e-cross-tenant"
  | "e2e-webhook-ssrf"
  | "visual-390"
  | "visual-430"
  | "visual-768"
  | "visual-1024"
  | "visual-1440"
  | "dr-drill-30d"
  | "dr-rpo"
  | "dr-wal-gap"
  | "compliance-evidence-pack"
  | "security-page-claims"
  | "erasure-tier1-pii"
  | "smoke-test"
  | "observability-baseline"
  | "typescript-clean"
  | "no-secret-scan-findings";

interface LaunchGate {
  id: LaunchGateId;
  category: LaunchGateCategory;
  required: boolean;
  description: string;
}

const CONTRACT_VERSION = "32.0.0";

const LAUNCH_GATES: LaunchGate[] = [
  {
    id: "mcp-server",
    category: "hardening",
    required: true,
    description: "MCP server tests (tools, auth, rate limits)",
  },
  {
    id: "hardening-gate-suite",
    category: "hardening",
    required: true,
    description: "Composed hardening gate",
  },
  {
    id: "tenant-isolation",
    category: "hardening",
    required: true,
    description: "Tenant isolation invariants",
  },
  {
    id: "authorization-gates",
    category: "hardening",
    required: true,
    description: "Authorization gates",
  },
  {
    id: "security-headers",
    category: "hardening",
    required: true,
    description: "Security headers (CSP, HSTS, XFO)",
  },
  {
    id: "auth-security",
    category: "hardening",
    required: true,
    description: "Auth security (sessions, reset, lockout)",
  },
  {
    id: "api-protection",
    category: "hardening",
    required: true,
    description: "API protection (CSRF, rate limits)",
  },
  {
    id: "secrets-hygiene",
    category: "hardening",
    required: true,
    description: "Secrets hygiene (no hard-coded keys)",
  },
  {
    id: "compliance-legal",
    category: "hardening",
    required: true,
    description: "Compliance + legal surfaces",
  },
  {
    id: "reliability-resilience",
    category: "hardening",
    required: true,
    description: "Reliability + resilience",
  },
  {
    id: "observability-tracing",
    category: "hardening",
    required: true,
    description: "Observability + tracing",
  },
  {
    id: "disaster-recovery",
    category: "hardening",
    required: true,
    description: "Disaster recovery invariants",
  },
  { id: "performance", category: "hardening", required: true, description: "Performance budgets" },
  {
    id: "accessibility",
    category: "hardening",
    required: true,
    description: "Accessibility gates",
  },
  {
    id: "content-quality",
    category: "hardening",
    required: true,
    description: "Content quality gates",
  },
  {
    id: "security-operations",
    category: "hardening",
    required: true,
    description: "Security operations (review lanes)",
  },
  {
    id: "failure-matrices",
    category: "hardening",
    required: true,
    description: "Failure-mode matrices",
  },
  {
    id: "formal-spec",
    category: "hardening",
    required: true,
    description: "Formal spec (TLA+ booking admission + naive negative control)",
  },
  { id: "e2e-public-pages", category: "e2e", required: true, description: "E2E public pages" },
  {
    id: "e2e-dashboard-personas",
    category: "e2e",
    required: true,
    description: "E2E dashboard personas",
  },
  {
    id: "e2e-cross-tenant",
    category: "e2e",
    required: true,
    description: "E2E cross-tenant denial",
  },
  {
    id: "e2e-webhook-ssrf",
    category: "e2e",
    required: true,
    description: "E2E webhook SSRF guard",
  },
  {
    id: "visual-390",
    category: "visual",
    required: true,
    description: "Visual regression at 390px",
  },
  {
    id: "visual-430",
    category: "visual",
    required: true,
    description: "Visual regression at 430px",
  },
  {
    id: "visual-768",
    category: "visual",
    required: true,
    description: "Visual regression at 768px",
  },
  {
    id: "visual-1024",
    category: "visual",
    required: true,
    description: "Visual regression at 1024px",
  },
  {
    id: "visual-1440",
    category: "visual",
    required: true,
    description: "Visual regression at 1440px",
  },
  {
    id: "dr-drill-30d",
    category: "dr",
    required: true,
    description: "DR drill within the last 30 days",
  },
  { id: "dr-rpo", category: "dr", required: true, description: "DR RPO evidence" },
  { id: "dr-wal-gap", category: "dr", required: true, description: "DR WAL gap evidence" },
  {
    id: "compliance-evidence-pack",
    category: "compliance",
    required: true,
    description: "Compliance evidence pack exists",
  },
  {
    id: "security-page-claims",
    category: "compliance",
    required: true,
    description: "Security page claims match evidence",
  },
  {
    id: "erasure-tier1-pii",
    category: "compliance",
    required: true,
    description: "Tier-1 PII erasure evidence",
  },
  {
    id: "smoke-test",
    category: "infrastructure",
    required: true,
    description: "Live smoke test against a running app",
  },
  {
    id: "observability-baseline",
    category: "infrastructure",
    required: true,
    description: "Observability baseline",
  },
  {
    id: "typescript-clean",
    category: "infrastructure",
    required: true,
    description: "TypeScript clean",
  },
  {
    id: "no-secret-scan-findings",
    category: "infrastructure",
    required: false,
    description: "Secret scan findings",
  },
];

const GATE_TEST_FILES: Record<string, string[]> = {
  // Section 4 mappings: each file's tests were verified by reading
  // their describe blocks to assert the gate's concern. Gates with
  // no covering suite live in BLOCKED_GATE_REASONS, not here.
  "tenant-isolation": [
    "tests/unit/custom-domains-isolation.test.ts",
    "tests/unit/domain-isolation-server.test.ts",
  ],
  "api-protection": ["tests/unit/csrf.server.test.ts", "tests/unit/api-v1.test.ts"],
  "reliability-resilience": ["tests/unit/integration-hardening.test.ts"],
  "observability-tracing": ["tests/unit/observability-stack.test.ts"],
  "disaster-recovery": ["tests/unit/disaster-recovery.test.ts"],
  performance: [
    "tests/unit/measured-performance.test.ts",
    "tests/unit/builder-performance-budget.test.ts",
  ],
  accessibility: [
    "tests/unit/accessibility-trust.test.ts",
    "tests/unit/builder-keyboard-accessibility.test.ts",
  ],
  "content-quality": [
    "tests/unit/frozen-content-claims.test.ts",
    "tests/unit/mvp-content-contracts.test.ts",
    "tests/unit/phase-10-content-contract.test.ts",
  ],
  "security-operations": ["tests/unit/security-ops.test.ts", "tests/unit/security-events.test.ts"],
  "failure-matrices": ["tests/unit/failure-matrices.test.ts"],
  // WS30 (remediation R5): suites built for the three hardening gates
  // that were blocked for having no covering suite. Each mapping
  // composes the pre-existing files that already prove part of the
  // gate with the WS30 suite that fills its named gaps.
  "authorization-gates": [
    "tests/unit/authorization-gates.test.ts",
    "tests/unit/company-access.test.ts",
    "tests/unit/content-authority.test.ts",
    "tests/unit/reschedule-offered-slots.test.ts",
  ],
  "auth-security": [
    "tests/unit/auth-security.test.ts",
    "tests/unit/auth-rate-limit.test.ts",
    "tests/unit/auth-depth.test.ts",
  ],
  "compliance-legal": [
    "tests/unit/compliance-legal.test.ts",
    "tests/unit/frozen-content-claims.test.ts",
  ],
};

// Section 4, disposition C: required gates with no covering suite.
// The reason names the blocker; the gate stays required and blocked
// until a suite exists. Never silently remap these to an unrelated
// file to force a pass.
const BLOCKED_GATE_REASONS: Record<string, string> = {};

const MCP_TEST_FILES = ["apps/mcp-server/src/__tests__/mcp.test.ts"];

function log(kind: string, message: string): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), kind, message }));
}

function makeResult(
  id: LaunchGateId,
  status: LaunchGateResult["status"],
  reason: string,
  durationMs: number,
): LaunchGateResult {
  return { id, status, reason, durationMs };
}

function captureTail(err: unknown): string {
  const e = err as { stdout?: unknown; stderr?: unknown };
  const combined = [
    typeof e.stdout === "string" ? e.stdout : "",
    typeof e.stderr === "string" ? e.stderr : "",
  ]
    .join("\n")
    .trim();
  const tail = combined.length > 500 ? `…${combined.slice(-500)}` : combined;
  return tail === "" ? "(no output captured)" : tail;
}

function runVitest(
  files: string[],
  root: string,
  timeoutMs = 120_000,
): { passed: boolean; durationMs: number; tail: string } {
  const start = Date.now();
  try {
    const stdout = execSync(`npx vitest run ${files.join(" ")} --reporter=json`, {
      cwd: root,
      encoding: "utf8",
      timeout: timeoutMs,
      stdio: ["pipe", "pipe", "pipe"],
    });
    // Vitest's JSON reporter schema (verified against vitest 4.1.12):
    // a gate passes only when the run succeeded, at least one test ran,
    // and nothing failed, stayed pending, or was left as a todo — a
    // skipped or empty suite never counts as a pass.
    const stats = JSON.parse(stdout) as {
      numTotalTests?: number;
      numFailedTests?: number;
      numPendingTests?: number;
      numTodoTests?: number;
      success?: boolean;
    };
    const passed =
      stats.success === true &&
      (stats.numTotalTests ?? 0) > 0 &&
      (stats.numFailedTests ?? 1) === 0 &&
      (stats.numPendingTests ?? 0) === 0 &&
      (stats.numTodoTests ?? 0) === 0;
    return {
      passed,
      durationMs: Date.now() - start,
      tail: passed
        ? ""
        : `Vitest ran ${stats.numTotalTests ?? 0} tests: ${stats.numFailedTests ?? 0} failed, ${stats.numPendingTests ?? 0} pending, ${stats.numTodoTests ?? 0} todo.`,
    };
  } catch (err) {
    return { passed: false, durationMs: Date.now() - start, tail: captureTail(err) };
  }
}

/**
 * Target-identity probe for the live gates (WS29 hardening).
 *
 * The WS22 run graded a foreign service: with BASE_URL unset the runner
 * defaulted to http://localhost:8080, which on this host is a docker-proxy
 * fronting a Supabase-stack service that 200s every path — the browser
 * gates "failed" against an app that was never QUE, and the smoke gate
 * "passed" 23/23 against it. A responder is therefore never enough: the
 * target must identify as a healthy QUE app via the healthz contract the
 * product itself asserts (tests/e2e/cross-tenant.spec.ts: status "ok",
 * db "ok"). Anything else is BLOCKED (an environment/target problem),
 * never FAILED (a product verdict).
 */
function probeQueTarget(baseUrl: string): { ok: boolean; detail: string } {
  let out: string;
  try {
    out = execSync(`curl -s -w "\n%{http_code}" --max-time 10 "${baseUrl}/api/public/healthz"`, {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch {
    return { ok: false, detail: `no response from ${baseUrl}/api/public/healthz` };
  }
  const nl = out.lastIndexOf("\n");
  const body = nl >= 0 ? out.slice(0, nl) : "";
  const code = (nl >= 0 ? out.slice(nl + 1) : "").trim();
  if (code !== "200") {
    return { ok: false, detail: `healthz at ${baseUrl} returned HTTP ${code || "?"}` };
  }
  try {
    const parsed = JSON.parse(body) as { status?: unknown; db?: unknown };
    if (parsed.status === "ok" && parsed.db === "ok") {
      return { ok: true, detail: "" };
    }
    return {
      ok: false,
      detail: `healthz at ${baseUrl} did not return the QUE shape {status:"ok",db:"ok"}`,
    };
  } catch {
    return { ok: false, detail: `healthz at ${baseUrl} did not return JSON` };
  }
}

const NO_TARGET_REASON =
  "No explicit target: BASE_URL (or SMOKE_BASE_URL) is not set. Live gates require an explicit QUE app target and never guess one — a guessed default previously graded a foreign service on this host (WS22/WS29).";

function readLogTail(outPath: string, errPath: string): string {
  const read = (p: string): string => {
    try {
      return fs.readFileSync(p, "utf8");
    } catch {
      return "";
    }
  };
  const combined = [read(outPath), read(errPath)].join("\n").trim();
  return combined.length > 500 ? `…${combined.slice(-500)}` : combined;
}

function runPlaywright(
  args: string[],
  root: string,
  timeoutMs = 300_000,
): { passed: boolean; durationMs: number; tail: string } {
  const start = Date.now();
  // Stream the child's output to per-run log files instead of buffering it
  // through execSync pipes. The JSON reporter emits its report only when
  // the run ends, so a child killed at the timeout (or stopped by the pipe
  // buffer limit) left the captured output empty and the gate could only
  // report "(no output captured)" — the intermittent visual-gate symptom.
  // With file-backed stdio, whatever the child produced before it died
  // survives on disk and the failure tail is real evidence.
  const logDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "que-launch-gate-pw-"));
  const outPath = path.join(logDirectory, "stdout.log");
  const errPath = path.join(logDirectory, "stderr.log");
  try {
    const outFd = fs.openSync(outPath, "wx", 0o600);
    let errFd: number | undefined;
    let status: number | null = null;
    let timedOut = false;
    let spawnError: Error | null = null;
    try {
      errFd = fs.openSync(errPath, "wx", 0o600);
      const result = spawnSync("npx", ["playwright", "test", ...args, "--reporter=json"], {
        cwd: root,
        timeout: timeoutMs,
        stdio: ["ignore", outFd, errFd],
      });
      status = result.status;
      timedOut = (result.error as { code?: string } | undefined)?.code === "ETIMEDOUT";
      if (result.error && !timedOut) spawnError = result.error;
    } finally {
      fs.closeSync(outFd);
      if (errFd !== undefined) fs.closeSync(errFd);
    }
    if (status === 0 && !timedOut && !spawnError) {
      return { passed: true, durationMs: Date.now() - start, tail: "" };
    }
    // The failure output is the full JSON report: summarise it (counts +
    // the names of every unexpected spec) instead of tailing it — the
    // last 500 chars are the closing stats and a passing suite, which is
    // how a gate could report "1 of 48 failed" without naming the test.
    // Non-JSON output (timeout/kill) falls back to the streamed log tail.
    let stdoutText = "";
    try {
      stdoutText = fs.readFileSync(outPath, "utf8");
    } catch {
      stdoutText = "";
    }
    const summary = stdoutText ? summarisePlaywrightReport(stdoutText) : null;
    const tail = summary ?? readLogTail(outPath, errPath);
    return {
      passed: false,
      durationMs: Date.now() - start,
      tail: timedOut
        ? `Playwright timed out after ${timeoutMs} ms and was killed. Last output: ${
            tail === "" ? "(no output captured)" : tail
          }`
        : tail === ""
          ? "(no output captured)"
          : tail,
    };
  } finally {
    fs.rmSync(logDirectory, { force: true, recursive: true });
  }
}

/**
 * Run one suite gate. A missing test file is blocked, not failed:
 * the gate's verification artifact does not exist, so nothing was
 * executed. Required blocked gates still block the verdict.
 */
function runSuiteGate(
  gateId: LaunchGateId,
  files: string[],
  root: string,
  timeoutMs: number,
  passReason: string,
  failPrefix: string,
): LaunchGateResult {
  const missing = files.filter((f) => !fs.existsSync(path.join(root, f)));
  if (missing.length > 0) {
    return makeResult(gateId, "blocked", `Test file not found: ${missing.join(", ")}`, 0);
  }
  const run = runVitest(files, root, timeoutMs);
  return makeResult(
    gateId,
    run.passed ? "passed" : "failed",
    run.passed ? passReason : `${failPrefix}: ${run.tail}`,
    run.durationMs,
  );
}

/**
 * Run each hardening suite separately so a failure is attributed to
 * the suite that actually failed. A single batched run attributed to
 * every mapped gate hides which suite failed and fabricates per-gate
 * timings — and silently passes gates whose test files do not exist.
 */
function checkHardeningGates(root: string): LaunchGateResult[] {
  const results: LaunchGateResult[] = [];
  for (const [gateId, files] of Object.entries(GATE_TEST_FILES)) {
    results.push(
      runSuiteGate(
        gateId as LaunchGateId,
        files,
        root,
        120_000,
        `Suite passed (${files.join(", ")})`,
        "Suite failed",
      ),
    );
  }
  for (const [gateId, reason] of Object.entries(BLOCKED_GATE_REASONS)) {
    results.push(makeResult(gateId as LaunchGateId, "blocked", reason, 0));
  }
  results.push(
    runSuiteGate(
      "hardening-gate-suite",
      ["tests/hardening-gate.test.ts"],
      root,
      60_000,
      "Composed gate passed",
      "Composed gate failed",
    ),
  );
  results.push(
    runSuiteGate(
      "mcp-server",
      MCP_TEST_FILES,
      root,
      60_000,
      "MCP tests passed",
      "MCP tests failed",
    ),
  );
  return results;
}

const EVIDENCE_PACK_SECTIONS = [
  "## Commit",
  "## Environment",
  "## Install",
  "## Unit tests",
  "## TypeScript",
  "## Lint",
  "## Production build",
  "## Formal specification",
  "## Property-based tests",
  "## Database tests",
  "## Browser tests",
  "## Launch gate",
  "## Staging verification",
  "## Known limitations",
  "## Artifacts",
];

function checkComplianceEvidencePack(root: string): LaunchGateResult {
  const packPath = path.join(root, "docs", "evidence", "compliance-evidence-pack.md");
  if (!fs.existsSync(packPath)) {
    return makeResult(
      "compliance-evidence-pack",
      "blocked",
      "Evidence pack not generated; section 8 deliverable",
      0,
    );
  }
  const content = fs.readFileSync(packPath, "utf8");
  const missing = EVIDENCE_PACK_SECTIONS.filter((h) => !content.includes(h));
  if (missing.length > 0) {
    return makeResult(
      "compliance-evidence-pack",
      "failed",
      `Evidence pack is missing required sections: ${missing.join(", ")}`,
      0,
    );
  }
  if (!/[0-9a-f]{40}/.test(content)) {
    return makeResult(
      "compliance-evidence-pack",
      "failed",
      "Evidence pack names no 40-hex commit SHA",
      0,
    );
  }
  return makeResult(
    "compliance-evidence-pack",
    "passed",
    "Evidence pack contains all required sections and names a commit SHA",
    0,
  );
}

function checkSecurityPageClaims(root: string): LaunchGateResult {
  const auditPath = path.join(root, "docs", "evidence", "security-claims-audit.md");
  if (!fs.existsSync(auditPath)) {
    return makeResult(
      "security-page-claims",
      "blocked",
      "Security-claims audit file not found; claims have not been audited",
      0,
    );
  }
  const lines = fs.readFileSync(auditPath, "utf8").split("\n");
  const verdicts: { id: string; verdict: string }[] = [];
  for (const line of lines) {
    const m = /^-\s*\[([A-Z0-9-]+)\]\s+(PASS|CONTRADICTED|UNVERIFIED)\b/.exec(line);
    if (m) verdicts.push({ id: m[1], verdict: m[2] });
  }
  if (verdicts.length === 0) {
    return makeResult(
      "security-page-claims",
      "blocked",
      "Security-claims audit file contains no claim verdicts",
      0,
    );
  }
  const bad = verdicts.filter((v) => v.verdict !== "PASS");
  if (bad.length > 0) {
    return makeResult(
      "security-page-claims",
      "failed",
      `${bad.length}/${verdicts.length} audited claims do not match evidence: ${bad
        .map((v) => `${v.id} (${v.verdict})`)
        .join(", ")}`,
      0,
    );
  }
  return makeResult(
    "security-page-claims",
    "passed",
    `All ${verdicts.length} audited security-page claims match evidence`,
    0,
  );
}

function checkErasureTier1Pii(root: string): LaunchGateResult {
  return runSuiteGate(
    "erasure-tier1-pii",
    ["tests/unit/compliance-erasure.test.ts"],
    root,
    120_000,
    "Tier-1 erasure engine suite passed",
    "Tier-1 erasure engine suite failed",
  );
}

function checkTypeScriptClean(root: string): LaunchGateResult {
  const start = Date.now();
  const scriptPath = path.join(root, "scripts", "check-tsc-baseline.sh");
  if (!fs.existsSync(scriptPath)) {
    return makeResult(
      "typescript-clean",
      "blocked",
      "Baseline check script not found; TypeScript diagnostics cannot be verified",
      0,
    );
  }
  try {
    execSync("bash scripts/check-tsc-baseline.sh", {
      cwd: root,
      encoding: "utf8",
      timeout: 300_000,
      stdio: ["pipe", "pipe", "pipe"],
    });
    return makeResult(
      "typescript-clean",
      "passed",
      "No new TypeScript error sites vs the committed baseline (diagnostics preserved in tests/.artifacts/tsc-diagnostics.log)",
      Date.now() - start,
    );
  } catch (err) {
    const e = err as { status?: unknown };
    if (e.status === 2) {
      return makeResult(
        "typescript-clean",
        "blocked",
        `Baseline check could not verify: ${captureTail(err)}`,
        Date.now() - start,
      );
    }
    return makeResult(
      "typescript-clean",
      "failed",
      `TypeScript baseline check failed: ${captureTail(err)}`,
      Date.now() - start,
    );
  }
}

function runGitleaks(
  root: string,
  reportName: string,
): { status: "passed" | "failed" | "blocked"; reason: string } {
  try {
    execSync("command -v gitleaks", {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch {
    return {
      status: "blocked",
      reason: "gitleaks is not installed; install it to execute the secret scan",
    };
  }
  const reportPath = path.join("tests", ".artifacts", reportName);
  try {
    execSync(
      `gitleaks detect --no-banner --redact --report-format json --report-path "${reportPath}"`,
      {
        cwd: root,
        encoding: "utf8",
        timeout: 300_000,
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    return { status: "passed", reason: "gitleaks reported no findings" };
  } catch (err) {
    const e = err as { status?: unknown };
    if (e.status === 1) {
      try {
        const report = JSON.parse(
          fs.readFileSync(path.join(root, reportPath), "utf8"),
        ) as unknown[];
        return {
          status: "failed",
          reason: `${report.length} secret-scan finding(s); see ${reportPath} (redacted)`,
        };
      } catch {
        // Exit 1 with no parseable report: the scan itself errored.
      }
    }
    return {
      status: "failed",
      reason: `Secret scan failed to execute: ${captureTail(err)}`,
    };
  }
}

function checkSecretScan(root: string): LaunchGateResult {
  const start = Date.now();
  const result = runGitleaks(root, "gitleaks-report.json");
  return makeResult("no-secret-scan-findings", result.status, result.reason, Date.now() - start);
}

function checkSecretsHygiene(root: string): LaunchGateResult {
  const start = Date.now();
  const result = runGitleaks(root, "gitleaks-report-secrets-hygiene.json");
  return makeResult("secrets-hygiene", result.status, result.reason, Date.now() - start);
}

function checkObservabilityBaseline(root: string): LaunchGateResult {
  const start = Date.now();
  const validatorPath = path.join(root, "tests", "scripts", "validate-observability-stack.ts");
  if (!fs.existsSync(validatorPath)) {
    return makeResult(
      "observability-baseline",
      "blocked",
      "Observability validator script not found",
      0,
    );
  }
  const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";
  if (!isBun) {
    return makeResult(
      "observability-baseline",
      "blocked",
      "Observability validator requires the bun runtime",
      0,
    );
  }
  try {
    execSync(`"${process.execPath}" "${validatorPath}" --run`, {
      cwd: root,
      encoding: "utf8",
      timeout: 300_000,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (err) {
    return makeResult(
      "observability-baseline",
      "failed",
      `Observability validation failed: ${captureTail(err)}`,
      Date.now() - start,
    );
  }
  const artifactPath = path.join(root, "tests", ".artifacts", "observability-stack.json");
  try {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as {
      verdict?: unknown;
    };
    if (artifact.verdict === "sealed") {
      return makeResult(
        "observability-baseline",
        "passed",
        "Observability stack sealed: registry + provisioning audit + Sentry probe",
        Date.now() - start,
      );
    }
    return makeResult(
      "observability-baseline",
      "failed",
      `Observability stack verdict is ${JSON.stringify(artifact.verdict)}; see ${artifactPath}`,
      Date.now() - start,
    );
  } catch {
    return makeResult(
      "observability-baseline",
      "failed",
      "Observability validator exited 0 but wrote no readable artifact",
      Date.now() - start,
    );
  }
}

const DR_FRESHNESS_MS = 30 * 24 * 60 * 60 * 1000;

function parseDrillTimestamp(ts: unknown): number | null {
  if (typeof ts !== "string") return null;
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})Z$/.exec(ts);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

type DrillEvidence = {
  drillId: string;
  timestamp: string;
  durationSeconds: number;
  rtoCompliant: boolean;
  status: "SUCCESS" | "FAILURE";
  raw: Record<string, unknown>;
};

function readNewestDrillEvidence(root: string): {
  evidence: DrillEvidence | null;
  problem: string | null;
} {
  const dir = process.env.DR_EVIDENCE_DIR ?? path.join(root, "docs", "evidence", "dr-rehearsals");
  if (!fs.existsSync(dir)) {
    return { evidence: null, problem: "No drill evidence directory" };
  }
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("rehearsal_") && f.endsWith(".json"))
    .sort()
    .reverse();
  if (files.length === 0) {
    return {
      evidence: null,
      problem: "Drill evidence directory contains no rehearsal JSON",
    };
  }
  // Newest file only: if the newest evidence is malformed or fails the
  // core schema, there is no usable current evidence. Falling back to an
  // older file would let stale evidence pass a current gate.
  const newest = files[0];
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, newest), "utf8")) as Record<
      string,
      unknown
    >;
    if (typeof raw.drill_id !== "string" || raw.drill_id === "") {
      return {
        evidence: null,
        problem: `Newest drill evidence ${newest} has no drill_id`,
      };
    }
    if (parseDrillTimestamp(raw.timestamp) === null) {
      return {
        evidence: null,
        problem: `Newest drill evidence ${newest} has an invalid timestamp`,
      };
    }
    if (
      typeof raw.duration_seconds !== "number" ||
      !Number.isFinite(raw.duration_seconds) ||
      raw.duration_seconds < 0
    ) {
      return {
        evidence: null,
        problem: `Newest drill evidence ${newest} has an invalid duration`,
      };
    }
    if (typeof raw.rto_compliant !== "boolean") {
      return {
        evidence: null,
        problem: `Newest drill evidence ${newest} has no rto_compliant flag`,
      };
    }
    if (raw.status !== "SUCCESS" && raw.status !== "FAILURE") {
      return {
        evidence: null,
        problem: `Newest drill evidence ${newest} has an unknown status`,
      };
    }
    return {
      evidence: {
        drillId: raw.drill_id,
        timestamp: raw.timestamp as string,
        durationSeconds: raw.duration_seconds,
        rtoCompliant: raw.rto_compliant,
        status: raw.status,
        raw,
      },
      problem: null,
    };
  } catch {
    return {
      evidence: null,
      problem: `Newest drill evidence ${newest} is unreadable or malformed JSON`,
    };
  }
}

function drillMeetsStrictCriteria(evidence: DrillEvidence): boolean {
  const raw = evidence.raw;
  const rowCounts = raw.row_counts;
  const countsOk =
    typeof rowCounts === "object" &&
    rowCounts !== null &&
    !Array.isArray(rowCounts) &&
    Object.keys(rowCounts).length > 0 &&
    Object.values(rowCounts).every((v) => typeof v === "number");
  return (
    evidence.status === "SUCCESS" &&
    raw.restore_exit === 0 &&
    typeof raw.table_count === "number" &&
    raw.table_count > 0 &&
    Array.isArray(raw.tables_missing) &&
    raw.tables_missing.length === 0 &&
    Array.isArray(raw.tables_unverified) &&
    raw.tables_unverified.length === 0 &&
    (raw.checksum_verified === true || raw.checksum_verified === "true") &&
    countsOk
  );
}

function appRecoverySummary(raw: Record<string, unknown>): string {
  if (typeof raw.app_recovery !== "string" || raw.app_recovery === "") {
    return "; app recovery: not recorded";
  }
  let summary = `; app recovery: ${raw.app_recovery}`;
  if (typeof raw.service_recovery_seconds === "number") {
    summary += ` in ${raw.service_recovery_seconds}s`;
  }
  if (typeof raw.service_rto_compliant === "boolean") {
    summary += `, service RTO ${raw.service_rto_compliant ? "compliant" : "breached"}`;
  }
  return summary;
}

function checkDrDrill30d(root: string): LaunchGateResult {
  const { evidence, problem } = readNewestDrillEvidence(root);
  if (!evidence) {
    return makeResult("dr-drill-30d", "blocked", problem ?? "No drill evidence", 0);
  }
  const drillMs = parseDrillTimestamp(evidence.timestamp) ?? 0;
  const fresh = drillMs <= Date.now() && Date.now() - drillMs <= DR_FRESHNESS_MS;
  if (!fresh) {
    return makeResult(
      "dr-drill-30d",
      "failed",
      `Newest drill evidence ${evidence.drillId} is stale (timestamp ${evidence.timestamp})`,
      0,
    );
  }
  if (!drillMeetsStrictCriteria(evidence)) {
    return makeResult(
      "dr-drill-30d",
      "failed",
      `Newest drill ${evidence.drillId} does not meet the strict SUCCESS criteria (status ${evidence.status})${appRecoverySummary(evidence.raw)}`,
      0,
    );
  }
  return makeResult(
    "dr-drill-30d",
    "passed",
    `Drill ${evidence.drillId} SUCCESS within 30 days (${evidence.durationSeconds}s, RTO compliant: ${evidence.rtoCompliant})${appRecoverySummary(evidence.raw)}`,
    0,
  );
}

function checkDrRpo(root: string): LaunchGateResult {
  const { evidence, problem } = readNewestDrillEvidence(root);
  if (!evidence) {
    return makeResult("dr-rpo", "blocked", problem ?? "No drill evidence", 0);
  }
  const commitSha = evidence.raw.commit_sha;
  const snapshotArchive = evidence.raw.snapshot_archive;
  const tableCount = evidence.raw.table_count;
  if (
    typeof commitSha !== "string" ||
    commitSha === "" ||
    typeof snapshotArchive !== "string" ||
    snapshotArchive === ""
  ) {
    return makeResult(
      "dr-rpo",
      "failed",
      "Newest drill evidence does not name its restore point (commit_sha + snapshot_archive)",
      0,
    );
  }
  if (typeof tableCount !== "number" || tableCount <= 0 || evidence.raw.restore_exit !== 0) {
    return makeResult("dr-rpo", "failed", "Newest drill evidence records no measured restore", 0);
  }
  return makeResult(
    "dr-rpo",
    "passed",
    `Restore point identified: snapshot ${snapshotArchive} (commit ${commitSha}) at ${evidence.timestamp}, ${tableCount} tables restored and measured. No numeric RPO is claimed: WAL archiving is not configured.`,
    0,
  );
}

function checkDrWalGap(root: string): LaunchGateResult {
  const statePath =
    process.env.DR_WAL_STATE_FILE ?? path.join(root, "docs", "evidence", "wal-state.json");
  if (!fs.existsSync(statePath)) {
    return makeResult(
      "dr-wal-gap",
      "blocked",
      "WAL state is a live-DB property; no recorded WAL-state artifact exists (section 9 must record archive_mode from staging)",
      0,
    );
  }
  try {
    const state = JSON.parse(fs.readFileSync(statePath, "utf8")) as Record<string, unknown>;
    if (
      typeof state.archive_mode !== "string" ||
      typeof state.recorded_at !== "string" ||
      typeof state.source !== "string"
    ) {
      return makeResult(
        "dr-wal-gap",
        "blocked",
        "WAL-state artifact is malformed (requires archive_mode, recorded_at, source)",
        0,
      );
    }
    if (state.archive_mode === "off") {
      return makeResult(
        "dr-wal-gap",
        "failed",
        "WAL archiving is not configured (archive_mode off); no WAL gap can be measured and PITR is unavailable",
        0,
      );
    }
    if (state.archive_mode === "on") {
      const gap = state.gap_seconds;
      if (typeof gap === "number" && gap <= 300) {
        return makeResult(
          "dr-wal-gap",
          "passed",
          `WAL archiving on; gap ${gap}s within the 300s threshold`,
          0,
        );
      }
      return makeResult(
        "dr-wal-gap",
        "failed",
        `WAL archiving on but gap is unmeasured or over threshold: ${JSON.stringify(gap)}`,
        0,
      );
    }
    return makeResult(
      "dr-wal-gap",
      "blocked",
      `Unknown archive_mode value: ${JSON.stringify(state.archive_mode)}`,
      0,
    );
  } catch {
    return makeResult("dr-wal-gap", "blocked", "WAL-state artifact is not parseable JSON", 0);
  }
}

/**
 * Live route probe against a running app. The previous implementation
 * counted `^OK` lines from scripts/ops/smoke.sh, but that script never
 * emits lines starting with OK, so the gate could never pass. This
 * check probes the flagship routes directly and judges by HTTP status.
 * The route list mirrors FLAGSHIP_PAGES in
 * tests/e2e/production-launch-qa.spec.ts plus the health endpoint.
 */
const SMOKE_ROUTES = [
  "/",
  "/features",
  "/why-que",
  "/pricing",
  "/solutions",
  "/solutions/clinics-medspas",
  "/solutions/studios-salons",
  "/solutions/multi-location-teams",
  "/platform/booking-engine",
  "/platform/payments",
  "/platform/integrations",
  "/platform/analytics",
  "/resources",
  "/security",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
  "/contact",
  "/blog",
  "/docs",
  "/about",
  "/status",
  "/api/public/healthz",
];

function checkSmokeTest(root: string): LaunchGateResult {
  const start = Date.now();
  void root;
  const baseUrl = process.env.SMOKE_BASE_URL ?? process.env.BASE_URL;
  if (!baseUrl) {
    return makeResult("smoke-test", "blocked", NO_TARGET_REASON, 0);
  }
  const smokeProbe = probeQueTarget(baseUrl);
  if (!smokeProbe.ok) {
    return makeResult(
      "smoke-test",
      "blocked",
      `Target is not a healthy QUE app: ${smokeProbe.detail}; start a QUE preview and set SMOKE_BASE_URL or BASE_URL`,
      0,
    );
  }
  const failures: string[] = [];
  let ok = 0;
  for (const route of SMOKE_ROUTES) {
    try {
      const code = execSync(
        `curl -s -o /dev/null -w "%{http_code}" --max-time 10 "${baseUrl}${route}"`,
        { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
      ).trim();
      const n = Number.parseInt(code, 10);
      if (n >= 200 && n < 400) {
        ok++;
      } else {
        failures.push(`${route} (${code})`);
      }
    } catch {
      failures.push(`${route} (curl error)`);
    }
  }
  if (ok >= 20) {
    return makeResult(
      "smoke-test",
      "passed",
      `${ok}/${SMOKE_ROUTES.length} routes responding OK at ${baseUrl}`,
      Date.now() - start,
    );
  }
  return makeResult(
    "smoke-test",
    "failed",
    `Only ${ok}/${SMOKE_ROUTES.length} routes responding OK at ${baseUrl}: ${failures.slice(0, 8).join(", ")}`,
    Date.now() - start,
  );
}

function checkBrowserGate(
  id: LaunchGateId,
  args: string[],
  root: string,
  passReason: string,
): LaunchGateResult {
  const start = Date.now();
  const specPath = path.join(root, args[0]);
  if (!fs.existsSync(specPath)) {
    return makeResult(id, "blocked", `Browser spec not found: ${args[0]}`, 0);
  }
  const baseUrl = process.env.BASE_URL;
  if (!baseUrl) {
    return makeResult(id, "blocked", NO_TARGET_REASON, 0);
  }
  const targetProbe = probeQueTarget(baseUrl);
  if (!targetProbe.ok) {
    return makeResult(
      id,
      "blocked",
      `Target is not a healthy QUE app: ${targetProbe.detail}; start a QUE preview and set BASE_URL`,
      0,
    );
  }
  const run = runPlaywright(args, root);
  return makeResult(
    id,
    run.passed ? "passed" : "failed",
    run.passed ? passReason : `Playwright failed: ${run.tail}`,
    run.durationMs,
  );
}

function checkFormalSpec(root: string): LaunchGateResult {
  const start = Date.now();
  const checkPath = path.join(root, "specs", "booking-admission", "check.sh");
  if (!fs.existsSync(checkPath)) {
    return makeResult("formal-spec", "blocked", "Formal spec check script not found", 0);
  }
  try {
    execSync(`bash ${checkPath}`, {
      cwd: root,
      encoding: "utf8",
      timeout: 300_000,
      stdio: ["pipe", "pipe", "pipe"],
    });
    return makeResult(
      "formal-spec",
      "passed",
      "TLA+ model clean and naive model violates NoDoubleBooking",
      Date.now() - start,
    );
  } catch (err) {
    const e = err as { status?: unknown; message?: string };
    if (e.status === 2) {
      return makeResult(
        "formal-spec",
        "blocked",
        "Formal-spec toolchain (Java + TLA+) not available",
        Date.now() - start,
      );
    }
    return makeResult(
      "formal-spec",
      "failed",
      `Formal spec check failed: ${e.message ?? String(err)}`,
      Date.now() - start,
    );
  }
}

/**
 * Resolve the exact commit under evaluation. CI sets GIT_COMMIT to the
 * workflow SHA; operator runs resolve from the working tree. Returns
 * null when no trustworthy SHA is available — the run must then fail
 * without claiming release evidence for any commit.
 */
function resolveCommit(root: string): string | null {
  const shaPattern = /^[0-9a-f]{40}$/;
  const envCommit = process.env.GIT_COMMIT?.trim();
  if (envCommit && shaPattern.test(envCommit)) {
    return envCommit;
  }
  try {
    const sha = execSync("git rev-parse HEAD", {
      cwd: root,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    if (shaPattern.test(sha)) {
      return sha;
    }
  } catch {
    // Fall through to null: no trustworthy commit.
  }
  return null;
}

function main(): void {
  // __dirname under Bun (the proven runtime); import.meta.dirname under
  // Node ESM, where __dirname does not exist. Both resolve identically.
  const scriptDir = typeof __dirname !== "undefined" ? __dirname : import.meta.dirname;
  const root = path.resolve(scriptDir, "..", "..");
  const artifactDir = path.join(root, "tests", ".artifacts");
  fs.mkdirSync(artifactDir, { recursive: true });
  const artifactPath = path.join(artifactDir, "launch-gate-verdict.json");

  log(
    "start",
    `Production launch gate: ${LAUNCH_GATES.length} gates (contract ${CONTRACT_VERSION})`,
  );

  const commit = resolveCommit(root);
  if (commit === null) {
    const verdict = evaluateVerdict(CONTRACT_VERSION, LAUNCH_GATES, [], "unknown", {
      extraIntegrityErrors: [
        "commit could not be determined (GIT_COMMIT unset or malformed and git rev-parse HEAD failed)",
      ],
    });
    fs.writeFileSync(artifactPath, JSON.stringify(verdict, null, 2));
    log("verdict", "FAIL — commit could not be determined; no release evidence claimed.");
    console.error("🚫 LAUNCH GATE: FAIL — commit could not be determined.");
    console.error(`   ${verdict.integrityErrors.join("\n   ")}`);
    process.exit(1);
  }

  const profile: ReleaseProfile = (() => {
    const selected = process.env.QUE_RELEASE_PROFILE ?? "phase03";
    if (selected === "phase01-core" || selected === "phase03") return selected;
    throw new Error("Unknown QUE_RELEASE_PROFILE.");
  })();
  const results: LaunchGateResult[] = [];

  // ── Section 1: hardening suites (per-gate execution) ───────────────────
  const hardening = checkHardeningGates(root);
  results.push(...hardening);
  const hardeningPassed = hardening.filter((r) => r.status === "passed").length;
  log("checked", `Hardening suites: ${hardeningPassed}/${hardening.length} passed`);

  // ── Section 2: static + compliance checks (executed, not presence) ───
  results.push(checkComplianceEvidencePack(root));
  results.push(checkSecurityPageClaims(root));
  results.push(checkErasureTier1Pii(root));
  results.push(checkTypeScriptClean(root));
  results.push(checkSecretScan(root));
  results.push(checkSecretsHygiene(root));
  results.push(checkObservabilityBaseline(root));

  // ── Section 3: live smoke test ─────────────────────────────────────────
  results.push(checkSmokeTest(root));

  // ── Section 4: browser E2E (executed against BASE_URL) ────────────────
  results.push(
    checkBrowserGate(
      "e2e-public-pages",
      ["tests/e2e/release-smoke.spec.ts"],
      root,
      "Release smoke spec passed",
    ),
  );
  results.push(
    checkBrowserGate(
      "e2e-dashboard-personas",
      ["tests/e2e/personas.spec.ts"],
      root,
      "Personas spec passed",
    ),
  );
  results.push(
    checkBrowserGate(
      "e2e-cross-tenant",
      ["tests/e2e/cross-tenant.spec.ts"],
      root,
      "Cross-tenant spec passed",
    ),
  );
  results.push(
    makeResult(
      "e2e-webhook-ssrf",
      isGateApplicable("e2e-webhook-ssrf", profile) ? "blocked" : "not_applicable",
      "Webhook delivery is not implemented: deliverWebhook is an inert containment stub that makes no network requests and never calls the outbound-URL validator; the validator is unit-verified for the webhook purpose (tests/unit/webhook-ssrf.test.ts) but no end-to-end delivery evidence can exist until delivery is built",
      0,
    ),
  );
  results.push(
    checkBrowserGate(
      "security-headers",
      ["tests/e2e/security-headers.spec.ts"],
      root,
      "Security headers present on flagship routes",
    ),
  );

  // ── Section 5: visual (executed per viewport) ──────────────────────────
  const VISUAL_GREPS: Record<number, string> = {
    390: "mobile-390",
    430: "mobile-430",
    768: "tablet-768",
    1024: "laptop-1024",
    1440: "desktop-1440",
  };
  for (const width of [390, 430, 768, 1024, 1440]) {
    results.push(
      checkBrowserGate(
        `visual-${width}` as LaunchGateId,
        ["tests/e2e/production-launch-qa.spec.ts", "--grep", VISUAL_GREPS[width]],
        root,
        `Viewport ${width}px assertions passed`,
      ),
    );
  }

  // ── Section 6: disaster recovery (evidence validation) ────────────────
  results.push(checkDrDrill30d(root));
  results.push(checkDrRpo(root));
  results.push(checkDrWalGap(root));

  // ── Section 7: formal specification ────────────────────────────────────
  results.push(checkFormalSpec(root));

  // ── Evaluation ─────────────────────────────────────────────────────────
  // No deduplication, no silent repair: the evaluator rejects missing,
  // duplicate, unknown, and contradictory results as integrity errors.
  const verdict = evaluateVerdict(CONTRACT_VERSION, LAUNCH_GATES, results, commit, { profile });
  fs.writeFileSync(artifactPath, JSON.stringify(verdict, null, 2));

  log(
    "verdict",
    `Overall: ${verdict.overall} — ${verdict.passed} passed, ${verdict.failed} failed, ${verdict.skipped} skipped, ${verdict.blocked} blocked, ${verdict.notApplicable} not applicable, ${verdict.integrityErrors.length} integrity errors (pass rate: ${verdict.passRate.toFixed(3)})`,
  );

  if (verdict.overall === "fail") {
    console.error(
      `🚫 LAUNCH GATE: FAIL — ${verdict.passed} passed, ${verdict.failed} failed, ${verdict.skipped} skipped, ${verdict.blocked} blocked.`,
    );
    for (const r of verdict.results) {
      if (r.status !== "passed" && r.status !== "not_applicable") {
        const gate = LAUNCH_GATES.find((g) => g.id === r.id);
        console.error(
          `   [${r.status}] ${r.id} (${gate?.category ?? "?"}, ${gate?.required ? "required" : "optional"}): ${r.reason}`,
        );
      }
    }
    for (const error of verdict.integrityErrors) {
      console.error(`   [integrity] ${error}`);
    }
    process.exit(1);
  }

  console.log(
    `✅ LAUNCH GATE: PASS — ${verdict.passed}/${LAUNCH_GATES.length} gates passed (${verdict.skipped} optional skipped, ${verdict.blocked} blocked). Pass rate: ${verdict.passRate.toFixed(3)}.`,
  );
  process.exit(0);
}

main();

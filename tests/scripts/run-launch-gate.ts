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
import path from "node:path";
import { execSync } from "node:child_process";

import { evaluateVerdict } from "./launch-gate-evaluator.ts";
import type { LaunchGateResult } from "./launch-gate-evaluator.ts";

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
  { id: "mcp-server", category: "hardening", required: true, description: "MCP server tests (tools, auth, rate limits)" },
  { id: "hardening-gate-suite", category: "hardening", required: true, description: "Composed hardening gate" },
  { id: "tenant-isolation", category: "hardening", required: true, description: "Tenant isolation invariants" },
  { id: "authorization-gates", category: "hardening", required: true, description: "Authorization gates" },
  { id: "security-headers", category: "hardening", required: true, description: "Security headers (CSP, HSTS, XFO)" },
  { id: "auth-security", category: "hardening", required: true, description: "Auth security (sessions, reset, lockout)" },
  { id: "api-protection", category: "hardening", required: true, description: "API protection (CSRF, rate limits)" },
  { id: "secrets-hygiene", category: "hardening", required: true, description: "Secrets hygiene (no hard-coded keys)" },
  { id: "compliance-legal", category: "hardening", required: true, description: "Compliance + legal surfaces" },
  { id: "reliability-resilience", category: "hardening", required: true, description: "Reliability + resilience" },
  { id: "observability-tracing", category: "hardening", required: true, description: "Observability + tracing" },
  { id: "disaster-recovery", category: "hardening", required: true, description: "Disaster recovery invariants" },
  { id: "performance", category: "hardening", required: true, description: "Performance budgets" },
  { id: "accessibility", category: "hardening", required: true, description: "Accessibility gates" },
  { id: "content-quality", category: "hardening", required: true, description: "Content quality gates" },
  { id: "security-operations", category: "hardening", required: true, description: "Security operations (review lanes)" },
  { id: "failure-matrices", category: "hardening", required: true, description: "Failure-mode matrices" },
  { id: "formal-spec", category: "hardening", required: true, description: "Formal spec (TLA+ booking admission + naive negative control)" },
  { id: "e2e-public-pages", category: "e2e", required: true, description: "E2E public pages" },
  { id: "e2e-dashboard-personas", category: "e2e", required: true, description: "E2E dashboard personas" },
  { id: "e2e-cross-tenant", category: "e2e", required: true, description: "E2E cross-tenant denial" },
  { id: "e2e-webhook-ssrf", category: "e2e", required: true, description: "E2E webhook SSRF guard" },
  { id: "visual-390", category: "visual", required: true, description: "Visual regression at 390px" },
  { id: "visual-430", category: "visual", required: true, description: "Visual regression at 430px" },
  { id: "visual-768", category: "visual", required: true, description: "Visual regression at 768px" },
  { id: "visual-1024", category: "visual", required: true, description: "Visual regression at 1024px" },
  { id: "visual-1440", category: "visual", required: true, description: "Visual regression at 1440px" },
  { id: "dr-drill-30d", category: "dr", required: true, description: "DR drill within the last 30 days" },
  { id: "dr-rpo", category: "dr", required: true, description: "DR RPO evidence" },
  { id: "dr-wal-gap", category: "dr", required: true, description: "DR WAL gap evidence" },
  { id: "compliance-evidence-pack", category: "compliance", required: true, description: "Compliance evidence pack exists" },
  { id: "security-page-claims", category: "compliance", required: true, description: "Security page claims match evidence" },
  { id: "erasure-tier1-pii", category: "compliance", required: true, description: "Tier-1 PII erasure evidence" },
  { id: "smoke-test", category: "infrastructure", required: true, description: "Live smoke test against a running app" },
  { id: "observability-baseline", category: "infrastructure", required: true, description: "Observability baseline" },
  { id: "typescript-clean", category: "infrastructure", required: true, description: "TypeScript clean" },
  { id: "no-secret-scan-findings", category: "infrastructure", required: false, description: "Secret scan findings" },
];

const GATE_TEST_FILES: Record<string, string[]> = {
  "tenant-isolation": ["tests/unit/tenant-isolation.test.ts"],
  "authorization-gates": ["tests/unit/authorization-gates.test.ts"],
  "security-headers": ["tests/unit/security-headers.test.ts"],
  "auth-security": ["tests/unit/auth-security.test.ts"],
  "api-protection": ["tests/unit/api-protection.test.ts"],
  "secrets-hygiene": ["tests/unit/secrets-hygiene.test.ts"],
  "compliance-legal": ["tests/unit/compliance-legal.test.ts"],
  "reliability-resilience": ["tests/unit/reliability-resilience.test.ts"],
  "observability-tracing": ["tests/unit/observability-tracing.test.ts"],
  "disaster-recovery": ["tests/unit/disaster-recovery.test.ts"],
  "performance": ["tests/unit/performance.test.ts"],
  "accessibility": ["tests/unit/accessibility.test.ts"],
  "content-quality": ["tests/unit/content-quality.test.ts"],
  "security-operations": ["tests/unit/security-operations.test.ts"],
  "failure-matrices": ["tests/unit/failure-matrices.test.ts"],
};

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

function runVitest(
  files: string[],
  root: string,
  timeoutMs = 120_000,
): { passed: boolean; durationMs: number; tail: string } {
  const start = Date.now();
  try {
    execSync(`npx vitest run ${files.join(" ")}`, {
      cwd: root,
      encoding: "utf8",
      timeout: timeoutMs,
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { passed: true, durationMs: Date.now() - start, tail: "" };
  } catch (err) {
    const e = err as { stdout?: unknown; stderr?: unknown };
    const combined = [
      typeof e.stdout === "string" ? e.stdout : "",
      typeof e.stderr === "string" ? e.stderr : "",
    ]
      .join("\n")
      .trim();
    const tail = combined.length > 500 ? `…${combined.slice(-500)}` : combined;
    return {
      passed: false,
      durationMs: Date.now() - start,
      tail: tail === "" ? "(no output captured)" : tail,
    };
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
    return makeResult(
      gateId,
      "blocked",
      `Test file not found: ${missing.join(", ")}`,
      0,
    );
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

function checkComplianceEvidencePack(root: string): LaunchGateResult {
  const packPath = path.join(root, "docs", "evidence", "compliance-evidence-pack.md");
  if (!fs.existsSync(packPath)) {
    return makeResult("compliance-evidence-pack", "skipped", "Evidence pack not generated", 0);
  }
  return makeResult(
    "compliance-evidence-pack",
    "skipped",
    "Evidence pack artifact exists; not validated",
    0,
  );
}

function checkSecurityPageClaims(root: string): LaunchGateResult {
  const securityPage = path.join(root, "src", "routes", "security.tsx");
  if (!fs.existsSync(securityPage)) {
    return makeResult("security-page-claims", "skipped", "Security page not found", 0);
  }
  return makeResult(
    "security-page-claims",
    "skipped",
    "Security page artifact exists; claims not validated",
    0,
  );
}

function checkErasureTier1Pii(root: string): LaunchGateResult {
  const evidencePath = path.join(root, "docs", "evidence", "erasure-tier1-pii.md");
  if (!fs.existsSync(evidencePath)) {
    return makeResult("erasure-tier1-pii", "skipped", "Erasure evidence not generated", 0);
  }
  return makeResult(
    "erasure-tier1-pii",
    "skipped",
    "Erasure evidence artifact exists; not validated",
    0,
  );
}

function checkTypeScriptClean(root: string): LaunchGateResult {
  const outputDir = path.join(root, ".output");
  if (!fs.existsSync(outputDir)) {
    return makeResult("typescript-clean", "skipped", "Production output not found", 0);
  }
  return makeResult(
    "typescript-clean",
    "skipped",
    "Build output exists; TypeScript diagnostics not checked",
    0,
  );
}

function checkSecretScan(): LaunchGateResult {
  return makeResult(
    "no-secret-scan-findings",
    "skipped",
    "Secret scan is enforced by CI (GitHub Actions); this runner does not execute it",
    0,
  );
}

function checkObservabilityBaseline(root: string): LaunchGateResult {
  const stackPath = path.join(root, "scripts", "observability", "docker-compose.yml");
  if (!fs.existsSync(stackPath)) {
    return makeResult("observability-baseline", "skipped", "Observability stack not found", 0);
  }
  return makeResult(
    "observability-baseline",
    "skipped",
    "Observability stack artifact exists; not validated",
    0,
  );
}

function checkE2eGate(id: LaunchGateId, specPath: string, root: string): LaunchGateResult {
  const specFile = path.join(root, specPath);
  if (!fs.existsSync(specFile)) {
    return makeResult(id, "skipped", "E2E spec not found", 0);
  }
  return makeResult(
    id,
    "skipped",
    "E2E spec artifact exists; not executed",
    0,
  );
}

function checkVisualGate(width: number, root: string): LaunchGateResult {
  const qaPath = path.join(root, "tests", "e2e", "production-launch-qa.spec.ts");
  if (!fs.existsSync(qaPath)) {
    return makeResult(`visual-${width}` as LaunchGateId, "skipped", "QA spec not found", 0);
  }
  return makeResult(
    `visual-${width}` as LaunchGateId,
    "skipped",
    "QA spec artifact exists; viewport assertions not executed",
    0,
  );
}

function checkDrGate(id: LaunchGateId, root: string): LaunchGateResult {
  const drillPath = path.join(root, "docs", "evidence", "dr-rehearsals");
  if (!fs.existsSync(drillPath)) {
    return makeResult(id, "skipped", "No drill evidence directory", 0);
  }
  return makeResult(
    id,
    "skipped",
    "Drill evidence directory exists; contents not validated",
    0,
  );
}

/**
 * Live smoke check only. There is deliberately no fallback to the
 * compiled route tree: route-tree presence proves nothing about a
 * live server, and a fallback turns a dead app into a pass.
 */
function checkSmokeTest(root: string): LaunchGateResult {
  const start = Date.now();
  const smokeScript = path.join(root, "scripts", "ops", "smoke.sh");
  if (!fs.existsSync(smokeScript)) {
    return makeResult("smoke-test", "blocked", "Smoke script not found; live check cannot execute", 0);
  }
  try {
    const output = execSync(`bash scripts/ops/smoke.sh 2>&1 | grep '^OK' | wc -l`, {
      cwd: root,
      encoding: "utf8",
      timeout: 180_000,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const okCount = Number.parseInt(output.trim(), 10);
    const durationMs = Date.now() - start;
    if (okCount >= 20) {
      return makeResult("smoke-test", "passed", `${okCount} routes responding OK`, durationMs);
    }
    return makeResult(
      "smoke-test",
      "failed",
      `Only ${okCount} routes responding OK (minimum 20)`,
      durationMs,
    );
  } catch (err) {
    return makeResult(
      "smoke-test",
      "failed",
      `Smoke script failed: ${err instanceof Error ? err.message : String(err)}`,
      Date.now() - start,
    );
  }
}

function checkFormalSpec(root: string): LaunchGateResult {
  const start = Date.now();
  const checkPath = path.join(root, "specs", "booking-admission", "check.sh");
  if (!fs.existsSync(checkPath)) {
    return makeResult("formal-spec", "skipped", "Formal spec check script not found", 0);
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
        "skipped",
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
  const scriptDir =
    typeof __dirname !== "undefined" ? __dirname : import.meta.dirname;
  const root = path.resolve(scriptDir, "..", "..");
  const artifactDir = path.join(root, "tests", ".artifacts");
  fs.mkdirSync(artifactDir, { recursive: true });
  const artifactPath = path.join(artifactDir, "launch-gate-verdict.json");

  log("start", `Production launch gate: ${LAUNCH_GATES.length} gates (contract ${CONTRACT_VERSION})`);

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

  const results: LaunchGateResult[] = [];

  // ── Section 1: hardening suites (per-gate execution) ───────────────────
  const hardening = checkHardeningGates(root);
  results.push(...hardening);
  const hardeningPassed = hardening.filter((r) => r.status === "passed").length;
  log("checked", `Hardening suites: ${hardeningPassed}/${hardening.length} passed`);

  // ── Section 2: static + compliance presence checks ─────────────────────
  results.push(checkComplianceEvidencePack(root));
  results.push(checkSecurityPageClaims(root));
  results.push(checkErasureTier1Pii(root));
  results.push(checkTypeScriptClean(root));
  results.push(checkSecretScan());
  results.push(checkObservabilityBaseline(root));

  // ── Section 3: live smoke test ─────────────────────────────────────────
  results.push(checkSmokeTest(root));

  // ── Section 4: browser E2E (presence checks until executed) ────────────
  results.push(checkE2eGate("e2e-public-pages", "tests/e2e/release-smoke.spec.ts", root));
  results.push(checkE2eGate("e2e-dashboard-personas", "tests/e2e/personas.spec.ts", root));
  results.push(checkE2eGate("e2e-cross-tenant", "tests/e2e/cross-tenant.spec.ts", root));
  results.push(checkE2eGate("e2e-webhook-ssrf", "tests/e2e/webhook-security.spec.ts", root));

  // ── Section 5: visual (presence checks until executed) ─────────────────
  for (const width of [390, 430, 768, 1024, 1440]) {
    results.push(checkVisualGate(width, root));
  }

  // ── Section 6: disaster recovery (presence checks until executed) ──────
  results.push(checkDrGate("dr-drill-30d", root));
  results.push(checkDrGate("dr-rpo", root));
  results.push(checkDrGate("dr-wal-gap", root));

  // ── Section 7: formal specification ────────────────────────────────────
  results.push(checkFormalSpec(root));

  // ── Evaluation ─────────────────────────────────────────────────────────
  // No deduplication, no silent repair: the evaluator rejects missing,
  // duplicate, unknown, and contradictory results as integrity errors.
  const verdict = evaluateVerdict(CONTRACT_VERSION, LAUNCH_GATES, results, commit);
  fs.writeFileSync(artifactPath, JSON.stringify(verdict, null, 2));

  log(
    "verdict",
    `Overall: ${verdict.overall} — ${verdict.passed} passed, ${verdict.failed} failed, ${verdict.skipped} skipped, ${verdict.blocked} blocked, ${verdict.integrityErrors.length} integrity errors (pass rate: ${verdict.passRate.toFixed(3)})`,
  );

  if (verdict.overall === "fail") {
    console.error(
      `🚫 LAUNCH GATE: FAIL — ${verdict.passed} passed, ${verdict.failed} failed, ${verdict.skipped} skipped, ${verdict.blocked} blocked.`,
    );
    for (const r of verdict.results) {
      if (r.status !== "passed") {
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

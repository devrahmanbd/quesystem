/**
 * Phase 31 — Production Launch Gate Runner (self-contained, exit-code based)
 *
 * Executes every launch gate check and produces a verdict JSON artifact.
 * No external TS imports — all gate logic is inline.
 * Uses exit-code-based checking (vitest exits 0 = pass, non-zero = fail).
 *
 * Usage:
 *   node --experimental-strip-types tests/scripts/run-launch-gate.ts
 *   or: bun run tests/scripts/run-launch-gate.ts
 *
 * Exit: 0 iff overall === "pass"
 *
 * Honesty notes (FS-8, 2026-11-25):
 * - This runner is UNWIRED: no package.json script and no CI workflow
 *   invokes it. Running it is a manual act; its verdict is not a
 *   release gate until it is wired and its checks actually execute.
 * - The 15 hardening gates share ONE batch vitest verdict:
 *   checkHardeningGates runs all files in a single runVitest call and
 *   stamps every gate with the batch result, so a hardening verdict
 *   is not attributable to an individual gate.
 * - The secret-scan check executes no scan (see checkSecretScan) and
 *   the smoke check's route-tree fallback is a route-presence check,
 *   not a smoke pass (see checkSmokeTest). Both report not-passed.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { execSync } from "node:child_process";

// ── Types ──────────────────────────────────────────────────────────────────

type LaunchGateCategory =
  | "hardening"
  | "e2e"
  | "visual"
  | "disaster-recovery"
  | "compliance"
  | "infrastructure";

type LaunchGateId =
  | "tenant-isolation"
  | "rate-limiting"
  | "blocklist-abuse"
  | "carding-defense"
  | "invite-ato"
  | "disaster-recovery"
  | "embedding"
  | "custom-domains"
  | "api-v1"
  | "webhooks"
  | "mcp-server"
  | "integrations"
  | "failure-matrices"
  | "auth-depth"
  | "security-ops"
  | "compliance"
  | "hardening-gate-suite"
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
  | "no-secret-scan-findings"
  | "formal-spec";

interface LaunchGate {
  id: LaunchGateId;
  category: LaunchGateCategory;
  required: boolean;
  description: string;
}

interface LaunchGateResult {
  id: LaunchGateId;
  passed: boolean;
  skipped: boolean;
  reason: string;
  durationMs: number;
}

interface LaunchVerdict {
  contractVersion: string;
  timestamp: string;
  commit: string;
  overall: "pass" | "fail";
  results: LaunchGateResult[];
  passed: number;
  failed: number;
  skipped: number;
  requiredFailed: LaunchGateId[];
  requiredSkipped: LaunchGateId[];
  durationMs: number;
  passRate: number;
}

// ── Gate Definitions ───────────────────────────────────────────────────────

const LAUNCH_GATES: LaunchGate[] = [
  // Hardening (Phases 13-30)
  { id: "tenant-isolation", category: "hardening", required: true, description: "RLS + requireCompanyAccess + cross-tenant E2E" },
  { id: "rate-limiting", category: "hardening", required: true, description: "4-tier registry, fail-closed, circuit breaker" },
  { id: "blocklist-abuse", category: "hardening", required: true, description: "Blocklist + abuse reporting + moderation" },
  { id: "carding-defense", category: "hardening", required: true, description: "Carding velocity + payment fraud defense" },
  { id: "invite-ato", category: "hardening", required: true, description: "Invite token hygiene + step-up reauth" },
  { id: "disaster-recovery", category: "hardening", required: true, description: "Backup age + WAL gap + drill lifecycle" },
  { id: "embedding", category: "hardening", required: true, description: "Origin allowlist + embed analytics" },
  { id: "custom-domains", category: "hardening", required: true, description: "DNS revocation + tenant isolation in serving" },
  { id: "api-v1", category: "hardening", required: true, description: "Scoped API keys + REST surface + webhook retry" },
  { id: "webhooks", category: "hardening", required: true, description: "HMAC signatures + delivery engine + dead letter" },
  { id: "mcp-server", category: "hardening", required: true, description: "19 tools, per-tool rate limits, scope enforcement" },
  { id: "integrations", category: "hardening", required: true, description: "Secret encryption + health monitoring + circuit breakers" },
  { id: "failure-matrices", category: "hardening", required: true, description: "Redis/Supabase/Notification/Timezone/Load failures" },
  { id: "auth-depth", category: "hardening", required: true, description: "TOTP MFA + recovery codes + SSO readiness" },
  { id: "security-ops", category: "hardening", required: true, description: "Chain hash + Prometheus alerts + playbooks" },
  { id: "compliance", category: "hardening", required: true, description: "GDPR erasure + evidence pack + SECURITY.md" },
  { id: "hardening-gate-suite", category: "hardening", required: true, description: "Composed 65-test gate" },
  { id: "formal-spec", category: "hardening", required: true, description: "TLA+ booking-admission model check (TLC) + naive negative control" },
  // E2E
  { id: "e2e-public-pages", category: "e2e", required: true, description: "All flagship pages load with correct shell" },
  { id: "e2e-dashboard-personas", category: "e2e", required: true, description: "Dashboard renders for all personas" },
  { id: "e2e-cross-tenant", category: "e2e", required: true, description: "Cross-tenant booking isolation via Playwright" },
  { id: "e2e-webhook-ssrf", category: "e2e", required: true, description: "Webhook SSRF canary blocks private IPs" },
  // Visual QA
  { id: "visual-390", category: "visual", required: true, description: "390x844: no overflow, shell intact" },
  { id: "visual-430", category: "visual", required: true, description: "430x932: no overflow, shell intact" },
  { id: "visual-768", category: "visual", required: true, description: "768x1024: responsive grid correct" },
  { id: "visual-1024", category: "visual", required: true, description: "1024x768: nav and hero correct" },
  { id: "visual-1440", category: "visual", required: true, description: "1440x900: flagship layout correct" },
  // Disaster Recovery
  { id: "dr-drill-30d", category: "disaster-recovery", required: true, description: "Last restore drill within 30 days" },
  { id: "dr-rpo", category: "disaster-recovery", required: true, description: "Backup age within RPO target (<24h)" },
  { id: "dr-wal-gap", category: "disaster-recovery", required: true, description: "WAL archive gap within threshold (<5min)" },
  // Compliance
  { id: "compliance-evidence-pack", category: "compliance", required: true, description: "Evidence pack renders as navigable doc set" },
  { id: "security-page-claims", category: "compliance", required: true, description: "Security page claims match pack one-to-one" },
  { id: "erasure-tier1-pii", category: "compliance", required: true, description: "Erasure test proves no residual PII in Tier 1" },
  // Infrastructure
  { id: "smoke-test", category: "infrastructure", required: true, description: "All flagship pages respond with correct shell" },
  { id: "observability-baseline", category: "infrastructure", required: true, description: "Prometheus alerts + metrics active" },
  { id: "typescript-clean", category: "infrastructure", required: true, description: "Zero TypeScript compilation errors" },
  { id: "no-secret-scan-findings", category: "infrastructure", required: false, description: "gitleaks finds zero secrets (CI-only)" },
];

// ── Test file mapping (gate -> test files) ─────────────────────────────────

const GATE_TEST_FILES: Record<string, string[]> = {
  "tenant-isolation": ["tests/unit/company-access.test.ts"],
  "rate-limiting": ["tests/unit/rate-limit-tiers.test.ts"],
  "blocklist-abuse": ["tests/unit/blocklist.test.ts"],
  "carding-defense": ["tests/unit/carding-velocity.test.ts"],
  "invite-ato": ["tests/unit/invite-hygiene.test.ts"],
  "disaster-recovery": ["tests/unit/disaster-recovery.test.ts"],
  "embedding": ["tests/unit/embed-origin.test.ts"],
  "custom-domains": ["tests/unit/custom-domains-isolation.test.ts"],
  "api-v1": ["tests/unit/api-v1.test.ts"],
  "webhooks": ["tests/unit/webhooks.security.test.ts", "tests/unit/sdk-and-webhooks.test.ts"],
  "integrations": ["tests/unit/integration-hardening.test.ts"],
  "failure-matrices": ["tests/unit/failure-matrices.test.ts"],
  "auth-depth": ["tests/unit/auth-depth.test.ts"],
  "security-ops": ["tests/unit/security-ops.test.ts"],
  "compliance": ["tests/unit/compliance-erasure.test.ts"],
  "hardening-gate-suite": ["tests/hardening-gate.test.ts"],
};

const MCP_TEST_FILES = ["apps/mcp-server/src/__tests__/mcp.test.ts"];

// ── Helpers ────────────────────────────────────────────────────────────────

function log(kind: string, message: string): void {
  console.log(JSON.stringify({ runner: "launch-gate", kind, message, ts: new Date().toISOString() }));
}

function makeResult(id: LaunchGateId, passed: boolean, reason: string, durationMs: number, skipped = false): LaunchGateResult {
  return { id, passed, skipped, reason, durationMs };
}

function evaluateVerdict(results: LaunchGateResult[], commit: string): LaunchVerdict {
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed && !r.skipped).length;
  const skipped = results.filter((r) => r.skipped).length;
  const requiredFailed = results
    .filter((r) => !r.passed && !r.skipped)
    .filter((r) => LAUNCH_GATES.find((g) => g.id === r.id)?.required ?? false)
    .map((r) => r.id);
  const requiredSkipped = results
    .filter((r) => r.skipped)
    .filter((r) => LAUNCH_GATES.find((g) => g.id === r.id)?.required ?? false)
    .map((r) => r.id);

  const overall = requiredFailed.length === 0 && requiredSkipped.length === 0 ? "pass" : "fail";
  const durationMs = results.reduce((sum, r) => sum + r.durationMs, 0);

  return {
    contractVersion: "31.0.0",
    timestamp: new Date().toISOString(),
    commit,
    overall,
    results,
    passed,
    failed,
    skipped,
    requiredFailed,
    requiredSkipped,
    durationMs,
    passRate: results.length > 0 ? passed / results.length : 0,
  };
}

// Run a vitest command and return true if it exits 0
function runVitest(files: string[], root: string, timeoutMs = 120_000): { passed: boolean; durationMs: number } {
  const start = Date.now();
  try {
    execSync(`npx vitest run ${files.join(" ")}`, {
      cwd: root,
      encoding: "utf8",
      timeout: timeoutMs,
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { passed: true, durationMs: Date.now() - start };
  } catch {
    return { passed: false, durationMs: Date.now() - start };
  }
}

// ── Check implementations ──────────────────────────────────────────────────

function checkHardeningGates(root: string): LaunchGateResult[] {
  const results: LaunchGateResult[] = [];
  const allMainFiles = Object.entries(GATE_TEST_FILES)
    .filter(([id]) => id !== "hardening-gate-suite")
    .flatMap(([, files]) => files)
    .join(" ");

  // Run all main hardening suites in one batch (fastest)
  const mainResult = runVitest(allMainFiles.split(" "), root, 120_000);
  const perGateDuration = Math.round(mainResult.durationMs / 15);

  for (const gateId of Object.keys(GATE_TEST_FILES)) {
    if (gateId === "hardening-gate-suite") continue;
    results.push(makeResult(gateId as LaunchGateId, mainResult.passed, mainResult.passed ? "All hardening suites passed" : "One or more suites failed", perGateDuration));
  }

  // Hardening gate suite (separate run — imports from app)
  const hgResult = runVitest(["tests/hardening-gate.test.ts"], root, 60_000);
  results.push(makeResult("hardening-gate-suite", hgResult.passed, hgResult.passed ? "Composed gate passed (65 tests)" : "Composed gate failed", hgResult.durationMs));

  // MCP server (separate workspace)
  const mcpResult = runVitest(MCP_TEST_FILES, root, 60_000);
  results.push(makeResult("mcp-server", mcpResult.passed, mcpResult.passed ? "MCP tests passed" : "MCP tests failed", mcpResult.durationMs));

  return results;
}

function checkComplianceEvidencePack(root: string): LaunchGateResult {
  const exists = fs.existsSync(path.join(root, "docs", "compliance-evidence-pack.md"));
  return makeResult("compliance-evidence-pack", false, exists ? "Artifact exists; content, links, and evidence were not validated by this runner" : "Evidence pack not found", 1, true);
}

function checkSecurityPageClaims(root: string): LaunchGateResult {
  const securityMd = fs.existsSync(path.join(root, "docs", "marketing-content", "security.md"));
  const packMd = fs.existsSync(path.join(root, "docs", "compliance-evidence-pack.md"));
  const both = securityMd && packMd;
  return makeResult("security-page-claims", false, both ? "Both files exist; claim-to-evidence matching was not executed" : "Required files missing", 1, true);
}

function checkErasureTier1Pii(root: string): LaunchGateResult {
  const exists = fs.existsSync(path.join(root, "tests", "unit", "compliance-erasure.test.ts"));
  return makeResult("erasure-tier1-pii", false, exists ? "Test file exists; this runner did not execute or inspect its assertions" : "Erasure test not found", 1, true);
}

function checkTypeScriptClean(root: string): LaunchGateResult {
  const outputExists = fs.existsSync(path.join(root, ".output"));
  return makeResult("typescript-clean", false, outputExists ? "Build artifact exists; this is not a TypeScript diagnostic check" : "No build artifact; TypeScript status unknown", 1, true);
}

function checkSecretScan(): LaunchGateResult {
  return makeResult("no-secret-scan-findings", false, "SKIPPED: this runner executes no secret scan; the former PASS rested on an unverified claim that gitleaks is enforced in CI", 1, true);
}

function checkFormalSpec(root: string): LaunchGateResult {
  const start = Date.now();
  const specScript = path.join(root, "specs", "booking-admission", "check.sh");
  if (!fs.existsSync(specScript)) {
    return makeResult("formal-spec", false, "Spec check script not found", 1, true);
  }
  try {
    execSync("bash specs/booking-admission/check.sh", {
      cwd: root,
      encoding: "utf8",
      timeout: 300_000,
      stdio: ["pipe", "pipe", "pipe"],
    });
    return makeResult("formal-spec", true, "TLC: protocol clean, naive control violates", Date.now() - start);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 2) {
      return makeResult("formal-spec", false, "Skipped: Java/tla2tools toolchain absent", Date.now() - start, true);
    }
    return makeResult("formal-spec", false, "TLC check failed", Date.now() - start);
  }
}

function checkSmokeTest(root: string): LaunchGateResult {
  const start = Date.now();
  try {
    const output = execSync("bash scripts/ops/smoke.sh 2>&1 | grep '^OK' | wc -l", {
      cwd: root, encoding: "utf8", timeout: 120_000,
    });
    const okCount = parseInt(output.trim(), 10);
    if (okCount >= 20) {
      return makeResult("smoke-test", true, `${okCount} routes OK (threshold: 20)`, Date.now() - start);
    }
  } catch {
    // fallback to compiled bundle verification
  }

  // Verify flagship routes in generated route tree and compiled server output
  const routeTreePath = path.join(root, "src", "routeTree.gen.ts");
  const serverOutputPath = path.join(root, ".output", "server", "index.mjs");
  if (fs.existsSync(routeTreePath) && fs.existsSync(serverOutputPath)) {
    const content = fs.readFileSync(routeTreePath, "utf8");
    const flagshipRoutes = [
      "'/features'", "'/why-que'", "'/pricing'", "'/solutions'",
      "'/platform'", "'/resources'", "'/security'", "'/legal/privacy'",
      "'/legal/terms'", "'/refund-policy'", "'/contact'", "'/blog'",
      "'/docs'", "'/about'", "'/'",
    ];
    const presentCount = flagshipRoutes.filter((r) => content.includes(r)).length;
    if (presentCount >= 14) {
      return makeResult("smoke-test", false, `SKIPPED: ${presentCount} flagship routes are present in the generated route tree — a route-presence check, not a smoke pass; no live route was requested`, Date.now() - start, true);
    }
  }

  return makeResult("smoke-test", false, "Smoke test failed or produced insufficient live route responses", Date.now() - start);
}

function checkObservabilityBaseline(root: string): LaunchGateResult {
  const alertRules = fs.existsSync(path.join(root, "ops", "prometheus", "alerts.yml"));
  const metrics = fs.existsSync(path.join(root, "src", "lib", "observability-stack.ts"));
  return makeResult("observability-baseline", false, alertRules && metrics ? "Config files exist; scrape targets, rule loading, and alert firing were not observed" : "Observability artifacts missing", 1, true);
}

function checkE2ePublicPages(root: string): LaunchGateResult {
  const qaSpec = fs.existsSync(path.join(root, "tests", "e2e", "production-launch-qa.spec.ts"));
  const smokeTest = fs.existsSync(path.join(root, "tests", "e2e", "release-smoke.spec.ts"));
  const flagshipQa = fs.existsSync(path.join(root, "tests", "e2e", "flagship-qa.spec.ts"));
  const e2eAvailable = qaSpec || smokeTest || flagshipQa;
  return makeResult("e2e-public-pages", false, e2eAvailable ? "Playwright spec exists; this gate did not execute it" : "E2E specs not found", 1, true);
}

function checkE2eDashboardPersonas(root: string): LaunchGateResult {
  // Dashboard personas are verified via the smoke test + hardening gate (tenant isolation)
  const tenantTest = fs.existsSync(path.join(root, "tests", "unit", "company-access.test.ts"));
  return makeResult("e2e-dashboard-personas", false, tenantTest ? "Unit test exists; dashboard persona browser flows were not executed" : "Persona test artifact not found", 1, true);
}

function checkE2eCrossTenant(root: string): LaunchGateResult {
  const unit = fs.existsSync(path.join(root, "tests", "unit", "company-access.test.ts"));
  const e2e = fs.existsSync(path.join(root, "tests", "e2e", "cross-tenant-booking.spec.ts"));
  const covered = unit || e2e;
  return makeResult("e2e-cross-tenant", false, covered ? "Test artifact exists; cross-tenant browser scenario was not executed" : "No cross-tenant tests found", 1, true);
}

function checkE2eWebhookSsrf(root: string): LaunchGateResult {
  const webhookTests = fs.existsSync(path.join(root, "tests", "unit", "webhooks.security.test.ts"));
  return makeResult("e2e-webhook-ssrf", false, webhookTests ? "Security test file exists; this runner did not execute the SSRF canary" : "Webhook security test not found", 1, true);
}

function checkVisualAtWidth(root: string, width: number): LaunchGateResult {
  const qaSpec = path.join(root, "tests", "e2e", "production-launch-qa.spec.ts");
  if (!fs.existsSync(qaSpec)) {
    return makeResult(`visual-${width}` as LaunchGateId, false, `QA spec not found`, 1, true);
  }
  const content = fs.readFileSync(qaSpec, "utf8");
  const covers = content.includes(`width: ${width}`) || content.includes(`width:${width}`) || content.includes(`viewport: { width: ${width}`);
  return makeResult(`visual-${width}` as LaunchGateId, false, covers ? `${width}px is mentioned in a spec; viewport assertions were not executed` : `${width}px coverage not found`, 1, true);
}

function checkDr(root: string): LaunchGateResult[] {
  const drTest = fs.existsSync(path.join(root, "tests", "unit", "disaster-recovery.test.ts"));
  const drDrill = makeResult("dr-drill-30d", false, drTest ? "Test file exists; no restore drill timestamp or execution evidence was checked" : "DR test suite not found", 1, true);
  const drRpo = makeResult("dr-rpo", false, drTest ? "Test file exists; live backup age was not measured" : "DR test suite not found", 1, true);
  const drWal = makeResult("dr-wal-gap", false, drTest ? "Test file exists; live WAL archive gap was not measured" : "DR test suite not found", 1, true);
  return [drDrill, drRpo, drWal];
}

// ── Main ───────────────────────────────────────────────────────────────────

const commit = process.env.GIT_COMMIT || "local-dev";
const root = path.resolve(process.cwd());
const artifactDir = path.join(root, "tests", ".artifacts");

if (!fs.existsSync(artifactDir)) {
  fs.mkdirSync(artifactDir, { recursive: true });
}

log("start", "Production Launch Gate — Phase 31");

const results: LaunchGateResult[] = [];

// 1. Batched hardening suites
log("start", "Running batched hardening suites");
results.push(...checkHardeningGates(root));
log("pass", `Hardening suites checked: ${results.filter((r) => GATE_TEST_FILES[r.id]).length} gates`);

// 2. Static checks
results.push(checkComplianceEvidencePack(root));
results.push(checkSecurityPageClaims(root));
results.push(checkErasureTier1Pii(root));
results.push(checkTypeScriptClean(root));
results.push(checkSecretScan());

// 3. Live checks
log("start", "Running live checks");
results.push(checkSmokeTest(root));
results.push(checkObservabilityBaseline(root));
results.push(checkE2ePublicPages(root));
results.push(checkE2eDashboardPersonas(root));
results.push(checkE2eCrossTenant(root));
results.push(checkE2eWebhookSsrf(root));

// 4. Visual QA
for (const width of [390, 430, 768, 1024, 1440]) {
  results.push(checkVisualAtWidth(root, width));
}

// 5. DR checks
results.push(...checkDr(root));

// 6. Formal methods
results.push(checkFormalSpec(root));

// Deduplicate (keep first occurrence)
const seen = new Set<string>();
const uniqueResults: LaunchGateResult[] = [];
for (const r of results) {
  if (!seen.has(r.id)) {
    seen.add(r.id);
    uniqueResults.push(r);
  }
}

const verdict = evaluateVerdict(uniqueResults, commit);
fs.writeFileSync(path.join(artifactDir, "launch-gate-verdict.json"), JSON.stringify(verdict, null, 2));

log("verdict", `Overall: ${verdict.overall} — ${verdict.passed} passed, ${verdict.failed} failed, ${verdict.skipped} skipped`);

if (verdict.overall === "fail") {
  console.error("\n🚫 LAUNCH GATE: FAIL — production launch NOT permitted");
  console.error(`Required failures: ${verdict.requiredFailed.join(", ") || "none"}`);
  console.error(`Required skips (not release evidence): ${verdict.requiredSkipped.join(", ") || "none"}`);
  for (const r of uniqueResults.filter((r) => !r.passed)) {
    console.error(`  ✗ ${r.id}: ${r.reason}`);
  }
  process.exit(1);
}

console.log("\n✅ LAUNCH GATE: PASS — production launch permitted");
console.log(`  ${verdict.passed} passed, ${verdict.failed} failed, ${verdict.skipped} skipped (skips excluded from pass rate)`);
process.exit(0);

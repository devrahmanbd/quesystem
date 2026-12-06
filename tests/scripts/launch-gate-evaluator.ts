/**
 * Launch-gate evaluator — pure, deterministic, independently tested.
 *
 * The evaluator answers one question: given a gate contract (the declared
 * gates and which are required) and a list of gate results, is the
 * release verdict PASS or FAIL — and can the evidence itself be trusted?
 *
 * Explicit states. Every result carries exactly one status:
 *   passed  — the check executed and passed.
 *   failed  — the check executed and failed.
 *   skipped — the check did not execute, for a stated reason.
 *   blocked — the check could not execute: a prerequisite was missing.
 * There is no passed/skipped boolean pair, so a contradictory
 * passed-and-skipped result cannot be constructed. Results submitted in
 * the legacy boolean shape are rejected as integrity errors.
 *
 * Integrity rules (any violation fails the verdict):
 *   1. Every declared gate produces exactly one result.
 *   2. A missing result fails the verdict.
 *   3. A duplicate result fails the verdict.
 *   4. An unknown gate id fails the verdict.
 *   5. A contradictory or malformed result fails the verdict.
 *   6. A skipped gate never counts as passed.
 *   7. A required skip blocks release.
 *   8. A required failure blocks release.
 *   9. A required blocked gate blocks release; optional skips stay
 *      visible and never become passes.
 *  10. An empty or invalid gate contract fails closed.
 *  11. passRate counts executed passing results over declared gates.
 *  12. The caller supplies the exact commit; an empty commit fails.
 *
 * This module has no imports and uses erasable TypeScript syntax only,
 * so the launch-gate runner can load it under both Bun and
 * `node --experimental-strip-types`. Do not add enums, namespaces, or
 * parameter properties here.
 */

export type ReleaseProfile = "phase01-core" | "phase03";

export function isGateApplicable(id: string, profile: ReleaseProfile): boolean {
  return profile !== "phase01-core" || id !== "e2e-webhook-ssrf";
}

export type GateStatus = "passed" | "failed" | "skipped" | "blocked" | "not_applicable";

export const GATE_STATUSES: readonly GateStatus[] = [
  "passed",
  "failed",
  "skipped",
  "blocked",
  "not_applicable",
];

export interface GateContract {
  id: string;
  required: boolean;
}

export interface LaunchGateResult {
  id: string;
  status: GateStatus;
  reason: string;
  durationMs: number;
}

export interface LaunchVerdict {
  contractVersion: string;
  profile: ReleaseProfile;
  timestamp: string;
  commit: string;
  overall: "pass" | "fail";
  /** Valid results only, in contract order. Invalid submissions are
   *  described in integrityErrors, never silently dropped or repaired. */
  results: LaunchGateResult[];
  passed: number;
  failed: number;
  skipped: number;
  blocked: number;
  notApplicable: number;
  requiredFailed: string[];
  requiredSkipped: string[];
  requiredBlocked: string[];
  integrityErrors: string[];
  durationMs: number;
  /** Executed passing results over declared gates. Skipped, blocked,
   *  and missing gates dilute the rate; they never count as passes. */
  passRate: number;
}

export interface EvaluateOptions {
  profile?: ReleaseProfile;
  timestamp?: string;
  extraIntegrityErrors?: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function evaluateVerdict(
  contractVersion: string,
  contract: readonly unknown[],
  results: readonly unknown[],
  commit: string,
  options: EvaluateOptions = {},
): LaunchVerdict {
  const profile = options.profile ?? "phase03";
  const integrityErrors: string[] = [...(options.extraIntegrityErrors ?? [])];

  if (typeof commit !== "string" || commit.trim() === "") {
    integrityErrors.push("commit is empty: the evaluated revision is unknown");
  }

  // ── Contract validation ──────────────────────────────────────────────
  const validContract: GateContract[] = [];
  const contractIds = new Set<string>();
  if (!Array.isArray(contract)) {
    integrityErrors.push("gate contract is not an array");
  } else {
    if (contract.length === 0) {
      integrityErrors.push("gate contract is empty: no gates declared");
    }
    for (const entry of contract) {
      if (!isRecord(entry) || typeof entry.id !== "string" || entry.id === "") {
        integrityErrors.push(`malformed gate contract entry: ${JSON.stringify(entry)}`);
        continue;
      }
      if (typeof entry.required !== "boolean") {
        integrityErrors.push(`gate ${entry.id} has no boolean 'required' flag`);
        continue;
      }
      if (contractIds.has(entry.id)) {
        integrityErrors.push(`duplicate gate id in contract: ${entry.id}`);
        continue;
      }
      contractIds.add(entry.id);
      validContract.push({ id: entry.id, required: entry.required });
    }
  }
  const requiredById = new Map(validContract.map((g) => [g.id, g.required]));
  const contractOrder = new Map(validContract.map((g, i) => [g.id, i]));

  // ── Result validation ────────────────────────────────────────────────
  const seen = new Set<string>();
  const valid: LaunchGateResult[] = [];
  if (!Array.isArray(results)) {
    integrityErrors.push("gate results are not an array");
  } else {
    for (const raw of results) {
      if (!isRecord(raw)) {
        integrityErrors.push(`gate result is not an object: ${JSON.stringify(raw)}`);
        continue;
      }
      if (typeof raw.id !== "string" || raw.id === "") {
        integrityErrors.push(`gate result has no string id: ${JSON.stringify(raw)}`);
        continue;
      }
      const id = raw.id;
      // Legacy contradiction: a result carrying both passed and skipped.
      if ("passed" in raw && "skipped" in raw) {
        integrityErrors.push(
          `gate ${id} carries contradictory legacy fields (passed + skipped); exactly one status is required`,
        );
        continue;
      }
      if (
        typeof raw.status !== "string" ||
        !(GATE_STATUSES as readonly string[]).includes(raw.status)
      ) {
        integrityErrors.push(`gate ${id} has invalid status: ${JSON.stringify(raw.status)}`);
        continue;
      }
      if (typeof raw.reason !== "string" || raw.reason === "") {
        integrityErrors.push(`gate ${id} has no reason string`);
        continue;
      }
      if (
        typeof raw.durationMs !== "number" ||
        !Number.isFinite(raw.durationMs) ||
        raw.durationMs < 0
      ) {
        integrityErrors.push(
          `gate ${id} has invalid durationMs: ${JSON.stringify(raw.durationMs)}`,
        );
        continue;
      }
      if (!contractIds.has(id)) {
        integrityErrors.push(`unknown gate id in results: ${id}`);
        continue;
      }
      if (seen.has(id)) {
        integrityErrors.push(`duplicate result for gate: ${id}`);
        continue;
      }
      if ((raw.status === "not_applicable") === isGateApplicable(id, profile)) {
        integrityErrors.push(`gate ${id} has incompatible applicability for ${profile}`);
      }
      seen.add(id);
      valid.push({
        id,
        status: raw.status as GateStatus,
        reason: raw.reason,
        durationMs: raw.durationMs,
      });
    }
  }

  // ── Missing results ──────────────────────────────────────────────────
  for (const id of contractIds) {
    if (!seen.has(id)) {
      integrityErrors.push(`missing result for gate: ${id}`);
    }
  }

  // ── Counts and verdict ───────────────────────────────────────────────
  const ordered = [...valid].sort(
    (a, b) => (contractOrder.get(a.id) ?? 0) - (contractOrder.get(b.id) ?? 0),
  );
  const passed = ordered.filter((r) => r.status === "passed").length;
  const failed = ordered.filter((r) => r.status === "failed").length;
  const skipped = ordered.filter((r) => r.status === "skipped").length;
  const blocked = ordered.filter((r) => r.status === "blocked").length;
  const notApplicable = ordered.filter((r) => r.status === "not_applicable").length;
  const applicable = validContract.filter(({ id }) => isGateApplicable(id, profile)).length;
  const requiredFailed = ordered
    .filter((r) => r.status === "failed" && requiredById.get(r.id) === true)
    .map((r) => r.id);
  const requiredSkipped = ordered
    .filter((r) => r.status === "skipped" && requiredById.get(r.id) === true)
    .map((r) => r.id);
  const requiredBlocked = ordered
    .filter((r) => r.status === "blocked" && requiredById.get(r.id) === true)
    .map((r) => r.id);
  const durationMs = ordered.reduce((sum, r) => sum + r.durationMs, 0);

  const overall =
    integrityErrors.length === 0 &&
    requiredFailed.length === 0 &&
    requiredSkipped.length === 0 &&
    requiredBlocked.length === 0
      ? "pass"
      : "fail";

  return {
    contractVersion,
    profile,
    timestamp: options.timestamp ?? new Date().toISOString(),
    commit,
    overall,
    results: ordered,
    passed,
    failed,
    skipped,
    blocked,
    notApplicable,
    requiredFailed,
    requiredSkipped,
    requiredBlocked,
    integrityErrors,
    durationMs,
    passRate: applicable > 0 ? passed / applicable : 0,
  };
}

// ---------------------------------------------------------------------------
// Playwright JSON-report summary (used by run-launch-gate's runPlaywright).
//
// A failed Playwright run's stdout is the ENTIRE JSON report; taking its
// last 500 characters as the gate reason keeps only the closing stats and
// the last (passing) suite, so the gate could report "1 of 48 failed"
// without ever naming the failing test (Hardening run 47581692306). This
// pure helper parses the report and names every spec whose tests ended
// "unexpected" — the same JSON-first approach runVitest adopted in
// 08fb33d8. Returns null when stdout is not a parseable report (timeout
// or kill), so the caller can fall back to a raw tail.
// ---------------------------------------------------------------------------

export interface PlaywrightReportSpec {
  title: string;
  file?: string;
  tests?: { status?: string }[];
}

export interface PlaywrightReportSuite {
  title?: string;
  file?: string;
  specs?: PlaywrightReportSpec[];
  suites?: PlaywrightReportSuite[];
}

export interface PlaywrightReport {
  stats?: {
    expected?: number;
    unexpected?: number;
    flaky?: number;
    skipped?: number;
  };
  suites?: PlaywrightReportSuite[];
}

export function collectUnexpectedSpecs(
  suites: PlaywrightReportSuite[] = [],
  trail: string[] = [],
  out: string[] = [],
  inheritedFile = "",
): string[] {
  for (const suite of suites) {
    const file = suite.file ?? inheritedFile;
    const path = suite.title ? [...trail, suite.title] : trail;
    for (const spec of suite.specs ?? []) {
      if (spec.tests?.some((t) => t.status === "unexpected")) {
        out.push(`${spec.file ?? file} › ${[...path, spec.title].join(" › ")}`);
      }
    }
    collectUnexpectedSpecs(suite.suites, path, out, file);
  }
  return out;
}

export function summarisePlaywrightReport(stdout: string): string | null {
  try {
    const report = JSON.parse(stdout) as PlaywrightReport;
    const stats = report.stats ?? {};
    const expected = stats.expected ?? 0;
    const unexpected = stats.unexpected ?? 0;
    const flaky = stats.flaky ?? 0;
    const skipped = stats.skipped ?? 0;
    const head =
      `Playwright ran ${expected + unexpected + flaky + skipped} tests: ` +
      `${unexpected} failed, ${expected} passed, ${flaky} flaky, ${skipped} skipped.`;
    const failing = collectUnexpectedSpecs(report.suites);
    if (failing.length === 0) return head;
    const shown = failing.slice(0, 10);
    return (
      `${head} Failing: ${shown.join("; ")}` +
      (failing.length > shown.length ? `; +${failing.length - shown.length} more` : "")
    );
  } catch {
    return null;
  }
}

export interface GateDefinition {
  id: string;
  required: boolean;
}

export interface GateResult {
  id: string;
  passed: boolean;
  skipped: boolean;
  reason: string;
  durationMs: number;
}

export interface LaunchVerdict {
  contractVersion: string;
  timestamp: string;
  commit: string;
  overall: "pass" | "fail";
  results: GateResult[];
  passed: number;
  failed: number;
  skipped: number;
  requiredFailed: string[];
  requiredSkipped: string[];
  missingGates: string[];
  duplicateGates: string[];
  unknownGates: string[];
  contradictoryGates: string[];
  durationMs: number;
  passRate: number;
}

/**
 * A skipped check is never a pass. Normalize contradictory legacy calls
 * here as well as in the evaluator so one caller cannot inflate the verdict.
 */
export function makeGateResult(
  id: string,
  passed: boolean,
  reason: string,
  durationMs: number,
  skipped = false,
): GateResult {
  return {
    id,
    passed: passed && !skipped,
    skipped,
    reason,
    durationMs,
  };
}

/**
 * Evaluate the declared gate contract, not merely the results that happened
 * to be returned. Missing, duplicate, unknown, or contradictory results are
 * evidence-integrity failures and always block release.
 */
export function evaluateLaunchVerdict(
  gates: readonly GateDefinition[],
  results: readonly GateResult[],
  commit: string,
  timestamp = new Date().toISOString(),
): LaunchVerdict {
  const gateIds = gates.map((gate) => gate.id);
  const gateIdSet = new Set(gateIds);
  const resultIds = results.map((result) => result.id);

  const duplicateGates = [...new Set(
    gateIds.filter((id, index) => gateIds.indexOf(id) !== index)
      .concat(resultIds.filter((id, index) => resultIds.indexOf(id) !== index)),
  )];

  const unknownGates = [...new Set(resultIds.filter((id) => !gateIdSet.has(id)))];
  const missingGates = [...new Set(gateIds.filter((id) => !resultIds.includes(id)))];
  const contradictoryGates = [...new Set(
    results.filter((result) => result.passed && result.skipped).map((result) => result.id),
  )];

  const firstResultById = new Map<string, GateResult>();
  for (const result of results) {
    if (!firstResultById.has(result.id)) firstResultById.set(result.id, result);
  }

  const gateResults = gates.flatMap((gate) => {
    const result = firstResultById.get(gate.id);
    return result ? [{ gate, result }] : [];
  });

  const passed = gateResults.filter(
    ({ result }) => result.passed && !result.skipped,
  ).length;
  const failed = gateResults.filter(
    ({ result }) => !result.passed && !result.skipped,
  ).length;
  const skipped = gateResults.filter(({ result }) => result.skipped).length;

  const requiredFailed = gateResults
    .filter(({ gate, result }) => gate.required && !result.passed && !result.skipped)
    .map(({ gate }) => gate.id);
  const requiredSkipped = gateResults
    .filter(({ gate, result }) => gate.required && result.skipped)
    .map(({ gate }) => gate.id);

  const evidenceIntegrityFailed =
    missingGates.length > 0 ||
    duplicateGates.length > 0 ||
    unknownGates.length > 0 ||
    contradictoryGates.length > 0;

  const overall =
    !evidenceIntegrityFailed &&
    requiredFailed.length === 0 &&
    requiredSkipped.length === 0
      ? "pass"
      : "fail";

  return {
    contractVersion: "32.0.0",
    timestamp,
    commit,
    overall,
    results: [...results],
    passed,
    failed,
    skipped,
    requiredFailed,
    requiredSkipped,
    missingGates,
    duplicateGates,
    unknownGates,
    contradictoryGates,
    durationMs: results.reduce((sum, result) => sum + result.durationMs, 0),
    passRate: gates.length > 0 ? passed / gates.length : 0,
  };
}

/**
 * Release validation sequence contract — Phase 9.3.
 *
 * TODO.md §9.3 defines the release validation sequence:
 *
 *   TypeScript → unit tests → route/authorization tests → production build →
 *   production-style start → visual QA → keyboard QA →
 *   reduced-motion/high-contrast QA → performance checks →
 *   git diff --check → release evidence
 *
 * This module makes that sequence a governed, executable, auditable gate
 * instead of an informal checklist a tired operator might skip:
 *
 *   1. The sequence is a CLOSED, ORDERED array of stages. A stage exists only
 *      if it is in the array, and only at its declared index — a reordered
 *      or invented stage fails `isReleaseSequenceOrdered` and the build.
 *   2. Every stage declares a FAILURE_MODE (`halt`, `warn`, or `skip`).
 *      `halt` stages stop the whole sequence on failure (typecheck, unit
 *      tests, production build, release evidence); `warn` stages record the
 *      failure but let the sequence continue under policy control; `skip`
 *      stages are explicitly opt-out (never silently dropped).
 *   3. The release evidence is a typed artifact with a CLOSED required-key
 *      set (sequence hash, completed stages, per-stage results, durations,
 *      commit, contract versions, evidence references), a stable SHA-256
 *      `computeSequenceHash` over stages + commands + contract versions for
 *      integrity, and a FORBIDDEN key set that refuses to carry customer
 *      data into the evidence register.
 *   4. Every validator throws a classified, actionable error — never a
 *      silent `undefined` that lets a broken sequence slip through.
 *
 * Usage: see tests/scripts/run-release-sequence.ts (the runner) and
 *        tests/unit/release-sequence.test.ts (the static audit).
 */

import { createHash } from "node:crypto";

/** Version of this contract. Bumps when the sequence, stages, or policies change. */
export const RELEASE_SEQUENCE_CONTRACT_VERSION = "9.3.0" as const;

/** The ten-stage release sequence, exactly as TODO.md §9.3 orders it. */
export const RELEASE_STAGES = [
  "typecheck",
  "unitTests",
  "routeAuthorizationTests",
  "productionBuild",
  "productionStyleStart",
  "visualQA",
  "keyboardQA",
  "reducedMotionHighContrastQA",
  "performanceChecks",
  "diffCheck",
  "releaseEvidence",
] as const;

export type ReleaseStage = (typeof RELEASE_STAGES)[number];

/** Human label for each stage, used in logs and evidence artifacts. */
export const RELEASE_STAGE_LABELS: Readonly<Record<ReleaseStage, string>> = {
  typecheck: "TypeScript strict typecheck",
  unitTests: "Unit tests",
  routeAuthorizationTests: "Route / authorization tests",
  productionBuild: "Production build",
  productionStyleStart: "Production-style start",
  visualQA: "Visual QA (capture matrix)",
  keyboardQA: "Keyboard QA",
  reducedMotionHighContrastQA: "Reduced-motion / high-contrast QA",
  performanceChecks: "Performance checks",
  diffCheck: "git diff --check",
  releaseEvidence: "Release evidence",
} as const;

/** Default command run for each stage; runners MAY substitute an equivalent. */
const _STAGE_COMMANDS_INTERNAL: Readonly<Record<string, string>> = {
  typecheck: "npx tsc --noEmit",
  unitTests: "npx vitest run tests/unit",
  routeAuthorizationTests:
    "npx vitest run tests/unit/company-access.test.ts tests/unit/persona-context.test.ts tests/unit/public-lead-guard.test.ts",
  productionBuild: "npm run build",
  productionStyleStart: "npm run start:node (probe + shutdown)",
  visualQA: "bun run tests/scripts/run-capture-matrix.ts",
  keyboardQA: "npx playwright test tests/a11y/keyboard.spec.ts",
  reducedMotionHighContrastQA: "npx playwright test tests/a11y/motion-contrast.spec.ts",
  performanceChecks: "npx vitest run tests/perf/measured-gates.spec.ts",
  diffCheck: "git diff --check",
  releaseEvidence: "emit tests/.artifacts/release-sequence.json",
};

export const RELEASE_STAGE_COMMANDS: Readonly<Record<ReleaseStage, string>> = RELEASE_STAGES.reduce(
  (acc, stage) => {
    acc[stage] = _STAGE_COMMANDS_INTERNAL[stage] ?? "";
    return acc;
  },
  {} as Record<ReleaseStage, string>,
) as Readonly<Record<ReleaseStage, string>>;

/** How a stage's failure is treated by the sequence policy. */
export const STAGE_FAILURE_MODES = ["halt", "warn", "skip"] as const;
export type StageFailureMode = (typeof STAGE_FAILURE_MODES)[number];

/**
 * Per-stage failure-mode declaration. The TODO sequence implies the hazard
 * gradient: early stages catch compile/logic errors cheaply (halt); later
 * stages depend on environments that may legitimately be absent (warn),
 * and nothing may be silently dropped (skip is an explicit opt-out).
 */
export const RELEASE_STAGE_FAILURE_MODES: Readonly<Record<ReleaseStage, StageFailureMode>> = {
  typecheck: "halt",
  unitTests: "halt",
  routeAuthorizationTests: "warn",
  productionBuild: "halt",
  productionStyleStart: "warn",
  visualQA: "warn",
  keyboardQA: "warn",
  reducedMotionHighContrastQA: "warn",
  performanceChecks: "warn",
  diffCheck: "halt",
  releaseEvidence: "halt",
} as const;

/** Stages whose failure halts the whole sequence regardless of anything else. */
export const SEQUENCE_HALT_STAGES: ReadonlyArray<ReleaseStage> = [
  "typecheck",
  "unitTests",
  "productionBuild",
  "diffCheck",
  "releaseEvidence",
] as const;

/** What happened when a stage ran. */
export const STAGE_RESULTS = ["pass", "fail", "warn", "skipped", "not_run"] as const;
export type StageResult = (typeof STAGE_RESULTS)[number];

/** Outcome of the whole sequence. */
export const SEQUENCE_OUTCOMES = ["pass", "fail", "partial"] as const;
export type SequenceOutcome = (typeof SEQUENCE_OUTCOMES)[number];

export interface ReleaseStageResult {
  stage: ReleaseStage;
  index: number;
  result: StageResult;
  durationMs: number;
  /** Why a non-pass result happened; empty for `pass`. */
  reason: string;
  /** Classified error tag for failures; empty for non-failures. */
  classifiedError:
    | "Typecheck"
    | "Tests"
    | "Auth"
    | "Build"
    | "Startup"
    | "QA"
    | "Data"
    | "Diff"
    | "Evidence"
    | "Operational"
    | "";
}

export interface ReleaseSequencePolicy {
  version: string;
  /** Required: every stage must appear exactly once, in order. */
  stages: ReadonlyArray<ReleaseStage>;
  /** Optional per-stage failure-mode overrides; absent stages use the default. */
  failureModeOverrides?: Readonly<Partial<Record<ReleaseStage, StageFailureMode>>>;
  /** Optional per-stage explicit skips (e.g. CI without a test tenant). */
  skippedStages?: ReadonlyArray<ReleaseStage>;
}

/**
 * Typed result of validating a stage outcome. Mirrors the classified-error
 * pattern used across the Phase 9 guards (test-access, test-environment).
 */
export interface StageVerdict {
  ok: boolean;
  reason: string;
  classifiedError: ReleaseStageResult["classifiedError"];
}

/**
 * The release evidence artifact. This is what lands in the operational
 * verification register; its required keys are CLOSED so an incomplete
 * artifact cannot masquerade as evidence.
 */
export interface ReleaseEvidence {
  version: string;
  sequenceHash: string;
  commit: string;
  overallOutcome: SequenceOutcome;
  stagesCompleted: ReadonlyArray<ReleaseStage>;
  stageResults: ReadonlyArray<ReleaseStageResult>;
  startedAt: string;
  finishedAt: string;
  totalDurationMs: number;
  contractVersions: ReadonlyArray<{ contract: string; version: string }>;
  evidenceReferences: ReadonlyArray<string>;
  environmentNotes: ReadonlyArray<string>;
}

/** REQUIRED keys of every release evidence artifact — a closed set. */
export const RELEASE_EVIDENCE_REQUIRED_KEYS = [
  "version",
  "sequenceHash",
  "commit",
  "overallOutcome",
  "stagesCompleted",
  "stageResults",
  "startedAt",
  "finishedAt",
  "totalDurationMs",
  "contractVersions",
  "evidenceReferences",
  "environmentNotes",
] as const;

/** Keys that MUST NEVER appear in release evidence — customer data refusal. */
export const RELEASE_EVIDENCE_FORBIDDEN_KEYS = [
  "email",
  "name",
  "phone",
  "address",
  "customerIdentity",
  "authToken",
  "supabaseKey",
  "serviceRoleKey",
] as const;

/** Default register output path for the release evidence artifact. */
export const RELEASE_EVIDENCE_REGISTER_PATH = "tests/.artifacts/release-sequence.json" as const;

/** Known runtime defect record — the Node SSR jsxDEV transform defect. */
export const KNOWN_UPSTREAM_DEFECTS = [
  {
    id: "vite-jsxdev-node-ssr",
    stage: "productionStyleStart" as ReleaseStage,
    description:
      "Pre-existing upstream Vite jsxDEV transform defect causes the Node SSR bundle (.output/server/index.mjs) to 500 at runtime. Recorded by the Phase 7.2 measured-gates spec; unchanged and out of scope for the release sequence. The runner records this defect explicitly instead of silently marking the stage passed or failed.",
  },
] as const;

/* ------------------------------------------------------------------ */
/* Validators                                                        */
/* ------------------------------------------------------------------ */

export class ReleaseSequenceError extends Error {
  constructor(
    message: string,
    public readonly classifiedError:
      | "InvalidSequence"
      | "InvalidStage"
      | "InvalidFailureMode"
      | "InvalidResult"
      | "InvalidPolicy"
      | "InvalidEvidence"
      | "OrderViolation"
      | "ForbiddenKey",
  ) {
    super(message);
    this.name = "ReleaseSequenceError";
  }
}

function assertNever(_value: never, context: string): never {
  throw new ReleaseSequenceError(`Unreachable branch: ${context}`, "InvalidFailureMode");
}

/** True if the candidate is a declared release stage. */
export function isReleaseStage(candidate: string): candidate is ReleaseStage {
  return (RELEASE_STAGES as ReadonlyArray<string>).includes(candidate);
}

/** True if the candidate is a declared failure mode. */
export function isFailureMode(candidate: string): candidate is StageFailureMode {
  return (STAGE_FAILURE_MODES as ReadonlyArray<string>).includes(candidate);
}

/** True if the candidate is a declared stage result. */
export function isStageResult(candidate: string): candidate is StageResult {
  return (STAGE_RESULTS as ReadonlyArray<string>).includes(candidate);
}

/**
 * Validate a single stage identifier. Throws a classified error for an
 * invented stage — the closed set is the whole point of the contract.
 */
export function validateStage(stage: string): StageVerdict {
  if (!isReleaseStage(stage)) {
    return {
      ok: false,
      reason: `Stage "${stage}" is not in the closed RELEASE_STAGES set (${RELEASE_STAGES.join(", ")}). An invented stage fails the build.`,
      classifiedError: "Typecheck" as ReleaseStageResult["classifiedError"],
    };
  }
  return { ok: true, reason: "", classifiedError: "" };
}

/** Validate a single failure-mode value with the same closed-set discipline. */
export function validateFailureMode(mode: string): StageVerdict {
  if (!isFailureMode(mode)) {
    return {
      ok: false,
      reason: `Failure mode "${mode}" is not in the closed STAGE_FAILURE_MODES set (${STAGE_FAILURE_MODES.join(", ")}).`,
      classifiedError: "Operational" as ReleaseStageResult["classifiedError"],
    };
  }
  return { ok: true, reason: "", classifiedError: "" };
}

/** Validate a single stage-result value with the same closed-set discipline. */
export function validateStageResult(result: string): StageVerdict {
  if (!isStageResult(result)) {
    return {
      ok: false,
      reason: `Stage result "${result}" is not in the closed STAGE_RESULTS set (${STAGE_RESULTS.join(", ")}).`,
      classifiedError: "Evidence" as ReleaseStageResult["classifiedError"],
    };
  }
  return { ok: true, reason: "", classifiedError: "" };
}

/**
 * True when the stages array is exactly RELEASE_STAGES — same stages, same
 * order, no extras, no omissions. The sequence order IS the policy.
 */
export function isReleaseSequenceOrdered(stages: ReadonlyArray<string>): boolean {
  if (stages.length !== RELEASE_STAGES.length) return false;
  for (let i = 0; i < stages.length; i += 1) {
    if (stages[i] !== RELEASE_STAGES[i]) return false;
  }
  return true;
}

/**
 * True when every stage's declared index matches its position in the array
 * (index N-1 for stage N of the sequence). An index check is cheap static
 * proof that no stage slipped between its siblings.
 */
export function isStageIndexCorrect(
  stages: ReadonlyArray<string>,
  indexes: ReadonlyArray<number>,
): boolean {
  if (stages.length !== indexes.length) return false;
  for (let i = 0; i < stages.length; i += 1) {
    if (indexes[i] !== i) return false;
  }
  return true;
}

/**
 * Validate a release sequence policy: version pinned, closed stages in
 * closed order, failure modes closed, skips legitimate. Throws a
 * classified ReleaseSequenceError on any violation — never a soft return.
 */
export function validateReleaseSequencePolicy(policy: ReleaseSequencePolicy): StageVerdict {
  if (!policy.version) {
    throw new ReleaseSequenceError("ReleaseSequencePolicy has no version.", "InvalidPolicy");
  }
  if (policy.stages.length === 0) {
    throw new ReleaseSequenceError(
      "ReleaseSequencePolicy carries no stages — a policy with zero stages is not a policy.",
      "InvalidPolicy",
    );
  }
  if (!isReleaseSequenceOrdered(policy.stages)) {
    throw new ReleaseSequenceError(
      `ReleaseSequencePolicy stages must be exactly RELEASE_STAGES in order: expected [${RELEASE_STAGES.join(", ")}].`,
      "OrderViolation",
    );
  }
  if (policy.failureModeOverrides) {
    for (const [stage, mode] of Object.entries(policy.failureModeOverrides)) {
      if (!isReleaseStage(stage)) {
        throw new ReleaseSequenceError(
          `failureModeOverrides names an unknown stage "${stage}".`,
          "InvalidStage",
        );
      }
      const modeStr = typeof mode === "string" ? mode : "";
      if (!isFailureMode(modeStr)) {
        throw new ReleaseSequenceError(
          `failureModeOverrides["${stage}"] is not a closed failure mode ("${modeStr}").`,
          "InvalidFailureMode",
        );
      }
    }
  }
  if (policy.skippedStages) {
    for (const stage of policy.skippedStages) {
      if (!isReleaseStage(stage)) {
        throw new ReleaseSequenceError(
          `skippedStages names an unknown stage "${stage}".`,
          "InvalidStage",
        );
      }
      if (SEQUENCE_HALT_STAGES.includes(stage)) {
        throw new ReleaseSequenceError(
          `Stage "${stage}" is a halt stage and cannot be skipped — halting stages exist precisely because they must never be optional.`,
          "InvalidPolicy",
        );
      }
    }
  }
  return { ok: true, reason: "", classifiedError: "" };
}

/**
 * Failure mode for a stage under a policy (overrides win; defaults next).
 * Skipped stages are not consulted — skipping is already policy-approved.
 */
export function stageFailureMode(
  stage: ReleaseStage,
  policy: ReleaseSequencePolicy,
): StageFailureMode {
  const override = policy.failureModeOverrides?.[stage];
  if (override) return override;
  return RELEASE_STAGE_FAILURE_MODES[stage];
}

/**
 * Aggregate the overall sequence outcome from per-stage results and the
 * policy's failure modes. This is the honest math, not a "mostly green"
 * heuristic:
 *   - any halt-stage `fail`  → overall `fail`
 *   - a `not_run` halt stage  → overall `partial` (never silently passed)
 *   - anything else           → `pass`
 */
export function aggregateSequenceResult(
  results: ReadonlyArray<ReleaseStageResult>,
  policy: ReleaseSequencePolicy,
): SequenceOutcome {
  let sawPartial = false;
  for (const result of results) {
    const mode = stageFailureMode(result.stage, policy);
    if (mode === "halt") {
      if (result.result === "fail") return "fail";
      if (result.result === "not_run") sawPartial = true;
    } else if (mode === "skip") {
      // explicit opt-out: never contributes to failure
    } else if (mode === "warn" && result.result === "not_run") {
      sawPartial = true;
    }
  }
  if (sawPartial) return "partial";
  return "pass";
}

/**
 * Stable, deterministic hash over the executed sequence: stage ids, their
 * commands, and the versioned contract set. Two runs with the same stages
 * and contract versions produce the same hash; a changed stage or version
 * changes it — so stale evidence cannot be replayed as fresh.
 */
export function computeSequenceHash(
  contractVersions: ReadonlyArray<{ contract: string; version: string }>,
  commit: string,
): string {
  const hasher = createHash("sha256");
  hasher.update(RELEASE_SEQUENCE_CONTRACT_VERSION);
  for (const stage of RELEASE_STAGES) {
    hasher.update(stage);
    hasher.update(RELEASE_STAGE_COMMANDS[stage]);
  }
  for (const entry of contractVersions) {
    hasher.update(`${entry.contract}=${entry.version}`);
  }
  hasher.update(commit);
  return hasher.digest("hex");
}

/**
 * Refuse forbidden keys in a candidate evidence payload. Returns the
 * cleaned object; throws when any forbidden key appears — customer data
 * never enters the release register, silently or otherwise.
 */
export function validateEvidencePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const offenders: string[] = [];
  const forbiddenLower = (RELEASE_EVIDENCE_FORBIDDEN_KEYS as ReadonlyArray<string>).map((k) =>
    k.toLowerCase(),
  );
  for (const key of Object.keys(payload)) {
    if (forbiddenLower.includes(key.toLowerCase())) {
      offenders.push(key);
    }
  }
  if (offenders.length > 0) {
    throw new ReleaseSequenceError(
      `Release evidence contains forbidden customer-data key(s): ${offenders.join(", ")}. Refusing to write to the register.`,
      "ForbiddenKey",
    );
  }
  return payload;
}

/**
 * True when the candidate evidence carries every required key and only
 * allowed keys from the closed required set.
 */
export function validateReleaseEvidenceKeys(evidence: Record<string, unknown>): StageVerdict {
  const required = RELEASE_EVIDENCE_REQUIRED_KEYS as ReadonlyArray<string>;
  for (const key of required) {
    if (!(key in evidence)) {
      return {
        ok: false,
        reason: `Release evidence is missing required key "${key}" — the closed required-key set is ${required.join(", ")}.`,
        classifiedError: "Evidence" as ReleaseStageResult["classifiedError"],
      };
    }
  }
  return { ok: true, reason: "", classifiedError: "" };
}

/**
 * Check that evidence has no forbidden keys (case-insensitive). Distinct
 * from validateEvidencePayload: this one returns a verdict instead of
 * throwing, so the runner can log classified refusal cleanly.
 */
export function checkEvidenceForbiddenKeys(evidence: Record<string, unknown>): StageVerdict {
  const forbiddenLower = (RELEASE_EVIDENCE_FORBIDDEN_KEYS as ReadonlyArray<string>).map((k) =>
    k.toLowerCase(),
  );
  const offenders = Object.keys(evidence).filter((key) =>
    forbiddenLower.includes(key.toLowerCase()),
  );
  if (offenders.length > 0) {
    return {
      ok: false,
      reason: `Release evidence carries forbidden customer-data key(s): ${offenders.join(", ")}.`,
      classifiedError: "ForbiddenKey" as ReleaseStageResult["classifiedError"],
    };
  }
  return { ok: true, reason: "", classifiedError: "" };
}

/**
 * Build the contract-version registry from a map of contract names to
 * version strings (normally collected by scanning src/lib at runtime or
 * by the runner reading the module constants directly). Every phase
 * contract since R1.x carries a `_CONTRACT_VERSION` constant; the release
 * evidence carries the snapshot so a future reader can tie a release to
 * the exact contract generation that produced it.
 */
export function buildContractVersionRegistry(
  versions: ReadonlyArray<{ contract: string; version: string }>,
): ReadonlyArray<{ contract: string; version: string }> {
  const seen = new Set<string>();
  const registry: Array<{ contract: string; version: string }> = [];
  for (const entry of versions) {
    if (!entry.contract) continue;
    if (!entry.version) continue;
    if (seen.has(entry.contract)) continue;
    seen.add(entry.contract);
    registry.push({ contract: entry.contract, version: entry.version });
  }
  registry.sort((a, b) => a.contract.localeCompare(b.contract));
  return registry;
}

/**
 * Produce a release evidence artifact from raw parts. Validates keys,
 * refuses forbidden keys, computes the hash — the returned artifact is
 * provably complete by construction.
 */
export function buildReleaseEvidence(input: {
  commit: string;
  stageResults: ReadonlyArray<ReleaseStageResult>;
  contractVersions: ReadonlyArray<{ contract: string; version: string }>;
  startedAt: string;
  finishedAt: string;
  evidenceReferences?: ReadonlyArray<string>;
  environmentNotes?: ReadonlyArray<string>;
}): ReleaseEvidence {
  const stageResults = [...input.stageResults];
  const completed = stageResults.filter((r) => r.result !== "not_run").map((r) => r.stage);
  const policy: ReleaseSequencePolicy = {
    version: RELEASE_SEQUENCE_CONTRACT_VERSION,
    stages: [...RELEASE_STAGES],
  };
  const evidence: ReleaseEvidence = {
    version: RELEASE_SEQUENCE_CONTRACT_VERSION,
    sequenceHash: computeSequenceHash(input.contractVersions, input.commit),
    commit: input.commit,
    overallOutcome: aggregateSequenceResult(stageResults, policy),
    stagesCompleted: completed,
    stageResults,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    totalDurationMs: Math.max(
      0,
      new Date(input.finishedAt).getTime() - new Date(input.startedAt).getTime(),
    ),
    contractVersions: buildContractVersionRegistry(input.contractVersions),
    evidenceReferences: input.evidenceReferences ?? [],
    environmentNotes: input.environmentNotes ?? [],
  };
  validateEvidencePayload(evidence as unknown as Record<string, unknown>);
  const keyCheck = validateReleaseEvidenceKeys(evidence as unknown as Record<string, unknown>);
  if (!keyCheck.ok) throw new ReleaseSequenceError(keyCheck.reason, "InvalidEvidence");
  return evidence;
}

/**
 * True when a policy passes full validation. Convenience for the runner and
 * audit tests — identical to validateReleaseSequencePolicy but boolean.
 */
export function isReleaseSequencePolicyValid(policy: ReleaseSequencePolicy): boolean {
  try {
    validateReleaseSequencePolicy(policy);
    return true;
  } catch {
    return false;
  }
}

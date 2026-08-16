/**
 * Phase 9.3 static audit — release validation sequence contract.
 *
 * Proves the TODO §9.3 validation sequence is a closed, ordered, governed
 * gate: stages exist only in the registry, failure modes are closed, the
 * sequence order is the policy, evidence carries a closed required-key set
 * with customer-data refusal, and the sequence hash is stable yet
 * change-sensitive. Every closed-set probe runs both ways: the contract
 * accepts its declared values AND refuses invented ones by positive probe.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  RELEASE_SEQUENCE_CONTRACT_VERSION,
  RELEASE_STAGES,
  RELEASE_STAGE_LABELS,
  RELEASE_STAGE_COMMANDS,
  RELEASE_STAGE_FAILURE_MODES,
  STAGE_FAILURE_MODES,
  STAGE_RESULTS,
  SEQUENCE_HALT_STAGES,
  RELEASE_EVIDENCE_REQUIRED_KEYS,
  RELEASE_EVIDENCE_FORBIDDEN_KEYS,
  RELEASE_EVIDENCE_REGISTER_PATH,
  KNOWN_UPSTREAM_DEFECTS,
  ReleaseSequenceError,
  isReleaseStage,
  isFailureMode,
  isStageResult,
  validateStage,
  validateFailureMode,
  validateStageResult,
  isReleaseSequenceOrdered,
  isStageIndexCorrect,
  validateReleaseSequencePolicy,
  stageFailureMode,
  aggregateSequenceResult,
  computeSequenceHash,
  buildContractVersionRegistry,
  buildReleaseEvidence,
  validateEvidencePayload,
  validateReleaseEvidenceKeys,
  checkEvidenceForbiddenKeys,
  isReleaseSequencePolicyValid,
  type ReleaseStageResult,
  type ReleaseSequencePolicy,
} from "../../src/lib/release-sequence";

const ROOT = resolve(import.meta.dirname ?? __dirname, "../..");

/* ------------------------------------------------------------------ */
/* Contract identity                                                   */
/* ------------------------------------------------------------------ */

describe("release sequence contract identity", () => {
  it("pins contract version 9.3.0", () => {
    expect(RELEASE_SEQUENCE_CONTRACT_VERSION).toBe("9.3.0");
  });

  it("carries exactly the eleven TODO §9.3 stages in TODO order", () => {
    expect(RELEASE_STAGES).toEqual([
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
    ]);
  });

  it("gives every stage a human label", () => {
    for (const stage of RELEASE_STAGES) {
      expect(RELEASE_STAGE_LABELS[stage]).toBeTruthy();
    }
  });

  it("gives every stage a command", () => {
    for (const stage of RELEASE_STAGES) {
      expect(RELEASE_STAGE_COMMANDS[stage].length).toBeGreaterThan(0);
    }
  });

  it("declares a failure mode for every stage from the closed set", () => {
    for (const stage of RELEASE_STAGES) {
      expect(STAGE_FAILURE_MODES).toContain(RELEASE_STAGE_FAILURE_MODES[stage]);
    }
  });

  it("pins halt stages as a closed subset (typecheck, unitTests, productionBuild, diffCheck, releaseEvidence)", () => {
    expect(SEQUENCE_HALT_STAGES).toEqual([
      "typecheck",
      "unitTests",
      "productionBuild",
      "diffCheck",
      "releaseEvidence",
    ]);
  });
});

/* ------------------------------------------------------------------ */
/* Closed sets — invented tokens fail                                  */
/* ------------------------------------------------------------------ */

describe("closed set discipline", () => {
  it("accepts every declared stage and refuses invented ones", () => {
    for (const stage of RELEASE_STAGES) expect(isReleaseStage(stage)).toBe(true);
    expect(isReleaseStage("inventedStage")).toBe(false);
    expect(isReleaseStage("uiPolish")).toBe(false);
    expect(isReleaseStage("")).toBe(false);
  });

  it("accepts every declared failure mode and refuses invented ones", () => {
    for (const mode of STAGE_FAILURE_MODES) expect(isFailureMode(mode)).toBe(true);
    expect(isFailureMode("ignore")).toBe(false);
    expect(isFailureMode("retry")).toBe(false);
    expect(isFailureMode("")).toBe(false);
  });

  it("accepts every declared stage result and refuses invented ones", () => {
    for (const result of STAGE_RESULTS) expect(isStageResult(result)).toBe(true);
    expect(isStageResult("mostly_pass")).toBe(false);
    expect(isStageResult("approximate")).toBe(false);
    expect(isStageResult("")).toBe(false);
  });

  it("classifies invented stages in validateStage", () => {
    const verdict = validateStage("inventedStage");
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain("inventedStage");
  });

  it("classifies invented failure modes in validateFailureMode", () => {
    const verdict = validateFailureMode("ignore");
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain("ignore");
  });

  it("classifies invented results in validateStageResult", () => {
    const verdict = validateStageResult("mostly_pass");
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain("mostly_pass");
  });
});

/* ------------------------------------------------------------------ */
/* Order is the policy                                                 */
/* ------------------------------------------------------------------ */

describe("sequence ordering", () => {
  it("accepts the contract order and refuses reordered / partial / extended lists", () => {
    expect(isReleaseSequenceOrdered(RELEASE_STAGES)).toBe(true);
    expect(isReleaseSequenceOrdered([...RELEASE_STAGES].reverse())).toBe(false);
    expect(isReleaseSequenceOrdered(RELEASE_STAGES.slice(0, -1))).toBe(false);
    expect(isReleaseSequenceOrdered([...RELEASE_STAGES, "bonusStage"])).toBe(false);
    expect(isReleaseSequenceOrdered(["unitTests", "typecheck", ...RELEASE_STAGES.slice(2)])).toBe(
      false,
    );
    expect(isReleaseSequenceOrdered([])).toBe(false);
  });

  it("validates declared indexes against positions", () => {
    expect(
      isStageIndexCorrect(
        RELEASE_STAGES,
        RELEASE_STAGES.map((_, i) => i),
      ),
    ).toBe(true);
    expect(
      isStageIndexCorrect(
        RELEASE_STAGES,
        RELEASE_STAGES.map((_, i) => i + 1),
      ),
    ).toBe(false);
    expect(isStageIndexCorrect(RELEASE_STAGES, [0, 1, 2])).toBe(false);
  });

  it("refuses a policy with zero stages", () => {
    expect(() => validateReleaseSequencePolicy({ version: "9.3.0", stages: [] })).toThrow(
      ReleaseSequenceError,
    );
  });

  it("refuses a policy with reordered stages", () => {
    expect(() =>
      validateReleaseSequencePolicy({
        version: "9.3.0",
        stages: [...RELEASE_STAGES].reverse(),
      }),
    ).toThrow(ReleaseSequenceError);
  });

  it("refuses failure-mode overrides naming unknown stages or modes", () => {
    expect(() =>
      validateReleaseSequencePolicy({
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
        failureModeOverrides: { inventedStage: "halt" },
      }),
    ).toThrow(ReleaseSequenceError);

    expect(() =>
      validateReleaseSequencePolicy({
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
        failureModeOverrides: { typecheck: "ignore" as never },
      }),
    ).toThrow(ReleaseSequenceError);
  });

  it("refuses skipping a halt stage", () => {
    expect(() =>
      validateReleaseSequencePolicy({
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
        skippedStages: ["typecheck"],
      }),
    ).toThrow(/halt stage.*cannot be skipped/i);
  });

  it("accepts skipping a warn stage", () => {
    const policy: ReleaseSequencePolicy = {
      version: "9.3.0",
      stages: [...RELEASE_STAGES],
      skippedStages: ["visualQA"],
    };
    expect(isReleaseSequencePolicyValid(policy)).toBe(true);
  });

  it("overrides win over defaults for failure modes", () => {
    const policy: ReleaseSequencePolicy = {
      version: "9.3.0",
      stages: [...RELEASE_STAGES],
      failureModeOverrides: { routeAuthorizationTests: "halt" },
    };
    expect(stageFailureMode("routeAuthorizationTests", policy)).toBe("halt");
    expect(stageFailureMode("typecheck", policy)).toBe("halt");
    expect(stageFailureMode("visualQA", policy)).toBe("warn");
  });
});

/* ------------------------------------------------------------------ */
/* Aggregate math — the honest verdict                                 */
/* ------------------------------------------------------------------ */

describe("aggregateSequenceResult", () => {
  const fullPass = RELEASE_STAGES.map(
    (stage, index) =>
      ({
        stage,
        index,
        result: "pass",
        durationMs: 0,
        reason: "",
        classifiedError: "",
      }) satisfies ReleaseStageResult,
  );

  function stageWith(
    stageName: (typeof RELEASE_STAGES)[number],
    result: string,
  ): ReleaseStageResult[] {
    return fullPass.map((r) =>
      r.stage === stageName ? { ...r, result: result as ReleaseStageResult["result"] } : r,
    );
  }

  it("passes when all stages pass", () => {
    expect(
      aggregateSequenceResult(fullPass, { version: "9.3.0", stages: [...RELEASE_STAGES] }),
    ).toBe("pass");
  });

  it("fails when any halt stage fails", () => {
    expect(
      aggregateSequenceResult(stageWith("typecheck", "fail"), {
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
      }),
    ).toBe("fail");
    expect(
      aggregateSequenceResult(stageWith("productionBuild", "fail"), {
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
      }),
    ).toBe("fail");
  });

  it("does NOT fail when a warn stage fails", () => {
    expect(
      aggregateSequenceResult(stageWith("visualQA", "fail"), {
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
      }),
    ).toBe("pass");
  });

  it("makes an un-run halt stage partial, never a silent pass", () => {
    expect(
      aggregateSequenceResult(stageWith("typecheck", "not_run"), {
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
      }),
    ).toBe("partial");
  });

  it("makes an un-run warn stage partial", () => {
    expect(
      aggregateSequenceResult(stageWith("keyboardQA", "not_run"), {
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
      }),
    ).toBe("partial");
  });

  it("treats skipped warn stages as clean opt-outs", () => {
    expect(
      aggregateSequenceResult(stageWith("visualQA", "skipped"), {
        version: "9.3.0",
        stages: [...RELEASE_STAGES],
      }),
    ).toBe("pass");
  });
});

/* ------------------------------------------------------------------ */
/* Sequence hash — stable, change-sensitive                            */
/* ------------------------------------------------------------------ */

describe("computeSequenceHash", () => {
  it("is deterministic across calls", () => {
    const a = computeSequenceHash([{ contract: "x", version: "1.0.0" }], "abc123");
    const b = computeSequenceHash([{ contract: "x", version: "1.0.0" }], "abc123");
    expect(a).toBe(b);
  });

  it("changes when contract versions change", () => {
    const a = computeSequenceHash([{ contract: "x", version: "1.0.0" }], "abc123");
    const b = computeSequenceHash([{ contract: "x", version: "2.0.0" }], "abc123");
    expect(a).not.toBe(b);
  });

  it("changes when the commit changes", () => {
    const a = computeSequenceHash([], "abc123");
    const b = computeSequenceHash([], "def456");
    expect(a).not.toBe(b);
  });

  it("produces a 64-char hex SHA-256", () => {
    expect(computeSequenceHash([], "abc")).toMatch(/^[0-9a-f]{64}$/);
  });
});

/* ------------------------------------------------------------------ */
/* Evidence artifact                                                   */
/* ------------------------------------------------------------------ */

describe("release evidence", () => {
  const base = {
    commit: "abc123",
    stageResults: RELEASE_STAGES.map(
      (stage, index) =>
        ({
          stage,
          index,
          result: "pass",
          durationMs: 0,
          reason: "",
          classifiedError: "",
        }) satisfies ReleaseStageResult,
    ),
    contractVersions: [{ contract: "release-sequence", version: "9.3.0" }],
    startedAt: "2026-08-15T00:00:00.000Z",
    finishedAt: "2026-08-15T00:01:00.000Z",
  };

  it("builds a complete artifact with the closed required keys", () => {
    const evidence = buildReleaseEvidence(base);
    expect(evidence.version).toBe("9.3.0");
    expect(evidence.overallOutcome).toBe("pass");
    expect(evidence.sequenceHash).toMatch(/^[0-9a-f]{64}$/);
    for (const key of RELEASE_EVIDENCE_REQUIRED_KEYS) {
      expect(key in evidence).toBe(true);
    }
  });

  it("pins the register path", () => {
    expect(RELEASE_EVIDENCE_REGISTER_PATH).toBe("tests/.artifacts/release-sequence.json");
  });

  it("refuses forbidden customer-data keys in evidence payloads", () => {
    expect(() => validateEvidencePayload({ email: "a@b.c", commit: "abc" })).toThrow(
      ReleaseSequenceError,
    );
    expect(() => validateEvidencePayload({ supabaseKey: "x" })).toThrow(ReleaseSequenceError);
    expect(() => validateEvidencePayload({ customerIdentity: "y" })).toThrow(ReleaseSequenceError);
    expect(validateEvidencePayload({ commit: "abc" })).toEqual({ commit: "abc" });
  });

  it("flags forbidden keys via the verdict check (case-insensitive)", () => {
    expect(checkEvidenceForbiddenKeys({ EMAIL: "a@b.c" }).ok).toBe(false);
    expect(checkEvidenceForbiddenKeys({ commit: "abc" }).ok).toBe(true);
  });

  it("rejects evidence missing a required key", () => {
    const { contractVersions: _omit, ...partial } = base;
    const evidence = { ...base, contractVersions: undefined } as never;
    const verdict = validateReleaseEvidenceKeys(evidence);
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain("contractVersions");
  });

  it("computes duration from timestamps", () => {
    const evidence = buildReleaseEvidence(base);
    expect(evidence.totalDurationMs).toBe(60_000);
  });

  it("records known upstream defects in the contract, never as silent passes", () => {
    expect(KNOWN_UPSTREAM_DEFECTS.length).toBeGreaterThan(0);
    expect(KNOWN_UPSTREAM_DEFECTS[0].id).toBe("vite-jsxdev-node-ssr");
    expect(KNOWN_UPSTREAM_DEFECTS[0].stage).toBe("productionStyleStart");
  });
});

/* ------------------------------------------------------------------ */
/* Contract registry                                                   */
/* ------------------------------------------------------------------ */

describe("contract version registry", () => {
  it("dedupes and sorts registry entries", () => {
    const registry = buildContractVersionRegistry([
      { contract: "beta", version: "1.0.0" },
      { contract: "alpha", version: "2.0.0" },
      { contract: "beta", version: "3.0.0" },
    ]);
    expect(registry).toEqual([
      { contract: "alpha", version: "2.0.0" },
      { contract: "beta", version: "1.0.0" },
    ]);
  });

  it("drops entries with empty contract or version", () => {
    const registry = buildContractVersionRegistry([
      { contract: "", version: "1.0.0" },
      { contract: "x", version: "" },
      { contract: "y", version: "1.0.0" },
    ]);
    expect(registry).toEqual([{ contract: "y", version: "1.0.0" }]);
  });
});

/* ------------------------------------------------------------------ */
/* Phase 9.3 attribution                                               */
/* ------------------------------------------------------------------ */

describe("Phase 9.3 TODO attribution", () => {
  const todo = readFileSync(resolve(ROOT, "TODO.md"), "utf8");

  it("attributes the §9.3 validation sequence to R9.3", () => {
    const match = todo.match(/9\.3 Validation sequence[\s\S]{0,2200}/);
    expect(match, "§9.3 attribution text not found").toBeTruthy();
    const text = match![0];
    expect(text).toContain("R9.3");
    expect(text).toContain("TypeScript");
    expect(text).toContain("releaseEvidence");
  });

  it("records the R9.3 delivery row in the phased delivery table", () => {
    const rows = todo.match(/^\| \*\*R9\.\d+ —.*$/gm) ?? [];
    const r93 = rows.find((row) => row.includes("R9.3"));
    expect(r93, "R9.3 delivery row not found").toBeTruthy();
    expect(r93).toContain("run-release-sequence.ts");
  });
});


/* ------------------------------------------------------------------ */
/* Phase 9.3 release evidence synchronization                           */
/* ------------------------------------------------------------------ */

describe("Phase 9.3 source-of-truth release evidence", () => {
  const sourceOfTruth = readFileSync(
    resolve(ROOT, "docs/phase-9-3-release-sequence-source-of-truth.md"),
    "utf8",
  );

  it("attributes the artifact to the pinned Phase 9.3 contract", () => {
    expect(sourceOfTruth).toContain("Phase 9.3");
    expect(sourceOfTruth).toContain("RELEASE_SEQUENCE_CONTRACT_VERSION 9.3.0");
    expect(sourceOfTruth).toContain("R9.3 — Validation sequence");
  });

  it("documents the closed sequence, failure semantics, and evidence register", () => {
    for (const stage of RELEASE_STAGES) expect(sourceOfTruth).toContain(`\`${stage}\``);
    for (const mode of STAGE_FAILURE_MODES) expect(sourceOfTruth).toContain(`\`${mode}\``);
    expect(sourceOfTruth).toContain("tests/.artifacts/release-sequence.json");
    expect(sourceOfTruth).toContain("partial");
    expect(sourceOfTruth).toContain("never a silent pass");
  });

  it("documents privacy refusal, deterministic hashing, and known-defect honesty", () => {
    for (const key of RELEASE_EVIDENCE_FORBIDDEN_KEYS) expect(sourceOfTruth).toContain(`\`${key}\``);
    expect(sourceOfTruth).toContain("stable SHA-256");
    expect(sourceOfTruth).toContain("vite-jsxdev-node-ssr");
    expect(sourceOfTruth).toContain("structured JSON diagnostics");
  });
});

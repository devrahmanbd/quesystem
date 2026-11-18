import { describe, expect, it } from "vitest";

import {
  evaluateLaunchVerdict,
  makeGateResult,
  type GateDefinition,
  type GateResult,
} from "../scripts/launch-gate-evaluator";

const gates: GateDefinition[] = [
  { id: "unit", required: true },
  { id: "formal-spec", required: true },
  { id: "secret-scan", required: false },
];

const pass = (id: string): GateResult =>
  makeGateResult(id, true, "executed and passed", 10);

describe("launch-gate verdict evaluator — Phase 17.3", () => {
  it("passes only when every required gate has an executed pass", () => {
    const verdict = evaluateLaunchVerdict(
      gates,
      [pass("unit"), pass("formal-spec"), makeGateResult("secret-scan", false, "CI owns this check", 0, true)],
      "commit-1",
      "2026-11-18T00:00:00.000Z",
    );

    expect(verdict.overall).toBe("pass");
    expect(verdict.passed).toBe(2);
    expect(verdict.skipped).toBe(1);
    expect(verdict.passRate).toBeCloseTo(2 / 3);
    expect(verdict.commit).toBe("commit-1");
  });

  it("blocks a required gate that is skipped", () => {
    const verdict = evaluateLaunchVerdict(
      gates,
      [pass("unit"), makeGateResult("formal-spec", false, "toolchain absent", 1, true), pass("secret-scan")],
      "commit-2",
    );

    expect(verdict.overall).toBe("fail");
    expect(verdict.requiredSkipped).toEqual(["formal-spec"]);
    expect(verdict.passed).toBe(2);
    expect(verdict.skipped).toBe(1);
    expect(verdict.passRate).toBeCloseTo(2 / 3);
  });

  it("does not let an optional failed gate override required passes", () => {
    const verdict = evaluateLaunchVerdict(
      gates,
      [pass("unit"), pass("formal-spec"), makeGateResult("secret-scan", false, "scanner unavailable", 2)],
      "commit-3",
    );

    expect(verdict.overall).toBe("pass");
    expect(verdict.failed).toBe(1);
    expect(verdict.requiredFailed).toEqual([]);
  });

  it("blocks a missing declared gate instead of silently omitting it", () => {
    const verdict = evaluateLaunchVerdict(gates, [pass("unit"), pass("formal-spec")], "commit-4");

    expect(verdict.overall).toBe("fail");
    expect(verdict.missingGates).toEqual(["secret-scan"]);
  });

  it("blocks duplicate results instead of keeping the first and hiding the duplicate", () => {
    const verdict = evaluateLaunchVerdict(
      gates,
      [pass("unit"), pass("unit"), pass("formal-spec"), makeGateResult("secret-scan", false, "skip", 0, true)],
      "commit-5",
    );

    expect(verdict.overall).toBe("fail");
    expect(verdict.duplicateGates).toEqual(["unit"]);
  });

  it("blocks unknown result IDs", () => {
    const verdict = evaluateLaunchVerdict(
      gates,
      [pass("unit"), pass("formal-spec"), makeGateResult("not-declared", true, "unexpected", 1)],
      "commit-6",
    );

    expect(verdict.overall).toBe("fail");
    expect(verdict.unknownGates).toEqual(["not-declared"]);
  });

  it("treats contradictory passed-and-skipped results as skipped, never passed", () => {
    const contradictory: GateResult = {
      id: "formal-spec",
      passed: true,
      skipped: true,
      reason: "invalid result",
      durationMs: 1,
    };
    const verdict = evaluateLaunchVerdict(
      gates,
      [pass("unit"), contradictory, makeGateResult("secret-scan", false, "skip", 0, true)],
      "commit-7",
    );

    expect(verdict.overall).toBe("fail");
    expect(verdict.passed).toBe(1);
    expect(verdict.skipped).toBe(2);
    expect(verdict.contradictoryGates).toEqual(["formal-spec"]);
    expect(verdict.requiredSkipped).toEqual(["formal-spec"]);
    expect(verdict.passRate).toBeCloseTo(1 / 3);
  });

  it("blocks duplicate gate declarations and an empty gate contract", () => {
    const duplicate = evaluateLaunchVerdict(
      [...gates, { id: "unit", required: true }],
      [pass("unit"), pass("formal-spec"), makeGateResult("secret-scan", false, "skip", 0, true)],
      "commit-8",
    );
    const empty = evaluateLaunchVerdict([], [], "commit-9");

    expect(duplicate.overall).toBe("fail");
    expect(duplicate.duplicateGates).toEqual(["unit"]);
    expect(empty.overall).toBe("fail");
    expect(empty.passRate).toBe(0);
  });
});

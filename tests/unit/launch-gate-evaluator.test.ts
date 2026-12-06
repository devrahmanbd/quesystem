/**
 * Unit tests: launch-gate evaluator (17.3 §3).
 *
 * The evaluator is the trust boundary for release evidence: it must
 * distinguish executed-and-passed from executed-and-failed, skipped,
 * blocked, and invalid evidence — and fail closed on every integrity
 * violation. These tests pin the evaluator's contract with positive
 * controls (verdicts that must pass) and negative controls (verdicts
 * that must fail, including malformed and contradictory input).
 *
 * The property tests at the end generate random contracts and result
 * sets and assert the evaluator's invariants hold for all of them.
 */

import { describe, expect, it } from "vitest";

import {
  collectUnexpectedSpecs,
  evaluateVerdict,
  summarisePlaywrightReport,
} from "../scripts/launch-gate-evaluator";
import type { GateStatus, LaunchGateResult } from "../scripts/launch-gate-evaluator";
import { checkProperty, genBool, genInt, genOneOf } from "./property-harness";

const VERSION = "32.0.0";
const COMMIT = "a".repeat(40);
const TIMESTAMP = "2026-11-18T00:00:00.000Z";

const CONTRACT = [
  { id: "alpha", required: true },
  { id: "beta", required: true },
  { id: "gamma", required: false },
];

function result(
  id: string,
  status: GateStatus,
  overrides: Partial<LaunchGateResult> = {},
): LaunchGateResult {
  return { id, status, reason: "checked", durationMs: 10, ...overrides };
}

describe("evaluateVerdict — passing verdicts", () => {
  it("passes when all required gates pass and an optional gate is skipped", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "skipped")],
      COMMIT,
      { timestamp: TIMESTAMP },
    );
    expect(verdict.overall).toBe("pass");
    expect(verdict.passed).toBe(2);
    expect(verdict.skipped).toBe(1);
    expect(verdict.integrityErrors).toEqual([]);
    expect(verdict.passRate).toBeCloseTo(2 / 3, 10);
  });

  it("passes with a pass rate of 1 when every gate passes", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("pass");
    expect(verdict.passRate).toBe(1);
  });

  it("does not let an optional failure block release, but keeps it visible", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "failed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("pass");
    expect(verdict.failed).toBe(1);
    expect(verdict.requiredFailed).toEqual([]);
    expect(verdict.results.find((r) => r.id === "gamma")?.status).toBe("failed");
  });

  it("does not let an optional blocked gate block release", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "blocked")],
      COMMIT,
    );
    expect(verdict.overall).toBe("pass");
    expect(verdict.blocked).toBe(1);
  });

  it("orders results by contract order regardless of submission order", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("gamma", "passed"), result("beta", "passed"), result("alpha", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("pass");
    expect(verdict.results.map((r) => r.id)).toEqual(["alpha", "beta", "gamma"]);
  });

  it("echoes the commit, contract version, and timestamp", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "passed")],
      COMMIT,
      { timestamp: TIMESTAMP },
    );
    expect(verdict.commit).toBe(COMMIT);
    expect(verdict.contractVersion).toBe(VERSION);
    expect(verdict.timestamp).toBe(TIMESTAMP);
  });
});

describe("evaluateVerdict — blocking verdicts", () => {
  it("fails when a required gate fails", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "failed"), result("beta", "passed"), result("gamma", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.requiredFailed).toEqual(["alpha"]);
  });

  it("fails when a required gate is skipped", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "skipped"), result("gamma", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.requiredSkipped).toEqual(["beta"]);
  });

  it("fails when a required gate is blocked", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "blocked"), result("beta", "passed"), result("gamma", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.requiredBlocked).toEqual(["alpha"]);
  });

  it("never counts a skipped gate as passed", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "skipped"), result("gamma", "skipped")],
      COMMIT,
    );
    expect(verdict.passed).toBe(1);
    expect(verdict.passRate).toBeCloseTo(1 / 3, 10);
  });
});

describe("evaluateVerdict — integrity failures", () => {
  it("fails when a required result is missing", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("gamma", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("missing result for gate: beta");
  });

  it("fails when a result is duplicated", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        result("alpha", "passed"),
        result("alpha", "passed"),
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("duplicate result for gate: alpha");
  });

  it("fails when a result names an unknown gate", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        result("alpha", "passed"),
        result("beta", "passed"),
        result("gamma", "passed"),
        result("delta", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("unknown gate id in results: delta");
  });

  it("fails on a contradictory legacy passed+skipped result", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        { id: "alpha", passed: true, skipped: true },
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("contradictory legacy fields"))).toBe(
      true,
    );
  });

  it("fails on a result carrying both a status and legacy boolean fields", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        { ...result("alpha", "passed"), passed: true, skipped: false },
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("contradictory legacy fields"))).toBe(
      true,
    );
  });

  it("fails on an invalid status value", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        { id: "alpha", status: "maybe", reason: "checked", durationMs: 1 },
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("invalid status"))).toBe(true);
  });

  it("fails on a result with an empty reason", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        result("alpha", "passed", { reason: "" }),
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("no reason string"))).toBe(true);
  });

  it("fails on a negative or non-finite duration", () => {
    const negative = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        result("alpha", "passed", { durationMs: -5 }),
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(negative.overall).toBe("fail");
    expect(negative.integrityErrors.some((e) => e.includes("invalid durationMs"))).toBe(true);

    const nan = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        result("alpha", "passed", { durationMs: Number.NaN }),
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(nan.overall).toBe("fail");
    expect(nan.integrityErrors.some((e) => e.includes("invalid durationMs"))).toBe(true);
  });

  it("fails on a non-object result", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      ["alpha", result("beta", "passed"), result("gamma", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("not an object"))).toBe(true);
  });

  it("fails on a result with no string id", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [
        { status: "passed", reason: "checked", durationMs: 1 },
        result("beta", "passed"),
        result("gamma", "passed"),
      ],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("no string id"))).toBe(true);
  });

  it("fails on an empty gate contract", () => {
    const verdict = evaluateVerdict(VERSION, [], [], COMMIT);
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("gate contract is empty: no gates declared");
    expect(verdict.passRate).toBe(0);
  });

  it("fails when the contract is not an array", () => {
    const verdict = evaluateVerdict(VERSION, null as unknown as readonly unknown[], [], COMMIT);
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("gate contract is not an array");
  });

  it("fails on a duplicate gate id in the contract", () => {
    const verdict = evaluateVerdict(
      VERSION,
      [
        { id: "alpha", required: true },
        { id: "alpha", required: true },
      ],
      [result("alpha", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("duplicate gate id in contract: alpha");
  });

  it("fails on a contract entry without a boolean required flag", () => {
    const verdict = evaluateVerdict(
      VERSION,
      [{ id: "alpha" }, { id: "beta", required: true }],
      [result("alpha", "passed"), result("beta", "passed")],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("no boolean 'required' flag"))).toBe(
      true,
    );
  });

  it("fails when the results are not an array", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      null as unknown as readonly unknown[],
      COMMIT,
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("gate results are not an array");
  });

  it("fails when the commit is empty", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "passed")],
      "  ",
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors.some((e) => e.includes("commit is empty"))).toBe(true);
  });

  it("fails when the caller reports extra integrity errors", () => {
    const verdict = evaluateVerdict(
      VERSION,
      CONTRACT,
      [result("alpha", "passed"), result("beta", "passed"), result("gamma", "passed")],
      COMMIT,
      { extraIntegrityErrors: ["commit could not be determined"] },
    );
    expect(verdict.overall).toBe("fail");
    expect(verdict.integrityErrors).toContain("commit could not be determined");
  });
});

describe("evaluateVerdict — properties", () => {
  const IDS = ["g1", "g2", "g3", "g4", "g5"];
  const statusGen = genOneOf<GateStatus>(["passed", "failed", "skipped", "blocked"]);

  const completeSetGen = (rand: () => number) => {
    const n = genInt(1, 5)(rand);
    const contract = IDS.slice(0, n).map((id) => ({ id, required: genBool(rand) }));
    const results = contract.map((g) => ({
      id: g.id,
      status: statusGen(rand),
      reason: "generated",
      durationMs: genInt(0, 1000)(rand),
    }));
    return { contract, results };
  };

  it("passes exactly when every required gate passed, for any complete valid input", () => {
    checkProperty("verdict-equivalence", completeSetGen, 300, 101, ({ contract, results }) => {
      const verdict = evaluateVerdict(VERSION, contract, results, COMMIT, {
        timestamp: TIMESTAMP,
      });
      expect(verdict.integrityErrors).toEqual([]);
      const allRequiredPassed = contract.every((g) =>
        g.required ? results.find((r) => r.id === g.id)?.status === "passed" : true,
      );
      expect(verdict.overall).toBe(allRequiredPassed ? "pass" : "fail");
      expect(verdict.passed + verdict.failed + verdict.skipped + verdict.blocked).toBe(
        contract.length,
      );
      expect(verdict.passRate).toBeCloseTo(verdict.passed / contract.length, 10);
      expect(verdict.durationMs).toBe(results.reduce((sum, r) => sum + r.durationMs, 0));
    });
  });

  it("always fails when any result is duplicated", () => {
    checkProperty(
      "duplicate-always-fails",
      (rand) => {
        const { contract, results } = completeSetGen(rand);
        const dup = results[genInt(0, results.length - 1)(rand)] as LaunchGateResult;
        return { contract, results: [...results, { ...dup }] };
      },
      200,
      103,
      ({ contract, results }) => {
        const verdict = evaluateVerdict(VERSION, contract, results, COMMIT, {
          timestamp: TIMESTAMP,
        });
        expect(verdict.overall).toBe("fail");
        expect(verdict.integrityErrors.some((e) => e.startsWith("duplicate result"))).toBe(true);
      },
    );
  });

  it("is independent of result submission order", () => {
    checkProperty("order-independence", completeSetGen, 200, 107, ({ contract, results }) => {
      const forward = evaluateVerdict(VERSION, contract, results, COMMIT, {
        timestamp: TIMESTAMP,
      });
      const reversed = evaluateVerdict(VERSION, contract, [...results].reverse(), COMMIT, {
        timestamp: TIMESTAMP,
      });
      expect(reversed).toEqual(forward);
    });
  });
});

describe("release profile applicability", () => {
  const contract = [
    { id: "e2e-webhook-ssrf", required: true },
    { id: "formal-spec", required: true },
  ];

  it("records the Core webhook exclusion separately from executed passes", () => {
    const verdict = evaluateVerdict(
      VERSION,
      contract,
      [result("e2e-webhook-ssrf", "not_applicable"), result("formal-spec", "passed")],
      COMMIT,
      { profile: "phase01-core" },
    );
    expect(verdict).toMatchObject({ overall: "pass", passed: 1, notApplicable: 1 });
  });

  it("keeps the webhook gate required in Phase 03", () => {
    const verdict = evaluateVerdict(
      VERSION,
      contract,
      [result("e2e-webhook-ssrf", "blocked"), result("formal-spec", "passed")],
      COMMIT,
      { profile: "phase03" },
    );
    expect(verdict.requiredBlocked).toEqual(["e2e-webhook-ssrf"]);
    expect(verdict.overall).toBe("fail");
  });

  it("rejects claiming non-applicability for a required or Phase 03 gate", () => {
    const results = [
      result("e2e-webhook-ssrf", "not_applicable"),
      result("formal-spec", "not_applicable"),
    ];
    expect(
      evaluateVerdict(VERSION, contract, results, COMMIT, { profile: "phase01-core" }).overall,
    ).toBe("fail");
    expect(
      evaluateVerdict(VERSION, contract, results, COMMIT, { profile: "phase03" }).overall,
    ).toBe("fail");
  });
});

describe("summarisePlaywrightReport — gate failure reasons name the failing specs", () => {
  const report = JSON.stringify({
    stats: { expected: 47, unexpected: 1, flaky: 0, skipped: 0 },
    suites: [
      {
        title: "tests/e2e/personas.spec.ts",
        file: "tests/e2e/personas.spec.ts",
        suites: [
          {
            title: "Persona: customer",
            specs: [
              {
                title: "customer blocked from /dashboard",
                file: "tests/e2e/personas.spec.ts",
                tests: [{ status: "unexpected" }],
              },
              {
                title: "customer sees /account/bookings",
                file: "tests/e2e/personas.spec.ts",
                tests: [{ status: "expected" }],
              },
            ],
          },
        ],
        specs: [
          {
            title: "sign in: owner",
            file: "tests/e2e/personas.spec.ts",
            tests: [{ status: "flaky" }],
          },
        ],
      },
    ],
  });

  it("names the unexpected spec with its suite trail and reports the counts", () => {
    const summary = summarisePlaywrightReport(report);
    expect(summary).toContain("48 tests: 1 failed, 47 passed, 0 flaky, 0 skipped.");
    expect(summary).toContain(
      "tests/e2e/personas.spec.ts › Persona: customer › customer blocked from /dashboard",
    );
    // A flaky-then-passed spec is not a failure and is not named.
    expect(summary).not.toContain("sign in: owner");
  });

  it("returns just the counts head when nothing is unexpected", () => {
    const summary = summarisePlaywrightReport(
      JSON.stringify({ stats: { expected: 3, unexpected: 0, flaky: 1, skipped: 2 }, suites: [] }),
    );
    expect(summary).toBe("Playwright ran 6 tests: 0 failed, 3 passed, 1 flaky, 2 skipped.");
  });

  it("returns null for non-JSON output so the caller falls back to a raw tail", () => {
    expect(summarisePlaywrightReport("Test timeout of 30000ms exceeded")).toBeNull();
    expect(summarisePlaywrightReport("")).toBeNull();
  });

  it("caps the named failures at 10 and counts the rest", () => {
    const specs = Array.from({ length: 12 }, (_, i) => ({
      title: `spec ${i}`,
      file: "f.spec.ts",
      tests: [{ status: "unexpected" }],
    }));
    const summary = summarisePlaywrightReport(
      JSON.stringify({
        stats: { expected: 0, unexpected: 12, flaky: 0, skipped: 0 },
        suites: [{ title: "f.spec.ts", file: "f.spec.ts", specs }],
      }),
    );
    expect(summary).toContain("spec 9");
    expect(summary).not.toContain("spec 10");
    expect(summary).toContain("+2 more");
  });

  it("collectUnexpectedSpecs walks nested suites in order", () => {
    expect(
      collectUnexpectedSpecs([
        {
          title: "outer",
          file: "a.spec.ts",
          suites: [
            {
              title: "inner",
              specs: [{ title: "deep failure", tests: [{ status: "unexpected" }] }],
            },
          ],
        },
      ]),
    ).toEqual(["a.spec.ts › outer › inner › deep failure"]);
  });
});

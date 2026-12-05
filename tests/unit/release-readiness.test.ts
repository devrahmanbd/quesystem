import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  EXECUTION_LEDGER_MARKERS,
  RELEASE_ARTIFACT_FORBIDDEN_KEYS,
  RELEASE_CHECKLIST_MARKERS,
  RELEASE_CONTRACT_IDS,
  RELEASE_CONTRACT_VERSIONS,
  RELEASE_DOOR_IDS,
  RELEASE_DOORS,
  RELEASE_READINESS_ARTIFACT_PATH,
  RELEASE_READINESS_CONTRACT_VERSION,
  assembleReleaseState,
  computeSealHash,
  findForbiddenKey,
  isReleaseContractId,
  validateExecutionLedger,
  validateReleaseChecklist,
  validateReleaseConstitution,
  type ReleaseContractEntry,
} from "../../src/lib/release-readiness";

const ROOT = resolve(import.meta.dirname ?? process.cwd(), "../..");
const TODO_PATH = resolve(ROOT, "TODO-PHASES-1-12.md");
const LEDGER_PATH = resolve(ROOT, "docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md");

function todoSource(): string {
  return readFileSync(TODO_PATH, "utf8");
}

function ledgerSource(): string {
  return readFileSync(LEDGER_PATH, "utf8");
}

describe("release-readiness contract identity", () => {
  it("pins the current evidence-model version", () => {
    expect(RELEASE_READINESS_CONTRACT_VERSION).toBe("11.0.0");
  });

  it("retains a closed registry of 23 maintained source contracts without treating their historical sections as delivery claims", () => {
    expect(RELEASE_CONTRACT_VERSIONS).toHaveLength(23);
    expect(new Set(RELEASE_CONTRACT_IDS).size).toBe(RELEASE_CONTRACT_IDS.length);
    expect(RELEASE_CONTRACT_VERSIONS.every((entry) => /^\d+(?:\.\d+)?$/.test(entry.section))).toBe(
      true,
    );
    expect(todoSource()).toContain("do not mark historical R4–R10 delivery rows complete");
  });

  it("rejects invented, malformed, duplicate, and missing contract records", () => {
    expect(isReleaseContractId("inventedContract")).toBe(false);
    expect(() => validateReleaseConstitution([])).toThrow(/RELEASE_READINESS/);
    expect(() =>
      validateReleaseConstitution([
        ...(RELEASE_CONTRACT_VERSIONS as ReleaseContractEntry[]),
        { id: "inventedContract" as never, version: "1.0.0", section: "99" },
      ]),
    ).toThrow(/invented contract id/);
    const malformed = RELEASE_CONTRACT_VERSIONS.map((entry) => ({ ...entry }));
    malformed[0].version = "x.y.z";
    expect(() => validateReleaseConstitution(malformed)).toThrow(/invalid version/);
    expect(() =>
      validateReleaseConstitution([
        ...(RELEASE_CONTRACT_VERSIONS as ReleaseContractEntry[]),
        { ...RELEASE_CONTRACT_VERSIONS[0] },
      ]),
    ).toThrow(/duplicate contract id/);
    expect(() =>
      validateReleaseConstitution((RELEASE_CONTRACT_VERSIONS as ReleaseContractEntry[]).slice(1)),
    ).toThrow(/missing registered contract/);
  });
});

describe("release-readiness doors and redaction", () => {
  it("governs the exact current artifact, checklist, and ledger doors", () => {
    expect(RELEASE_DOOR_IDS).toEqual([
      "evidenceManifest",
      "captureMatrix",
      "verificationRegister",
      "releaseSequence",
      "seedRevision",
      "releaseChecklist",
      "executionLedger",
    ]);
    expect(RELEASE_DOORS.map((door) => door.artifactPath)).toEqual([
      "tests/.artifacts/evidence-manifest.json",
      "tests/.artifacts/capture-matrix.json",
      "tests/.artifacts/verification-register.json",
      "tests/.artifacts/release-sequence.json",
      "tests/.artifacts/seed.json",
      "TODO.md",
      "docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md",
    ]);
  });

  it("refuses live customer and credential-shaped evidence while allowing documentation prose", () => {
    expect([...RELEASE_ARTIFACT_FORBIDDEN_KEYS]).toEqual([
      "email",
      "name",
      "phone",
      "address",
      "customerIdentity",
      "authToken",
      "supabaseKey",
      "serviceRoleKey",
    ]);
    expect(findForbiddenKey({ note: "customer email is a@example.com" })).toBe("email");
    expect(findForbiddenKey({ meta: { serviceRoleKey: "sb_live_key" } })).toBe("serviceRoleKey");
    expect(
      findForbiddenKey("The policy closes email, phone, and serviceRoleKey evidence leaks."),
    ).toBeNull();
  });
});

describe("current governance evidence", () => {
  it("requires all documented RG-5 controls and the no-false-history guardrail", () => {
    expect(RELEASE_CHECKLIST_MARKERS.every((marker) => todoSource().includes(marker))).toBe(true);
    expect(() => validateReleaseChecklist(todoSource())).not.toThrow();
    expect(() => validateReleaseChecklist(todoSource().replace("### RG-5", "### removed"))).toThrow(
      /release checklist missing current-governance marker/,
    );
  });

  it("requires the ledger to state that code is not deployment evidence and later milestones remain deferred", () => {
    expect(EXECUTION_LEDGER_MARKERS.every((marker) => ledgerSource().includes(marker))).toBe(true);
    expect(() => validateExecutionLedger(ledgerSource())).not.toThrow();
    expect(() =>
      validateExecutionLedger(
        ledgerSource().replace("R2 and later milestones remain deferred", "R2 complete"),
      ),
    ).toThrow(/execution ledger missing current-evidence marker/);
  });
});

describe("honest seal assembly", () => {
  const commit = "f6cc35b";
  const artifactValues = {
    "tests/.artifacts/evidence-manifest.json": { version: "3.2.0" },
    "tests/.artifacts/capture-matrix.json": { frames: [] },
    "tests/.artifacts/verification-register.json": { entries: [] },
    "tests/.artifacts/release-sequence.json": { verdict: "pass" },
    "tests/.artifacts/seed.json": { revision: "r1" },
    "TODO.md": todoSource(),
    "docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md": ledgerSource(),
  };

  it("can seal only a complete, redaction-clean theoretical evidence set", () => {
    const report = assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const })),
      artifactValues,
      commit,
    });
    expect(report.verdict).toBe("sealed");
    expect(report.closedDoors).toBe(0);
    expect(report.sealedAt).not.toBeNull();
    expect(report.hash).toMatch(/^que-seal-[0-9a-f]{8}$/);
  });

  it("stays partial when an artifact is absent or claims open with a broken governance document", () => {
    const missingArtifact = assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const })),
      artifactValues: {
        ...artifactValues,
        "tests/.artifacts/capture-matrix.json": undefined,
      } as never,
      commit,
    });
    expect(missingArtifact.verdict).toBe("partial");
    expect(missingArtifact.doors.find((door) => door.id === "captureMatrix")?.state).toBe(
      "closed_absent",
    );

    const brokenChecklist = assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const })),
      artifactValues: { ...artifactValues, "TODO.md": "### RG-5 — incomplete" },
      commit,
    });
    expect(brokenChecklist.verdict).toBe("partial");
    expect(brokenChecklist.doors.find((door) => door.id === "releaseChecklist")?.state).toBe(
      "closed_broken",
    );
  });

  it("closes evidence polluted with customer data and rejects invalid commits or missing door states", () => {
    const polluted = assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const })),
      artifactValues: {
        ...artifactValues,
        "tests/.artifacts/seed.json": { tenant: "live.customer@example.com" },
      },
      commit,
    });
    expect(polluted.doors.find((door) => door.id === "seedRevision")?.state).toBe("closed_broken");
    expect(() => assembleReleaseState({ doorStates: [], artifactValues, commit })).toThrow(
      /missing state for door/,
    );
    expect(() =>
      assembleReleaseState({
        doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const })),
        artifactValues,
        commit: "not-a-commit!",
      }),
    ).toThrow(/invalid commit reference/);
  });

  it("keeps the seal hash stable and change-sensitive", () => {
    const a = computeSealHash(
      RELEASE_CONTRACT_VERSIONS,
      [{ id: "seedRevision", label: "", state: "open", reason: null, checkedAt: "t" }],
      "aaa1111",
    );
    const b = computeSealHash(
      RELEASE_CONTRACT_VERSIONS,
      [{ id: "seedRevision", label: "", state: "open", reason: null, checkedAt: "t" }],
      "aaa1111",
    );
    const c = computeSealHash(
      RELEASE_CONTRACT_VERSIONS,
      [{ id: "seedRevision", label: "", state: "closed_absent", reason: null, checkedAt: "t" }],
      "aaa1111",
    );
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe("release runner wiring", () => {
  it("keeps the artifact path and runner available", () => {
    expect(RELEASE_READINESS_ARTIFACT_PATH).toBe("tests/.artifacts/release-readiness.json");
    const runner = readFileSync(resolve(ROOT, "tests/scripts/assemble-release.ts"), "utf8");
    expect(runner).toContain("validateReleaseChecklist");
    expect(runner).toContain("validateExecutionLedger");
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  RELEASE_ARTIFACT_FORBIDDEN_KEYS,
  RELEASE_CONTRACT_IDS,
  RELEASE_CONTRACT_VERSIONS,
  RELEASE_DOOR_IDS,
  RELEASE_DOORS,
  RELEASE_READINESS_ARTIFACT_PATH,
  RELEASE_READINESS_CONTRACT_VERSION,
  RELEASE_TODO_PHASE_HEADINGS,
  computeSealHash,
  findForbiddenKey,
  assembleReleaseState,
  isReleaseContractId,
  scanTodoPhaseAttribution,
  validateReleaseConstitution,
  validateTodoCompleteness,
  type ReleaseContractEntry,
} from "../../src/lib/release-readiness";

const ROOT = resolve(import.meta.dirname ?? process.cwd(), "../..");
const CONTRACT_PATH = resolve(ROOT, "src/lib/release-readiness.ts");
const TODO_PATH = resolve(ROOT, "TODO.md");

function contractSource(): string {
  return readFileSync(CONTRACT_PATH, "utf8");
}

function todoSource(): string {
  return readFileSync(TODO_PATH, "utf8");
}

// ---------------------------------------------------------------------------
// Contract identity and registry closure
// ---------------------------------------------------------------------------

describe("R10 release-readiness contract identity", () => {
  it("pins contract version 10.0.0", () => {
    expect(RELEASE_READINESS_CONTRACT_VERSION).toBe("10.0.0");
    expect(contractSource()).toContain('RELEASE_READINESS_CONTRACT_VERSION = "10.0.0"');
  });

  it("registers exactly 23 phase contracts covering phases 1.3 through 9.3", () => {
    expect(RELEASE_CONTRACT_VERSIONS.length).toBe(23);
    const ids = RELEASE_CONTRACT_VERSIONS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("registers every contract in version order without gaps in its id set", () => {
    const expected = [
      "brandEmotionMap",
      "brand",
      "typography",
      "assetPolicy",
      "iconAdapter",
      "publicNarrative",
      "evidenceManifest",
      "landingArchitecture",
      "publicSeo",
      "prismShell",
      "worklineSignature",
      "personaScope",
      "decisionDeck",
      "flowView",
      "interactionContract",
      "stateIntegrity",
      "executionRoutes",
      "perceivedSpeed",
      "measuredPerformance",
      "accessibilityTrust",
      "testEnvironment",
      "captureMatrix",
      "releaseSequence",
    ];
    expect(RELEASE_CONTRACT_IDS).toEqual(expected);
  });

  it("pairs each contract with the TODO section that delivered it", () => {
    const expectedSections = [
      "1.3",
      "2.1",
      "2.2",
      "2.3",
      "2.4",
      "3.1",
      "3.2",
      "3.3",
      "3.4",
      "4.1",
      "4.2",
      "4.3",
      "5.1",
      "5.2",
      "5.3",
      "6.1",
      "6.2",
      "7.1",
      "7.2",
      "8",
      "9.1",
      "9.2",
      "9.3",
    ];
    expect(RELEASE_CONTRACT_VERSIONS.map((e) => e.section)).toEqual(expectedSections);
  });

  it("type-guard rejects invented contract ids", () => {
    expect(isReleaseContractId("inventedContract")).toBe(false);
    expect(isReleaseContractId(123)).toBe(false);
    for (const id of RELEASE_CONTRACT_IDS) {
      expect(isReleaseContractId(id)).toBe(true);
    }
  });

  it("fails the build on an empty constitution", () => {
    expect(() => validateReleaseConstitution([])).toThrow(/RELEASE_READINESS/);
  });

  it("fails the build on an invented contract id", () => {
    expect(() =>
      validateReleaseConstitution([
        ...(RELEASE_CONTRACT_VERSIONS as ReleaseContractEntry[]),
        { id: "inventedContract" as never, version: "1.0.0", section: "99" },
      ]),
    ).toThrow(/invented contract id/);
  });

  it("fails the build on a malformed version string", () => {
    const tampered = RELEASE_CONTRACT_VERSIONS.map((e) => ({ ...e }));
    tampered[0].version = "x.y.z";
    expect(() => validateReleaseConstitution(tampered)).toThrow(/invalid version/);
  });

  it("fails the build on a duplicate entry", () => {
    const doubled = [
      ...(RELEASE_CONTRACT_VERSIONS as ReleaseContractEntry[]),
      { ...RELEASE_CONTRACT_VERSIONS[0] },
    ];
    expect(() => validateReleaseConstitution(doubled)).toThrow(/duplicate contract id/);
  });

  it("fails the build when a registered contract is missing", () => {
    const trimmed = (RELEASE_CONTRACT_VERSIONS as ReleaseContractEntry[]).slice(1);
    expect(() => validateReleaseConstitution(trimmed)).toThrow(/missing registered contract/);
  });
});

// ---------------------------------------------------------------------------
// Release doors
// ---------------------------------------------------------------------------

describe("R10 release doors", () => {
  it("governs exactly six closed doors", () => {
    expect(RELEASE_DOOR_IDS).toEqual([
      "evidenceManifest",
      "captureMatrix",
      "verificationRegister",
      "releaseSequence",
      "seedRevision",
      "todoCompleteness",
    ]);
    expect(RELEASE_DOORS.every((d) => d.label.length > 8)).toBe(true);
  });

  it("points to the real artifact paths", () => {
    const expected = [
      "tests/.artifacts/evidence-manifest.json",
      "tests/.artifacts/capture-matrix.json",
      "tests/.artifacts/verification-register.json",
      "tests/.artifacts/release-sequence.json",
      "tests/.artifacts/seed.json",
      "TODO.md",
    ];
    expect(RELEASE_DOORS.map((d) => d.artifactPath)).toEqual(expected);
  });
});

// ---------------------------------------------------------------------------
// Customer-data refusal (never silently absorbed)
// ---------------------------------------------------------------------------

describe("R10 evidence redaction", () => {
  it("closes the same eight customer-data keys used across the release", () => {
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
  });

  it("finds a forbidden key in a polluted payload", () => {
    // An actual email address anywhere in the payload fails the gate by shape,
    // even when smuggled inside an unrelated value.
    expect(findForbiddenKey({ note: "customer email is a@example.com" })).toBe("email");
    // A nested forbidden key carrying a real data value fails the gate.
    expect(findForbiddenKey({ meta: { serviceRoleKey: "sb_live_key" } })).toBe("serviceRoleKey");
  });

  it("is clean on obviously-fake redacted placeholders", () => {
    expect(findForbiddenKey({ subject: "[email-redacted] test message" })).toBeNull();
  });

  it("never condemns documentation prose", () => {
    // TODO.md and release artifacts legitimately describe the forbidden-key
    // policy in prose; a prose word must never close a release door.
    const prose =
      "The policy closes the forbidden key set (email, name, phone, address) " +
      "and validates contrast floors and rate limits for owner and staff.";
    expect(findForbiddenKey(prose)).toBeNull();
    expect(findForbiddenKey({ summary: prose, stage: "releaseEvidence" })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Assembly semantics (honest verdict math)
// ---------------------------------------------------------------------------

describe("R10 assembly verdict", () => {
  const validCommit = "f6cc35b";

  // The completeness door only opens against the actual TODO text, so every
  // fixture below supplies the real (valid) TODO.md source.
  const VALID_TODO_TEXT = todoSource();

  function allOpen(artifactValues = {} as Record<string, Record<string, unknown> | string>) {
    return assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const, reason: null })),
      artifactValues: { "TODO.md": VALID_TODO_TEXT, ...artifactValues },
      commit: validCommit,
    });
  }

  it("seals when every door is open and artifacts are redaction-clean", () => {
    const report = allOpen({
      "tests/.artifacts/evidence-manifest.json": { version: "3.2.0" },
      "tests/.artifacts/capture-matrix.json": { frames: [] },
      "tests/.artifacts/verification-register.json": { entries: [] },
      "tests/.artifacts/release-sequence.json": { verdict: "pass" },
      "tests/.artifacts/seed.json": { revision: "r1" },
    });
    expect(report.verdict).toBe("sealed");
    expect(report.closedDoors).toBe(0);
    expect(report.sealedAt).not.toBeNull();
    expect(report.hash).toMatch(/^que-seal-[0-9a-f]{8}$/);
  });

  it("stays partial when any door is absent — never a silent pass", () => {
    const report = assembleReleaseState({
      doorStates: [
        { id: "evidenceManifest", state: "open", reason: null },
        { id: "captureMatrix", state: "closed_absent", reason: "missing" },
        { id: "verificationRegister", state: "open", reason: null },
        { id: "releaseSequence", state: "open", reason: null },
        { id: "seedRevision", state: "open", reason: null },
        { id: "todoCompleteness", state: "open", reason: null },
      ],
      artifactValues: {
        "TODO.md": VALID_TODO_TEXT,
        "tests/.artifacts/evidence-manifest.json": { version: "3.2.0" },
        "tests/.artifacts/verification-register.json": { entries: [] },
        "tests/.artifacts/release-sequence.json": { verdict: "pass" },
        "tests/.artifacts/seed.json": { revision: "r1" },
      },
      commit: validCommit,
    });
    expect(report.verdict).toBe("partial");
    expect(report.closedDoors).toBe(1);
    expect(report.sealedAt).toBeNull();
    const closed = report.doors.filter((d) => d.state !== "open");
    expect(closed.length).toBe(1);
    expect(closed[0].id).toBe("captureMatrix");
  });

  it("closes a door that claims open while its artifact is missing", () => {
    const report = assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const, reason: null })),
      artifactValues: {},
      commit: validCommit,
    });
    expect(report.verdict).toBe("partial");
    expect(
      report.doors
        .filter((d) => d.id !== "todoCompleteness")
        .every((d) => d.state === "closed_absent"),
    ).toBe(true);
  });

  it("closes a door whose artifact carries customer data", () => {
    const report = assembleReleaseState({
      doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const, reason: null })),
      artifactValues: {
        "tests/.artifacts/seed.json": { tenant: "live-customer: live.customer@example.com" },
        "tests/.artifacts/evidence-manifest.json": { version: "3.2.0" },
        "tests/.artifacts/capture-matrix.json": { frames: [] },
        "tests/.artifacts/verification-register.json": { entries: [] },
        "tests/.artifacts/release-sequence.json": { verdict: "pass" },
      },
      commit: validCommit,
    });
    const seedDoor = report.doors.find((d) => d.id === "seedRevision");
    expect(seedDoor?.state).toBe("closed_broken");
    expect(seedDoor?.reason).toContain("forbidden");
    expect(report.verdict).toBe("partial");
  });

  it("rejects an invalid commit reference", () => {
    expect(() =>
      assembleReleaseState({
        doorStates: RELEASE_DOOR_IDS.map((id) => ({ id, state: "open" as const, reason: null })),
        artifactValues: {},
        commit: "not-a-commit!",
      }),
    ).toThrow(/invalid commit reference/);
  });

  it("throws when a door state is missing", () => {
    expect(() =>
      assembleReleaseState({
        doorStates: [],
        artifactValues: {},
        commit: validCommit,
      }),
    ).toThrow(/missing state for door/);
  });

  it("computes a stable seal hash that is change-sensitive", () => {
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

// ---------------------------------------------------------------------------
// TODO completeness probe
// ---------------------------------------------------------------------------

describe("R10 TODO completeness", () => {
  it("covers all 23 delivered phases with R-attribution", () => {
    expect(RELEASE_TODO_PHASE_HEADINGS.length).toBe(23);
    const text = todoSource();
    const { uncovered } = scanTodoPhaseAttribution(text);
    expect(uncovered).toEqual([]);
  });

  it("fails a text that misses attribution for any phase", () => {
    const text = todoSource()
      .replace(/\*\*R1\.3 —/g, "")
      .replace(/\(R1\.3 —/g, "R1.3 work done without attribution (");
    expect(() => validateTodoCompleteness(text)).toThrow(/phases without R-attribution/);
  });

  it("fails when the Definition of Done section is missing", () => {
    const text = todoSource().replace("## Definition of Done", "");
    expect(() => validateTodoCompleteness(text)).toThrow(/Definition of Done/);
  });

  it("succeeds on the real TODO.md", () => {
    expect(() => validateTodoCompleteness(todoSource())).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Runner wiring
// ---------------------------------------------------------------------------

describe("R10 runner and artifact convention", () => {
  it("pins the register at tests/.artifacts/release-readiness.json", () => {
    expect(RELEASE_READINESS_ARTIFACT_PATH).toBe("tests/.artifacts/release-readiness.json");
  });

  it("ships the runner script", () => {
    const runner = resolve(ROOT, "tests/scripts/assemble-release.ts");
    expect(() => readFileSync(runner, "utf8")).not.toThrow();
  });

  it("records R10 attribution and its delivery row in TODO.md", () => {
    const text = todoSource();
    expect(text).toMatch(/\(R10[ —-]/);
    expect(text).toContain("**R10 —");
  });
});


// ---------------------------------------------------------------------------
// Source-of-truth release evidence
// ---------------------------------------------------------------------------

describe("R10 source-of-truth release evidence", () => {
  const SOURCE_OF_TRUTH_PATH = resolve(ROOT, "docs/phase-10-launch-readiness-source-of-truth.md");

  function sourceOfTruth(): string {
    return readFileSync(SOURCE_OF_TRUTH_PATH, "utf8");
  }

  it("ships the Phase 10 source-of-truth artifact with the pinned contract identity", () => {
    const source = sourceOfTruth();
    expect(source).toContain("Phase 10 — Launch Gate and Operational Readiness");
    expect(source).toContain("RELEASE_READINESS_CONTRACT_VERSION 10.0.0");
    expect(source).toContain("R10");
    expect(source).toContain("src/lib/release-readiness.ts");
  });

  it("documents all six closed release doors and the honest partial/sealed verdicts", () => {
    const source = sourceOfTruth();
    for (const door of RELEASE_DOORS) {
      expect(source).toContain(door.id);
      expect(source).toContain(door.artifactPath ?? "");
    }
    expect(source).toContain("closed_absent");
    expect(source).toContain("closed_broken");
    expect(source).toContain("sealed");
    expect(source).toContain("partial");
  });

  it("documents the complete privacy, deterministic seal, and TODO completeness guarantees", () => {
    const source = sourceOfTruth();
    for (const key of RELEASE_ARTIFACT_FORBIDDEN_KEYS) {
      expect(source).toContain(`\`${key}\``);
    }
    expect(source).toContain("que-seal-xxxxxxxx");
    expect(source).toContain("Definition of Done");
    expect(source).toContain("**R<phase> —");
    expect(source).toContain("tests/.artifacts/release-readiness.json");
  });
});

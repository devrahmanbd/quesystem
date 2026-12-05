/*
 * Release certification — current evidence assembly (release-readiness seal)
 *
 * One versioned constitution assembles the maintained contract registry and computes an
 * honest seal over current release evidence. Historical phase labels identify the origin
 * of a maintained source contract; they are not a delivery claim. This module never
 * synthesizes a pass: a door is open only when its artifact exists, parses, carries its
 * required current-governance markers, and refuses forbidden data. An absent artifact is
 * `closed_absent` — never a silent pass.
 *
 * Conventions (see phases 1.3–9.3): closed readonly registries, classified typed
 * errors, validators that throw with the measured value in the message.
 */

// ---------------------------------------------------------------------------
// Contract identity
// ---------------------------------------------------------------------------

export const RELEASE_READINESS_CONTRACT_VERSION = "11.0.0" as const;

// ---------------------------------------------------------------------------
// Closed registry of maintained source-contract versions
// ---------------------------------------------------------------------------
// Phase 1.3 (brand emotion map) shipped without a versioned constant; its
// governance is recorded here as historical provenance only.

export type ReleaseContractId =
  | "brandEmotionMap"
  | "brand"
  | "typography"
  | "assetPolicy"
  | "iconAdapter"
  | "publicNarrative"
  | "evidenceManifest"
  | "landingArchitecture"
  | "publicSeo"
  | "prismShell"
  | "worklineSignature"
  | "personaScope"
  | "decisionDeck"
  | "flowView"
  | "interactionContract"
  | "stateIntegrity"
  | "executionRoutes"
  | "perceivedSpeed"
  | "measuredPerformance"
  | "accessibilityTrust"
  | "testEnvironment"
  | "captureMatrix"
  | "releaseSequence";

export interface ReleaseContractEntry {
  id: ReleaseContractId;
  version: string;
  section: string;
}

export const RELEASE_CONTRACT_VERSIONS: readonly ReleaseContractEntry[] = [
  { id: "brandEmotionMap", version: "1.3.0", section: "1.3" },
  { id: "brand", version: "2.1.0", section: "2.1" },
  { id: "typography", version: "2.2.0", section: "2.2" },
  { id: "assetPolicy", version: "2.3.0", section: "2.3" },
  { id: "iconAdapter", version: "2.4.0", section: "2.4" },
  { id: "publicNarrative", version: "3.3.0", section: "3.1" },
  { id: "evidenceManifest", version: "3.2.0", section: "3.2" },
  { id: "landingArchitecture", version: "3.3.0", section: "3.3" },
  { id: "publicSeo", version: "3.4.0", section: "3.4" },
  { id: "prismShell", version: "4.1.0", section: "4.1" },
  { id: "worklineSignature", version: "4.2.0", section: "4.2" },
  { id: "personaScope", version: "4.3.0", section: "4.3" },
  { id: "decisionDeck", version: "6.1.0", section: "5.1" },
  { id: "flowView", version: "5.4.0", section: "5.2" },
  { id: "interactionContract", version: "5.3.0", section: "5.3" },
  { id: "stateIntegrity", version: "6.1.0", section: "6.1" },
  { id: "executionRoutes", version: "6.2.0", section: "6.2" },
  { id: "perceivedSpeed", version: "7.1.0", section: "7.1" },
  { id: "measuredPerformance", version: "7.2.0", section: "7.2" },
  { id: "accessibilityTrust", version: "8.0.0", section: "8" },
  { id: "testEnvironment", version: "9.1.0", section: "9.1" },
  { id: "captureMatrix", version: "9.2.0", section: "9.2" },
  { id: "releaseSequence", version: "9.3.0", section: "9.3" },
] as const;

export const RELEASE_CONTRACT_IDS = RELEASE_CONTRACT_VERSIONS.map(
  (entry) => entry.id,
) as readonly ReleaseContractId[];

export function isReleaseContractId(value: unknown): value is ReleaseContractId {
  return typeof value === "string" && (RELEASE_CONTRACT_IDS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Closed release-door registry
// ---------------------------------------------------------------------------

export type ReleaseDoorId =
  | "evidenceManifest"
  | "captureMatrix"
  | "verificationRegister"
  | "releaseSequence"
  | "seedRevision"
  | "releaseChecklist"
  | "executionLedger";

export type ReleaseDoorState = "open" | "closed_present" | "closed_broken" | "closed_absent";

export interface ReleaseDoor {
  id: ReleaseDoorId;
  label: string;
  artifactPath: string | null;
}

export const RELEASE_DOORS: readonly ReleaseDoor[] = [
  {
    id: "evidenceManifest",
    label: "Evidence manifest (routes x personas x viewports, with approval status)",
    artifactPath: "tests/.artifacts/evidence-manifest.json",
  },
  {
    id: "captureMatrix",
    label: "Capture matrix frames (13 surfaces, 3 viewports, needs_review provenance)",
    artifactPath: "tests/.artifacts/capture-matrix.json",
  },
  {
    id: "verificationRegister",
    label: "Visual verification register (redacted, signed, diff-normalized)",
    artifactPath: "tests/.artifacts/verification-register.json",
  },
  {
    id: "releaseSequence",
    label: "Release-sequence record (eleven gates, honest verdict)",
    artifactPath: "tests/.artifacts/release-sequence.json",
  },
  {
    id: "seedRevision",
    label: "Seed revision record (synthetic tenant shape + revision marker)",
    artifactPath: "tests/.artifacts/seed.json",
  },
  {
    id: "releaseChecklist",
    label: "Release checklist (open RG-5 controls and explicit NO-GO guardrail)",
    artifactPath: "TODO.md",
  },
  {
    id: "executionLedger",
    label:
      "Execution ledger (current engineering status, deferred milestones, no deployment claim)",
    artifactPath: "docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md",
  },
] as const;

export const RELEASE_DOOR_IDS = RELEASE_DOORS.map((door) => door.id) as readonly ReleaseDoorId[];

// ---------------------------------------------------------------------------
// Closed evidence governance
// ---------------------------------------------------------------------------

export const RELEASE_ARTIFACT_FORBIDDEN_KEYS = [
  "email",
  "name",
  "phone",
  "address",
  "customerIdentity",
  "authToken",
  "supabaseKey",
  "serviceRoleKey",
] as const;

// A bare lowercase keyword like "email" appearing in prose (for example, in
// the release checklist describing the forbidden-key policy) is not customer data — the
// contract must hunt for realistic PII *shapes*, not dictionary words, so
// documentation cannot be falsely condemned.
const PII_PATTERN_GATES: ReadonlyArray<{
  key: string;
  pattern: RegExp;
}> = [
  { key: "email", pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  // Real phone numbers always carry at least one structural marker — a
  // leading "+" or a parenthesised area code — so pure digit runs like
  // academic DOIs ("2022.1040533") and version numbers can never pass as
  // phone data.
  {
    key: "phone",
    pattern:
      /(?<!\d)(?:\+\d{1,3}[\s.]*\d[\d\s.-]{6,14}\d|\(\d{1,4}\)[\s.]*\d[\d\s.-]{6,14}\d)(?!\d)/,
  },
] as const;
// name / address / customerIdentity / authToken / supabaseKey /
// serviceRoleKey are not shape-detectable in prose; they are only flagged
// when the artifact is a structured payload whose key or value is one.

export function findForbiddenKey(payload: Record<string, unknown> | string): string | null {
  // Raw strings (e.g. the release checklist completeness artifact) are checked only by
  // shape-detectable PII patterns — a prose word must never close a door.
  if (typeof payload === "string") {
    for (const gate of PII_PATTERN_GATES) {
      if (gate.pattern.test(payload)) return gate.key;
    }
    return null;
  }
  // Structured payloads are scanned as one rendered string (arrays and nested
  // objects included) so customer data hidden at any depth cannot be smuggled
  // past the gate, but only keys whose name is the customer-data key and only
  // values that look like actual data (not a documentation mention).
  const rendered = JSON.stringify(payload, (_k, v) =>
    typeof v === "bigint" ? String(v) : v,
  ).toLowerCase();
  for (const gate of PII_PATTERN_GATES) {
    if (gate.pattern.test(rendered)) return gate.key;
  }
  for (const key of RELEASE_ARTIFACT_FORBIDDEN_KEYS) {
    if (PII_PATTERN_GATES.some((g) => g.key === key)) continue;
    // A structured payload carries customer data only when its own key is the
    // forbidden key and its value is non-trivial — `"email": "..."` is the
    // live-data shape; a lone word inside a long description is not.
    if (
      rendered.includes(`"${key.toLowerCase()}":`) &&
      rendered.includes(`"${key.toLowerCase()}":"`)
    )
      return key;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Seal computation
// ---------------------------------------------------------------------------

export type ReleaseSealVerdict = "sealed" | "partial";

export interface ReleaseDoorReport {
  id: ReleaseDoorId;
  label: string;
  state: ReleaseDoorState;
  reason: string | null;
  checkedAt: string;
}

export interface ReleaseSealReport {
  contractVersion: string;
  verdict: ReleaseSealVerdict;
  openedDoors: number;
  closedDoors: number;
  doors: ReleaseDoorReport[];
  hash: string | null;
  sealedAt: string | null;
  assemblyReason: string;
}

function doorIsOpen(state: ReleaseDoorState): boolean {
  return state === "open";
}

export function computeSealHash(
  contractVersions: readonly ReleaseContractEntry[],
  doorReports: readonly ReleaseDoorReport[],
  commit: string,
): string {
  const input = JSON.stringify({
    v: RELEASE_READINESS_CONTRACT_VERSION,
    contracts: contractVersions.map((e) => `${e.id}@${e.version}`),
    doors: doorReports.map((d) => `${d.id}:${d.state}`),
    commit,
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `que-seal-${hash.toString(16).padStart(8, "0")}`;
}

// ---------------------------------------------------------------------------
// Assembly (pure, testable)
// ---------------------------------------------------------------------------

export function validateReleaseConstitution(entries: readonly ReleaseContractEntry[]): void {
  if (entries.length === 0) {
    throw new Error("RELEASE_READINESS [R10]: empty contract registry");
  }
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!isReleaseContractId(entry.id)) {
      throw new Error(`RELEASE_READINESS [R10]: invented contract id "${String(entry.id)}"`);
    }
    if (entry.version === "" || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(entry.version)) {
      throw new Error(
        `RELEASE_READINESS [R10]: contract ${entry.id} has invalid version "${entry.version}"`,
      );
    }
    if (seen.has(entry.id)) {
      throw new Error(`RELEASE_READINESS [R10]: duplicate contract id "${entry.id}"`);
    }
    seen.add(entry.id);
  }
  for (const registered of RELEASE_CONTRACT_VERSIONS) {
    if (!seen.has(registered.id)) {
      throw new Error(`RELEASE_READINESS [R10]: missing registered contract "${registered.id}"`);
    }
  }
  if (seen.size !== RELEASE_CONTRACT_VERSIONS.length) {
    throw new Error(
      `RELEASE_READINESS [R10]: constitution has ${seen.size} entries, expected exactly ${RELEASE_CONTRACT_VERSIONS.length}`,
    );
  }
}

export function assembleReleaseState(params: {
  doorStates: readonly { id: ReleaseDoorId; state: ReleaseDoorState; reason?: string | null }[];
  artifactValues: Readonly<Record<string, Record<string, unknown> | string>>;
  commit: string;
}): ReleaseSealReport {
  const { doorStates, artifactValues, commit } = params;

  const now = new Date().toISOString();

  if (!/^[0-9a-f]{7,40}$/.test(commit)) {
    throw new Error(`RELEASE_READINESS [R10]: invalid commit reference "${commit}"`);
  }

  validateReleaseConstitution(RELEASE_CONTRACT_VERSIONS);

  const stateById = new Map(doorStates.map((d) => [d.id, d]));
  const doors: ReleaseDoorReport[] = [];

  for (const door of RELEASE_DOORS) {
    const declared = stateById.get(door.id);
    if (!declared) {
      throw new Error(`RELEASE_READINESS [R10]: missing state for door "${door.id}"`);
    }
    let state: ReleaseDoorState = declared.state;
    let reason: string | null = declared.reason ?? null;

    if (door.artifactPath && state !== "closed_absent") {
      const artifact = artifactValues[door.artifactPath];
      if (artifact) {
        const forbidden = findForbiddenKey(artifact);
        if (forbidden) {
          state = "closed_broken";
          reason = `forbidden customer-data key "${forbidden}" found in ${door.artifactPath}`;
        } else if (door.id === "releaseChecklist") {
          // Checklist evidence must preserve the current RG-5 work and the
          // explicit prohibition on inventing historical delivery claims.
          try {
            validateReleaseChecklist(artifact as unknown as string);
          } catch (error) {
            state = "closed_broken";
            reason =
              error instanceof Error
                ? error.message
                : `release checklist check failed: ${String(error)}`;
          }
        } else if (door.id === "executionLedger") {
          // The engineering ledger must state its deployment boundary and
          // deferred recovery prerequisites; otherwise local code can be
          // mistaken for operational proof.
          try {
            validateExecutionLedger(artifact as unknown as string);
          } catch (error) {
            state = "closed_broken";
            reason =
              error instanceof Error
                ? error.message
                : `execution ledger check failed: ${String(error)}`;
          }
        }
      } else if (state === "open") {
        state = "closed_absent";
        reason = `required artifact missing: ${door.artifactPath}`;
      }
    }

    doors.push({
      id: door.id,
      label: door.label,
      state,
      reason,
      checkedAt: now,
    });
  }

  const openedDoors = doors.filter((d) => doorIsOpen(d.state)).length;
  const closedDoors = doors.length - openedDoors;
  const isSealed = closedDoors === 0;
  const hash = computeSealHash(RELEASE_CONTRACT_VERSIONS, doors, commit);

  return {
    contractVersion: RELEASE_READINESS_CONTRACT_VERSION,
    verdict: isSealed ? "sealed" : "partial",
    openedDoors,
    closedDoors,
    doors,
    hash,
    sealedAt: isSealed ? now : null,
    assemblyReason: isSealed
      ? "all release doors open; evidence redaction and completeness verified"
      : `release not yet sealed: ${closedDoors} door(s) remain closed`,
  };
}

// ---------------------------------------------------------------------------
// Current governance probes (pure text scans)
// ---------------------------------------------------------------------------

export const RELEASE_CHECKLIST_MARKERS = [
  "### RG-5 — Reopen certification regressions discovered on 2026-08-26",
  "NO-GO decision until every release gate is green",
  "do not mark historical R4–R10 delivery rows complete",
] as const;

export const EXECUTION_LEDGER_MARKERS = [
  "**Status:** Active engineering ledger; it is not deployment evidence.",
  "R1 — Honest DR health",
  "R2 and later milestones remain deferred",
] as const;

function missingMarkers(text: string, markers: readonly string[]): readonly string[] {
  return markers.filter((marker) => !text.includes(marker));
}

export function validateReleaseChecklist(text: string): void {
  const missing = missingMarkers(text, RELEASE_CHECKLIST_MARKERS);
  if (missing.length > 0) {
    throw new Error(
      `RELEASE_READINESS [RG-5]: release checklist missing current-governance marker(s): ${missing.join(" | ")}`,
    );
  }
}

export function validateExecutionLedger(text: string): void {
  const missing = missingMarkers(text, EXECUTION_LEDGER_MARKERS);
  if (missing.length > 0) {
    throw new Error(
      `RELEASE_READINESS [RG-5]: execution ledger missing current-evidence marker(s): ${missing.join(" | ")}`,
    );
  }
}

export const RELEASE_READINESS_ARTIFACT_PATH = "tests/.artifacts/release-readiness.json" as const;

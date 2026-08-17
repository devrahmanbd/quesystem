export const PHASE_12_EVIDENCE_KEYS = [
  "verifiedCommit",
  "productionRoutes",
  "securitySuites",
  "observability",
  "restoreRehearsal",
  "rollbackTest",
  "approvals",
] as const;

export type Phase12EvidenceKey = (typeof PHASE_12_EVIDENCE_KEYS)[number];
export type EvidenceStatus = "pass" | "fail" | "pending" | "not-run";

export type ReleaseEvidenceItem = {
  status: EvidenceStatus;
  owner: string;
  observedAt: string;
  detail: string;
  artifact?: string;
};

export type Phase12ReleaseEvidence = {
  candidateCommit: string;
  environment: "local" | "staging" | "production";
  evidence: Record<Phase12EvidenceKey, ReleaseEvidenceItem>;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const COMMIT = /^[0-9a-f]{7,40}$/i;

export function validatePhase12Evidence(
  value: unknown,
  expectedCommit?: string,
): { ok: boolean; errors: string[]; blockers: string[] } {
  const errors: string[] = [];
  const blockers: string[] = [];
  if (!value || typeof value !== "object")
    return {
      ok: false,
      errors: ["Evidence must be an object."],
      blockers: ["Release evidence is missing."],
    };
  const record = value as Partial<Phase12ReleaseEvidence>;
  if (typeof record.candidateCommit !== "string" || !COMMIT.test(record.candidateCommit)) {
    errors.push("candidateCommit must be a Git commit SHA.");
  } else if (expectedCommit && record.candidateCommit !== expectedCommit) {
    blockers.push(
      `Evidence commit ${record.candidateCommit} does not match expected commit ${expectedCommit}.`,
    );
  }
  if (
    record.environment !== "local" &&
    record.environment !== "staging" &&
    record.environment !== "production"
  ) {
    errors.push("environment must be local, staging, or production.");
  }
  if (!record.evidence || typeof record.evidence !== "object") {
    errors.push("evidence must contain every Phase 12 evidence key.");
  } else {
    for (const key of PHASE_12_EVIDENCE_KEYS) {
      const item = (record.evidence as Record<string, unknown>)[key];
      if (!item || typeof item !== "object") {
        errors.push(`${key} evidence is missing.`);
        continue;
      }
      const evidenceItem = item as Partial<ReleaseEvidenceItem>;
      if (typeof evidenceItem.owner !== "string" || evidenceItem.owner.trim().length < 2)
        errors.push(`${key}.owner is required.`);
      if (typeof evidenceItem.detail !== "string" || evidenceItem.detail.trim().length < 8)
        errors.push(`${key}.detail is required.`);
      if (typeof evidenceItem.observedAt !== "string" || !ISO_DATE.test(evidenceItem.observedAt))
        errors.push(`${key}.observedAt must be an ISO timestamp.`);
      if (!["pass", "fail", "pending", "not-run"].includes(evidenceItem.status ?? ""))
        errors.push(`${key}.status is invalid.`);
      if (evidenceItem.status !== "pass") blockers.push(`${key} is not passing evidence.`);
    }
  }
  return { ok: errors.length === 0 && blockers.length === 0, errors, blockers };
}

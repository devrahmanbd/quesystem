import { z } from "zod";

/**
 * Phase 9 design reminder: this is a redacted evidence read model, not a
 * backup/restore/alert control plane. Unknown evidence must never look healthy.
 */

export const DrEvidenceStateSchema = z.enum(["current", "stale", "unknown"]);
export const DrillEvidenceStateSchema = z.enum([
  "verified",
  "overdue_or_stale",
  "not_recorded",
  "unknown",
]);
export const DrOverallStateSchema = z.enum(["compliant", "breach", "unknown", "unavailable"]);
export const DrTierSchema = z.enum(["tier_1", "tier_2", "tier_3"]);

export const GovernedDrHealthRowSchema = z.object({
  tier: DrTierSchema,
  rpo_target_seconds: z.number().int().positive(),
  rto_target_seconds: z.number().int().positive(),
  backup_evidence_state: DrEvidenceStateSchema,
  last_backup_age_seconds: z.number().int().nonnegative().nullable(),
  backup_rpo_compliant: z.boolean(),
  wal_evidence_state: DrEvidenceStateSchema,
  wal_gap_seconds: z.number().int().nonnegative().nullable(),
  wal_last_archived_age_seconds: z.number().int().nonnegative().nullable(),
  wal_compliant: z.boolean(),
  drill_evidence_state: DrillEvidenceStateSchema,
  last_verified_drill_at: z.string().datetime().nullable(),
  last_drill_duration_seconds: z.number().int().nonnegative().nullable(),
  last_drill_rto_compliant: z.boolean().nullable(),
  overall_state: DrOverallStateSchema,
  observed_at: z.string().datetime(),
});

export const GovernedDrDrillSchema = z.object({
  id: z.string().uuid(),
  tier: DrTierSchema,
  drill_type: z.enum(["weekly", "monthly", "quarterly"]),
  status: z.enum(["running", "success", "failure", "timeout", "cancelled"]),
  completed_at: z.string().datetime().nullable(),
  duration_seconds: z.number().int().nonnegative().nullable(),
  rto_target_seconds: z.number().int().positive(),
  rto_compliant: z.boolean().nullable(),
});

export type GovernedDrHealthRow = z.infer<typeof GovernedDrHealthRowSchema>;
export type GovernedDrDrill = z.infer<typeof GovernedDrDrillSchema>;

export const DR_READ_ONLY_DISCLOSURE =
  "Read-only recovery evidence. This page cannot run backups, restore data, update WAL, start drills, or send alerts.";

export function classifyGovernedDrHealthError(
  error: unknown,
): "unauthenticated" | "forbidden" | "invalid" | "unavailable" {
  const source =
    error instanceof Error
      ? `${error.message} ${(error as { code?: unknown }).code ?? ""}`
      : String(error ?? "");
  if (/42501|unauthenticated/i.test(source))
    return /unauthenticated/i.test(source) ? "unauthenticated" : "forbidden";
  if (/22023|invalid_limit/i.test(source)) return "invalid";
  return "unavailable";
}

export function getGovernedDrOverallState(rows: GovernedDrHealthRow[]) {
  if (rows.length !== 3) return "unavailable" as const;
  if (rows.some((row) => row.overall_state === "unknown")) return "unknown" as const;
  if (rows.some((row) => row.overall_state === "breach")) return "breach" as const;
  return "compliant" as const;
}

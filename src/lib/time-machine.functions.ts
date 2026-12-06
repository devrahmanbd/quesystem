/**
 * Super-Admin Time-Machine & Disaster Recovery Server Functions (Phase 17.2)
 *
 * READ-ONLY evidence surface. Snapshot, restore, and drill actions run
 * outside the application boundary (Phase 9 design): operators run the
 * scripts under scripts/ops/ from the host with a database URL. This module
 * lists recorded snapshot archives and vault metrics, and reports the
 * absence of evidence as absence — never as health.
 *
 * History (2026-11-18, 17.2 discovery): the previous revision executed the
 * shell scripts from the app server. That path always produced simulated
 * snapshots (no DATABASE_URL exists in any service env, so the script wrote
 * a placeholder file and reported success) and fabricated drill evidence
 * (hardcoded row counts, unconditional SUCCESS). The execution functions are
 * retired below; the scripts themselves now fail closed instead of
 * simulating.
 */

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { retiredDisasterRecoveryOperation } from "./disaster-recovery-retirement";
import * as fs from "node:fs";
import * as path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface SnapshotMeta {
  filename: string;
  filepath: string;
  commitSha: string;
  timestamp: string;
  sizeBytes: number;
  sizeFormatted: string;
  hasChecksum: boolean;
  checksum: string;
}

export interface VaultMetrics {
  totalSessions: number;
  immortalizedSessions: number;
  totalMessages: number;
  pseudonymizedMessages: number;
  visitorPersonasCount: number;
  vaultHealthStatus: "HEALTHY_OPTIMAL" | "DEGRADED";
  lastDrillEvidence: {
    drillId?: string;
    timestamp?: string;
    durationSeconds?: number;
    rtoCompliant?: boolean;
    status?: string;
  } | null;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Parse a snapshot archive filename. Well-formed names are
 * snapshot_<commitSha>_<YYYYMMDD>_<HHMMSSZ>.tar.<ext>. Returns null for
 * anything else; callers fall back to the file's modification time.
 */
export function parseSnapshotFilename(filename: string): {
  commitSha: string;
  timestamp: string;
} | null {
  const match = /^snapshot_([^_]+)_(\d{8}_\d{6}Z)\.tar\.(zst|gz|xz|bz2)$/.exec(filename);
  if (!match) return null;
  return { commitSha: match[1], timestamp: match[2] };
}

/** Newest first, by filesystem modification time (the ground truth). */
export function byNewestFirst(a: { mtimeMs: number }, b: { mtimeMs: number }): number {
  return b.mtimeMs - a.mtimeMs;
}

/**
 * Derive the vault health label from what was actually observed. Optimal
 * requires readable counts AND a recorded drill that measured SUCCESS.
 * Anything else — unreadable counts, no drill evidence, a failed drill —
 * is DEGRADED. Health is never assumed.
 */
export function deriveVaultHealthStatus(input: {
  countsAvailable: boolean;
  lastDrillEvidence: { status?: string } | null;
}): VaultMetrics["vaultHealthStatus"] {
  if (!input.countsAvailable) return "DEGRADED";
  if (input.lastDrillEvidence?.status !== "SUCCESS") return "DEGRADED";
  return "HEALTHY_OPTIMAL";
}

/**
 * Parse one drill-evidence JSON document, validating the shape. Returns null
 * for malformed content, a non-object document, or an empty file: unusable
 * evidence is no evidence.
 */
export function parseDrillEvidenceFile(content: string): VaultMetrics["lastDrillEvidence"] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  return {
    drillId: typeof record.drill_id === "string" ? record.drill_id : undefined,
    timestamp: typeof record.timestamp === "string" ? record.timestamp : undefined,
    durationSeconds:
      typeof record.duration_seconds === "number" ? record.duration_seconds : undefined,
    rtoCompliant: typeof record.rto_compliant === "boolean" ? record.rto_compliant : undefined,
    status: typeof record.status === "string" ? record.status : undefined,
  };
}

const BACKUP_DIR = process.env.BACKUP_TARGET_DIR || "/tmp/que_backups";
const EVIDENCE_DIR = path.resolve(process.cwd(), "docs/evidence/dr-rehearsals");

async function assertSuperAdmin(context: {
  userId: string;
  supabase: SupabaseClient<Database>;
}): Promise<void> {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!isAdmin) throw new Error("Forbidden: Super Admin access required");
}

/**
 * List recorded Time-Machine snapshot archives on platform storage.
 * Presence in this list is not a restore guarantee: an archive is only
 * evidence once a drill has restored it and measured the result.
 */
export const listTimeMachineSnapshots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);

    const snapshots: Array<SnapshotMeta & { mtimeMs: number }> = [];

    if (fs.existsSync(BACKUP_DIR)) {
      const files = fs.readdirSync(BACKUP_DIR);
      const archives = files.filter((f) => f.startsWith("snapshot_") && !f.endsWith(".sha256"));

      for (const archive of archives) {
        const fullPath = path.join(BACKUP_DIR, archive);
        try {
          const stat = fs.statSync(fullPath);
          const checksumPath = `${fullPath}.sha256`;
          const hasChecksum = fs.existsSync(checksumPath);
          let checksum = "N/A";
          if (hasChecksum) {
            checksum = fs.readFileSync(checksumPath, "utf8").trim().split(/\s+/)[0] || "N/A";
          }

          const parsed = parseSnapshotFilename(archive);
          snapshots.push({
            filename: archive,
            filepath: fullPath,
            commitSha: parsed?.commitSha ?? "unknown",
            timestamp: parsed?.timestamp ?? stat.mtime.toISOString(),
            sizeBytes: stat.size,
            sizeFormatted: formatBytes(stat.size),
            hasChecksum,
            checksum,
            mtimeMs: stat.mtimeMs,
          });
        } catch {
          // Ignore unreadable entries
        }
      }
    }

    snapshots.sort(byNewestFirst);

    return {
      snapshots: snapshots.map(({ mtimeMs: _mtimeMs, ...meta }) => meta),
    };
  });

/**
 * RETIRED (17.2): snapshot execution runs outside the application boundary.
 * Kept as an export so stale callers get the explicit 410 instead of a
 * missing-function error. Operators run scripts/ops/time-machine-snapshot.sh
 * from the host with DATABASE_URL set.
 */
export const triggerTimeMachineSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    return retiredDisasterRecoveryOperation();
  });

/**
 * RETIRED (17.2): drill execution runs outside the application boundary.
 * Kept as an export so stale callers get the explicit 410 instead of a
 * missing-function error. Operators run scripts/ops/dr-restore-rehearsal.sh
 * from the host; its evidence JSON is read by getVaultPreservationMetrics.
 */
export const runRestoreDryRunDrill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    return retiredDisasterRecoveryOperation();
  });

/**
 * Query ML Training Vault immortality metrics and GDPR pseudonymization status.
 * Every count query must succeed: a failed read throws instead of returning
 * manufactured numbers. Drill evidence comes from the newest well-formed
 * rehearsal JSON, or null when none exists.
 */
export const getVaultPreservationMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);

    const supabase = context.supabase;

    type VaultTable = "conversation_sessions" | "conversation_messages" | "visitor_personas";

    async function exactCount<T extends VaultTable>(
      table: T,
      filter?: { column: keyof Database["public"]["Tables"][T]["Row"]; value: boolean },
    ): Promise<number> {
      const query = supabase.from(table).select("id", { count: "exact", head: true });
      // The generic column type defeats PostgREST's conditional eq
      // signature, so call eq through a minimal structural type; the
      // builder's eq genuinely accepts (string, boolean) here.
      const filtered = filter
        ? (
            query as unknown as {
              eq: (column: string, value: boolean) => typeof query;
            }
          ).eq(filter.column as string, filter.value)
        : query;
      const { count, error } = await filtered;
      if (error) {
        throw new Error(`Vault metrics unavailable (${table}): ${error.message}`);
      }
      return count ?? 0;
    }

    // 1. Query counts from conversation_sessions
    const totalSessions = await exactCount("conversation_sessions");
    const immortalizedSessions = await exactCount("conversation_sessions", {
      column: "is_immortalized",
      value: true,
    });

    // 2. Query counts from conversation_messages
    const totalMessages = await exactCount("conversation_messages");
    const pseudonymizedMessages = await exactCount("conversation_messages", {
      column: "is_pseudonymized",
      value: true,
    });

    // 3. Query visitor personas
    const visitorPersonasCount = await exactCount("visitor_personas");

    // 4. Latest drill evidence (newest well-formed rehearsal JSON, else null)
    let lastDrillEvidence: VaultMetrics["lastDrillEvidence"] = null;
    if (fs.existsSync(EVIDENCE_DIR)) {
      const evidenceFiles = fs
        .readdirSync(EVIDENCE_DIR)
        .filter((f) => f.startsWith("rehearsal_") && f.endsWith(".json"))
        .sort()
        .reverse();

      for (const file of evidenceFiles) {
        try {
          const parsed = parseDrillEvidenceFile(
            fs.readFileSync(path.join(EVIDENCE_DIR, file), "utf8"),
          );
          if (parsed) {
            lastDrillEvidence = parsed;
            break;
          }
        } catch {
          // Ignore unreadable files; an older well-formed file may follow.
        }
      }
    }

    return {
      totalSessions,
      immortalizedSessions,
      totalMessages,
      pseudonymizedMessages,
      visitorPersonasCount,
      vaultHealthStatus: deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence,
      }),
      lastDrillEvidence,
    };
  });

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
import { retiredDisasterRecoveryOperation } from "./disaster-recovery-retirement";
import * as fs from "node:fs";
import * as path from "node:path";

export interface SnapshotMeta {
  filename: string;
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
  /** True when the newest drill evidence is older than the 30-day freshness bound. */
  lastDrillStale: boolean;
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
  const match = /^snapshot_([^_]+)_(\d{8}_\d{6}Z)\.tar\.(zst|gz|xz|bz2)$/.exec(
    filename,
  );
  if (!match) return null;
  return { commitSha: match[1], timestamp: match[2] };
}

/** Newest first, by filesystem modification time (the ground truth). */
export function byNewestFirst(
  a: { mtimeMs: number },
  b: { mtimeMs: number },
): number {
  return b.mtimeMs - a.mtimeMs;
}

/** A drill is fresh for 30 days. Older evidence is displayed as stale, never as current health. */
export const DRILL_FRESHNESS_MS = 30 * 24 * 60 * 60 * 1000;

/** Parse a drill timestamp (YYYYMMDD_HHMMSSZ) to epoch milliseconds, or null. */
export function parseDrillTimestamp(timestamp: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})Z$/.exec(timestamp);
  if (!match) return null;
  const ms = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  );
  return Number.isFinite(ms) ? ms : null;
}

export function isDrillEvidenceFresh(
  timestamp: string | undefined,
  nowMs: number,
): boolean {
  if (!timestamp) return false;
  const drillMs = parseDrillTimestamp(timestamp);
  if (drillMs === null) return false;
  return drillMs <= nowMs && nowMs - drillMs <= DRILL_FRESHNESS_MS;
}

/**
 * Derive the vault health label from what was actually observed. Optimal
 * requires readable counts AND a recorded drill that measured SUCCESS
 * within the freshness bound. Anything else — unreadable counts, no drill
 * evidence, a failed drill, a stale drill — is DEGRADED. Health is never
 * assumed.
 */
export function deriveVaultHealthStatus(input: {
  countsAvailable: boolean;
  lastDrillEvidence: { status?: string; timestamp?: string } | null;
  nowMs: number;
}): VaultMetrics["vaultHealthStatus"] {
  if (!input.countsAvailable) return "DEGRADED";
  if (input.lastDrillEvidence?.status !== "SUCCESS") return "DEGRADED";
  if (!isDrillEvidenceFresh(input.lastDrillEvidence.timestamp, input.nowMs)) {
    return "DEGRADED";
  }
  return "HEALTHY_OPTIMAL";
}

/**
 * Parse one drill-evidence JSON document, validating the complete schema.
 * Returns null for malformed content, a non-object document, an empty
 * file, a missing or mistyped field, or a status outside the known
 * vocabulary: unusable evidence is no evidence. In particular, a bare
 * {"status": "SUCCESS"} must never read as a healthy drill.
 */
export function parseDrillEvidenceFile(
  content: string,
): VaultMetrics["lastDrillEvidence"] {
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
  if (typeof record.drill_id !== "string" || record.drill_id.length === 0) {
    return null;
  }
  if (
    typeof record.timestamp !== "string" ||
    parseDrillTimestamp(record.timestamp) === null
  ) {
    return null;
  }
  if (
    typeof record.duration_seconds !== "number" ||
    !Number.isFinite(record.duration_seconds) ||
    record.duration_seconds < 0
  ) {
    return null;
  }
  if (typeof record.rto_compliant !== "boolean") {
    return null;
  }
  if (record.status !== "SUCCESS" && record.status !== "FAILURE") {
    return null;
  }
  return {
    drillId: record.drill_id,
    timestamp: record.timestamp,
    durationSeconds: record.duration_seconds,
    rtoCompliant: record.rto_compliant,
    status: record.status,
  };
}

const BACKUP_DIR = process.env.BACKUP_TARGET_DIR || "/tmp/que_backups";
// Honor EVIDENCE_TARGET_DIR (the drill script's variable): an operator who
// drills to a persistent path produces evidence this surface must read.
// The default lives inside the git checkout, where drill evidence is
// untracked by design and does not survive a fresh deploy or git clean.
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  process.env.EVIDENCE_TARGET_DIR || "docs/evidence/dr-rehearsals",
);

async function assertSuperAdmin(
  context: { userId: string; supabase: any },
): Promise<void> {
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
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context as any);

    const snapshots: Array<SnapshotMeta & { mtimeMs: number }> = [];

    if (fs.existsSync(BACKUP_DIR)) {
      const files = fs.readdirSync(BACKUP_DIR);
      const archives = files.filter(
        (f) => f.startsWith("snapshot_") && !f.endsWith(".sha256"),
      );

      for (const archive of archives) {
        const fullPath = path.join(BACKUP_DIR, archive);
        try {
          const stat = fs.statSync(fullPath);
          if (!stat.isFile()) continue;
          const checksumPath = `${fullPath}.sha256`;
          const hasChecksum = fs.existsSync(checksumPath);
          let checksum = "N/A";
          if (hasChecksum) {
            checksum = fs.readFileSync(checksumPath, "utf8").trim().split(/\s+/)[0] || "N/A";
          }

          const parsed = parseSnapshotFilename(archive);
          snapshots.push({
            filename: archive,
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
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context as any);
    return retiredDisasterRecoveryOperation();
  });

/**
 * RETIRED (17.2): drill execution runs outside the application boundary.
 * Kept as an export so stale callers get the explicit 410 instead of a
 * missing-function error. Operators run scripts/ops/dr-restore-rehearsal.sh
 * from the host; its evidence JSON is read by getVaultPreservationMetrics.
 */
export const runRestoreDryRunDrill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context as any);
    return retiredDisasterRecoveryOperation();
  });

/**
 * Query ML Training Vault immortality metrics and GDPR pseudonymization status.
 * Every count query must succeed: a failed read throws instead of returning
 * manufactured numbers. Drill evidence comes from the newest well-formed
 * rehearsal JSON, or null when none exists.
 */
export const getVaultPreservationMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context as any);

    const supabase = context.supabase;

    type VaultTable =
      | "conversation_sessions"
      | "conversation_messages"
      | "visitor_personas";

    async function exactCount(
      table: VaultTable,
      filter?: (query: any) => any,
    ): Promise<number> {
      const query = supabase.from(table).select("id", { count: "exact", head: true });
      const { count, error } = await (filter ? filter(query) : query);
      if (error) {
        throw new Error(`Vault metrics unavailable (${table}): ${error.message}`);
      }
      if (count === null || count === undefined) {
        throw new Error(`Vault metrics unavailable (${table}): count not returned`);
      }
      return count;
    }

    // 1. Query counts from conversation_sessions
    const totalSessions = await exactCount("conversation_sessions");
    const immortalizedSessions = await exactCount("conversation_sessions", (q) =>
      q.eq("is_immortalized", true),
    );

    // 2. Query counts from conversation_messages
    const totalMessages = await exactCount("conversation_messages");
    const pseudonymizedMessages = await exactCount("conversation_messages", (q) =>
      q.eq("is_pseudonymized", true),
    );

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

    const nowMs = Date.now();
    return {
      totalSessions,
      immortalizedSessions,
      totalMessages,
      pseudonymizedMessages,
      visitorPersonasCount,
      vaultHealthStatus: deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence,
        nowMs,
      }),
      lastDrillEvidence,
      lastDrillStale:
        lastDrillEvidence !== null &&
        !isDrillEvidenceFresh(lastDrillEvidence.timestamp, nowMs),
    };
  });

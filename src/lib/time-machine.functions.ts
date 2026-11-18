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
    /** Application-recovery outcome (schema v2); null when not recorded. */
    appRecovery?: string | null;
    appCheckDetail?: {
      postgrest?: string;
      kong?: string;
      appServer?: string;
    } | null;
    /** Drill start to last healthy tier; null when unmeasured. */
    serviceRecoverySeconds?: number | null;
    /** Approved service-RTO target; null when none was supplied. */
    serviceRtoTargetSeconds?: number | null;
    serviceRtoCompliant?: boolean | null;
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

/** Parse a drill timestamp (YYYYMMDD_HHMMSSZ) to epoch milliseconds, or null.
 * Ranges are validated and the parsed date must round-trip: Date.UTC
 * normalizes out-of-range components (month 13, February 30), so a
 * normalize-and-compare step rejects non-calendar timestamps. */
export function parseDrillTimestamp(timestamp: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})Z$/.exec(timestamp);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  if (!Number.isFinite(ms)) return null;
  const roundTrip = new Date(ms);
  if (
    roundTrip.getUTCFullYear() !== year ||
    roundTrip.getUTCMonth() !== month - 1 ||
    roundTrip.getUTCDate() !== day ||
    roundTrip.getUTCHours() !== hour ||
    roundTrip.getUTCMinutes() !== minute ||
    roundTrip.getUTCSeconds() !== second
  ) {
    return null;
  }
  return ms;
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

/** Tables the drill must measure. A document missing any of them is incomplete. */
const REQUIRED_DRILL_TABLES = [
  "companies",
  "customer_accounts",
  "bookings",
  "services",
  "staff_members",
  "conversation_sessions",
  "conversation_messages",
  "visitor_personas",
] as const;

const COMMIT_ID_PATTERN = /^[0-9a-zA-Z._-]+$/;

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isCountOrNull(value: unknown): value is number | null {
  return value === null || isNonNegativeInteger(value);
}

/**
 * Parse one drill-evidence JSON document, validating the complete schema.
 * Returns null for malformed content, a non-object document, an empty
 * file, a missing or mistyped field, an unknown status, an invalid
 * commit identifier, an unsupported schema version, or any inconsistency
 * between the stored status and the measured fields: unusable evidence
 * is no evidence. In particular, a bare {"status": "SUCCESS"} must never
 * read as a healthy drill, and a document claiming SUCCESS while its
 * restore exit, checksum, missing-table, unverified-table, table-count,
 * or row-count fields say otherwise is rejected outright. The same rule
 * runs in reverse: a FAILURE document whose measured fields are all
 * green is equally inconsistent, because the drill's verdict is computed
 * from exactly these fields. The stored status is never trusted alone.
 *
 * Schema versions: documents without schema_version are legacy (written
 * before versioning) and are validated by the same field rules; a
 * present schema_version must be 1 or 2. Version 2 documents must carry
 * the application-recovery fields (outcome, per-tier detail, measured
 * service-recovery time, RTO target and compliance), validated with the
 * same strictness including consistency between the outcome, the tiers,
 * the measurement, and the compliance claim. Any other version is
 * unsupported and rejected.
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

  if (
    "schema_version" in record &&
    record.schema_version !== 1 &&
    record.schema_version !== 2
  ) {
    return null;
  }
  if (
    typeof record.drill_id !== "string" ||
    !record.drill_id.startsWith("drill_") ||
    record.drill_id.length <= "drill_".length
  ) {
    return null;
  }
  if (
    typeof record.timestamp !== "string" ||
    parseDrillTimestamp(record.timestamp) === null
  ) {
    return null;
  }
  if (
    typeof record.commit_sha !== "string" ||
    record.commit_sha === "unknown" ||
    record.commit_sha.length > 128 ||
    !COMMIT_ID_PATTERN.test(record.commit_sha)
  ) {
    return null;
  }
  if (typeof record.snapshot_archive !== "string" || record.snapshot_archive.length === 0) {
    return null;
  }
  if (typeof record.environment !== "string" || record.environment.length === 0) {
    return null;
  }
  if (!isNonNegativeInteger(record.duration_seconds)) {
    return null;
  }
  if (
    typeof record.rto_target_seconds !== "number" ||
    !Number.isFinite(record.rto_target_seconds) ||
    record.rto_target_seconds <= 0
  ) {
    return null;
  }
  if (typeof record.rto_compliant !== "boolean") {
    return null;
  }
  if (record.status !== "SUCCESS" && record.status !== "FAILURE") {
    return null;
  }
  if (!isNonNegativeInteger(record.restore_exit)) {
    return null;
  }
  const checksum = record.checksum_verified;
  if (
    checksum !== true &&
    checksum !== false &&
    checksum !== "true" &&
    checksum !== "false" &&
    checksum !== "no_sidecar"
  ) {
    return null;
  }
  if (!isCountOrNull(record.table_count)) {
    return null;
  }
  if (!isNonNegativeInteger(record.tables_verified_count)) {
    return null;
  }
  if (
    !Array.isArray(record.tables_missing) ||
    !record.tables_missing.every((t) => typeof t === "string" && t.length > 0)
  ) {
    return null;
  }
  if (
    !Array.isArray(record.tables_unverified) ||
    !record.tables_unverified.every((t) => typeof t === "string" && t.length > 0)
  ) {
    return null;
  }
  if (
    !record.row_counts ||
    typeof record.row_counts !== "object" ||
    Array.isArray(record.row_counts)
  ) {
    return null;
  }
  const rowCounts = record.row_counts as Record<string, unknown>;
  for (const table of REQUIRED_DRILL_TABLES) {
    if (!(table in rowCounts)) return null;
  }
  for (const value of Object.values(rowCounts)) {
    if (!isCountOrNull(value)) return null;
  }
  if (!isCountOrNull(record.fk_set_null_count)) {
    return null;
  }
  if (
    record.smoke_probe !== "not_run" &&
    record.smoke_probe !== "not_applicable" &&
    record.smoke_probe !== "passed" &&
    record.smoke_probe !== "failed"
  ) {
    return null;
  }

  // Application-recovery fields (schema version 2). Version 1 documents
  // may omit them; version 2 documents must carry them. Whenever any
  // of them is present, all of them must be present and valid, and the
  // outcome, the per-tier detail, the measurement, and the compliance
  // claim must agree with each other.
  const appFieldsPresent =
    "app_recovery" in record ||
    "app_check_detail" in record ||
    "service_recovery_seconds" in record ||
    "service_rto_target_seconds" in record ||
    "service_rto_compliant" in record;
  if (record.schema_version === 2 && !appFieldsPresent) {
    return null;
  }
  let appRecovery: string | null = null;
  let appCheckDetail: {
    postgrest: string;
    kong: string;
    appServer: string;
  } | null = null;
  let serviceRecoverySeconds: number | null = null;
  let serviceRtoTargetSeconds: number | null = null;
  let serviceRtoCompliant: boolean | null = null;
  if (appFieldsPresent) {
    if (
      record.app_recovery !== "passed" &&
      record.app_recovery !== "failed" &&
      record.app_recovery !== "not_run"
    ) {
      return null;
    }
    const detail = record.app_check_detail;
    if (!detail || typeof detail !== "object" || Array.isArray(detail)) {
      return null;
    }
    const detailRecord = detail as Record<string, unknown>;
    if (
      detailRecord.postgrest !== "passed" &&
      detailRecord.postgrest !== "failed" &&
      detailRecord.postgrest !== "not_run"
    ) {
      return null;
    }
    if (
      detailRecord.kong !== "passed" &&
      detailRecord.kong !== "failed" &&
      detailRecord.kong !== "not_run" &&
      detailRecord.kong !== "not_configured"
    ) {
      return null;
    }
    if (
      detailRecord.app_server !== "passed" &&
      detailRecord.app_server !== "failed" &&
      detailRecord.app_server !== "not_run" &&
      detailRecord.app_server !== "not_configured"
    ) {
      return null;
    }
    if (!isCountOrNull(record.service_recovery_seconds)) {
      return null;
    }
    const target = record.service_rto_target_seconds;
    if (
      target !== null &&
      (typeof target !== "number" || !Number.isFinite(target) || target <= 0)
    ) {
      return null;
    }
    const compliant = record.service_rto_compliant;
    if (compliant !== null && typeof compliant !== "boolean") {
      return null;
    }
    const seconds = record.service_recovery_seconds as number | null;
    const tiersFailed =
      detailRecord.postgrest === "failed" ||
      detailRecord.kong === "failed" ||
      detailRecord.app_server === "failed";
    if (record.app_recovery === "passed") {
      if (
        typeof seconds !== "number" ||
        tiersFailed ||
        detailRecord.postgrest === "not_run"
      ) {
        return null;
      }
    } else if (record.app_recovery === "failed") {
      if (!tiersFailed || seconds !== null) {
        return null;
      }
    } else if (
      detailRecord.postgrest !== "not_run" ||
      (detailRecord.kong !== "not_run" &&
        detailRecord.kong !== "not_configured") ||
      (detailRecord.app_server !== "not_run" &&
        detailRecord.app_server !== "not_configured") ||
      seconds !== null
    ) {
      return null;
    }
    if (typeof target === "number" && typeof seconds === "number") {
      if (compliant !== (seconds <= target)) {
        return null;
      }
    } else if (compliant !== null) {
      return null;
    }
    appRecovery = record.app_recovery as string;
    appCheckDetail = {
      postgrest: detailRecord.postgrest as string,
      kong: detailRecord.kong as string,
      appServer: detailRecord.app_server as string,
    };
    serviceRecoverySeconds = seconds;
    serviceRtoTargetSeconds = target as number | null;
    serviceRtoCompliant = compliant as boolean | null;
  }

  // Consistency: the stored status must equal the verdict the measured
  // fields imply. SUCCESS requires a zero restore exit, a verified
  // checksum, no missing or unverifiable tables, a positive measured
  // table count, and a numeric count for every required table.
  const checksumVerified = checksum === true || checksum === "true";
  const countsNumeric = REQUIRED_DRILL_TABLES.every(
    (table) => isNonNegativeInteger(rowCounts[table]),
  );
  const checksGreen =
    record.restore_exit === 0 &&
    checksumVerified &&
    (record.tables_missing as unknown[]).length === 0 &&
    (record.tables_unverified as unknown[]).length === 0 &&
    typeof record.table_count === "number" &&
    record.table_count > 0 &&
    countsNumeric;
  if ((record.status === "SUCCESS") !== checksGreen) {
    return null;
  }

  return {
    drillId: record.drill_id,
    timestamp: record.timestamp,
    durationSeconds: record.duration_seconds,
    rtoCompliant: record.rto_compliant,
    status: record.status,
    appRecovery,
    appCheckDetail,
    serviceRecoverySeconds,
    serviceRtoTargetSeconds,
    serviceRtoCompliant,
  };
}

const BACKUP_DIR = process.env.BACKUP_TARGET_DIR || "/var/lib/que/backups";
// Honor EVIDENCE_TARGET_DIR (the drill script's variable): an operator who
// drills to a persistent path produces evidence this surface must read.
// The default is the durable host path, shared with the deployed
// application: it survives fresh deploys and git clean, unlike the
// checkout directory, and is not subject to /tmp reaping.
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  process.env.EVIDENCE_TARGET_DIR || "/var/lib/que/dr-evidence",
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

    // 4. Latest drill evidence: the NEWEST rehearsal JSON only. If the
    // newest file is malformed or inconsistent, there is no usable
    // current evidence — falling back to an older SUCCESS would report
    // stale health as current. A malformed newest file yields null
    // (DEGRADED), never an older file's verdict.
    let lastDrillEvidence: VaultMetrics["lastDrillEvidence"] = null;
    if (fs.existsSync(EVIDENCE_DIR)) {
      const evidenceFiles = fs
        .readdirSync(EVIDENCE_DIR)
        .filter((f) => f.startsWith("rehearsal_") && f.endsWith(".json"))
        .sort()
        .reverse();

      const newest = evidenceFiles[0];
      if (newest) {
        try {
          lastDrillEvidence = parseDrillEvidenceFile(
            fs.readFileSync(path.join(EVIDENCE_DIR, newest), "utf8"),
          );
        } catch {
          lastDrillEvidence = null;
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

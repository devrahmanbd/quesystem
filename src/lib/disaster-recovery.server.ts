/**
 * Phase 18: Disaster Recovery — RPO/RTO Workload Tiers, Backup Age, WAL Gap Detection
 *
 * This module provides the server-side DR monitoring engine:
 *
 * - **RPO/RTO tier definitions** (Tier 1/2/3 workload classifications)
 * - **Backup age calculation** — how old is the last successful backup vs RPO target
 * - **WAL gap detection** — how far behind is WAL archiving
 * - **Drill lifecycle management** — start/complete/fail restore drills with timing
 * - **Compliance checking** — is the current state within RPO/RTO targets?
 * - **Security event logging** — RPO/RTO breaches emit to security_events
 *
 * Workload tiers (see SYSTEM.md section 9):
 *   Tier 1 (bookings, customers, payments, domain configs): RPO ≤ 15min, RTO ≤ 1h
 *   Tier 2 (notifications, audit log, analytics):           RPO ≤ 1h,   RTO ≤ 4h
 *   Tier 3 (marketing content, public SEO):                 RPO ≤ 24h,  RTO ≤ 24h
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { retiredDisasterRecoveryOperation } from "./disaster-recovery-retirement";

// ─── Tier Definitions ───────────────────────────────────────────────────────

/** Tables belonging to each workload tier */
export const WORKLOAD_TIERS = {
  tier_0: {
    label: "Continuous Time-Machine PITR & Immutable ML Vault",
    rpo_seconds: 0, // Continuous WAL streaming / sub-second point-in-time recovery
    rto_seconds: 300, // 5 minutes recovery objective
    tables: [
      "conversation_sessions",
      "conversation_messages",
      "visitor_personas",
      "support_tickets",
      "time_machine_snapshots",
      "bookings",
      "customer_accounts",
      "companies",
    ],
  },
  tier_1: {
    label: "Critical booking data",
    rpo_seconds: 900, // 15 minutes
    rto_seconds: 3600, // 1 hour
    tables: [
      "bookings",
      "customer_accounts",
      "payment_accounts",
      "payment_attempts",
      "payment_disputes",
      "domain_configurations",
      "companies",
      "company_members",
      "services",
      "staff_members",
    ],
  },
  tier_2: {
    label: "Operational records",
    rpo_seconds: 3600, // 1 hour
    rto_seconds: 14400, // 4 hours
    tables: [
      "notifications_sent",
      "security_events",
      "analytics_events",
      "abuse_reports",
      "audit_log",
      // Phase B/C ledgers + operations (TODO.md step 47)
      "page_lifecycle_events",
      "cms_operation_events",
      "post_operation_events",
      "company_member_role_history",
      "not_found_log",
      // Track 2: AI Support Agent & Telemetry tables
      "visitor_personas",
      "conversation_sessions",
      "conversation_messages",
      "support_tickets",
      "callback_requests",
      "company_knowledge_base",
    ],
  },
  tier_3: {
    label: "Public-facing content",
    rpo_seconds: 86400, // 24 hours
    rto_seconds: 86400, // 24 hours
    tables: [
      "pages",
      "page_versions",
      "published_pages",
      "builder_documents",
      "builder_versions",
      "builder_sites",
      "posts",
      "post_revisions",
      "categories",
      "tags",
      "post_categories",
      "post_tags",
      "media_assets",
      "media_folders",
      "nav_menus",
      "nav_menu_items",
      "content_settings",
      "seo_meta",
      "seo_redirects",
      "seo_settings",
      "cms_posts",
      "marketing_leads",
      "newsletter_subscribers",
    ],
  },
} as const;

export type WorkloadTier = keyof typeof WORKLOAD_TIERS;

// ─── Types ──────────────────────────────────────────────────────────────────

export interface BackupHealthSummary {
  tier: WorkloadTier;
  rpo_target_seconds: number;
  rto_target_seconds: number;
  last_backup_age_seconds: number | null;
  rpo_compliant: boolean;
  rpo_breached: boolean;
  wal_gap_seconds: number | null;
  wal_evidence_state: WalEvidenceState;
  wal_last_archived_age_seconds: number | null;
  wal_compliant: boolean;
  wal_alert: boolean;
  last_drill_status: string | null;
  last_drill_duration_seconds: number | null;
  last_drill_rto_compliant: boolean | null;
}

export interface DrillRecord {
  id: string;
  drill_type: string;
  tier: string;
  status: string;
  duration_seconds: number | null;
  rto_target_seconds: number;
  rto_compliant: boolean | null;
  last_backup_age_seconds: number | null;
  wal_gap_seconds: number | null;
  started_at: string;
  completed_at: string | null;
  environment: string;
  operator: string | null;
}

export interface WalArchiveState {
  singleton_key?: string;
  last_archived_segment: string;
  last_archived_at: string;
  gap_seconds: number;
  is_current: boolean;
  alert_sent_at: string | null;
}

/** A missing or stale archive observation must never be presented as healthy. */
export type WalEvidenceState = "current" | "stale" | "unknown";

export interface WalArchiveEvidence {
  state: WalEvidenceState;
  gap_seconds: number | null;
  last_archived_age_seconds: number | null;
  compliant: boolean;
  alert: boolean;
  threshold_seconds: number;
}

// ─── Core Functions ─────────────────────────────────────────────────────────

/**
 * Get the age of the last successful backup in seconds.
 * Returns null if no backup exists yet.
 */
export async function getLastBackupAgeSeconds(supabase: SupabaseClient): Promise<number | null> {
  const { data } = await supabase
    .from("backup_runs")
    .select("created_at")
    .eq("status", "success")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;
  return Math.floor((Date.now() - new Date(data.created_at).getTime()) / 1000);
}

/**
 * Get WAL gap in seconds — how far behind archiving is.
 */
export async function getWalGapSeconds(supabase: SupabaseClient): Promise<number | null> {
  const state = await getWalArchiveState(supabase);
  return state?.gap_seconds ?? null;
}

/**
 * Get the WAL archive state record.
 */
export async function getWalArchiveState(
  supabase: SupabaseClient,
): Promise<WalArchiveState | null> {
  const { data, error } = await supabase
    .from("wal_archive_state" as never)
    .select("*")
    .eq("singleton_key", "primary")
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[disaster-recovery] WAL archive state read failed:", error.message);
    return null;
  }

  return data ?? null;
}

/**
 * Classify archive evidence without manufacturing an RPO-safe value. Unknown
 * covers absent, malformed, future-dated, or unreadable observations.
 */
export function assessWalArchiveEvidence(
  state: Pick<WalArchiveState, "gap_seconds" | "last_archived_at" | "is_current"> | null,
  tier: WorkloadTier = "tier_1",
  now = Date.now(),
): WalArchiveEvidence {
  const rpo = WORKLOAD_TIERS[tier].rpo_seconds;
  const threshold_seconds = rpo === 0 ? 10 : rpo / 3;
  if (!state || !Number.isFinite(state.gap_seconds) || state.gap_seconds < 0) {
    return {
      state: "unknown",
      gap_seconds: null,
      last_archived_age_seconds: null,
      compliant: false,
      alert: true,
      threshold_seconds,
    };
  }

  const archivedAt = new Date(state.last_archived_at).getTime();
  if (!Number.isFinite(archivedAt) || archivedAt > now) {
    return {
      state: "unknown",
      gap_seconds: state.gap_seconds,
      last_archived_age_seconds: null,
      compliant: false,
      alert: true,
      threshold_seconds,
    };
  }

  const last_archived_age_seconds = Math.floor((now - archivedAt) / 1000);
  const stale =
    !state.is_current ||
    state.gap_seconds > threshold_seconds ||
    last_archived_age_seconds > threshold_seconds;

  return {
    state: stale ? "stale" : "current",
    gap_seconds: state.gap_seconds,
    last_archived_age_seconds,
    compliant: !stale,
    alert: stale,
    threshold_seconds,
  };
}

export async function getWalArchiveEvidence(
  supabase: SupabaseClient,
  tier: WorkloadTier = "tier_1",
): Promise<WalArchiveEvidence> {
  return assessWalArchiveEvidence(await getWalArchiveState(supabase), tier);
}

/**
 * Update WAL archive state — called by the WAL archiver cron after each
 * successful archive batch.
 */
export async function updateWalArchiveState(
  _supabase: SupabaseClient,
  _segment: string,
): Promise<void> {
  return retiredDisasterRecoveryOperation();
}

/**
 * Check if WAL gap exceeds alert threshold for a given tier.
 */
export async function checkWalGap(
  supabase: SupabaseClient,
  tier: WorkloadTier = "tier_1",
): Promise<WalArchiveEvidence> {
  return getWalArchiveEvidence(supabase, tier);
}

/**
 * Compute full backup health summary for a given tier.
 */
export async function getBackupHealthSummary(
  supabase: SupabaseClient,
  tier: WorkloadTier = "tier_1",
): Promise<BackupHealthSummary> {
  const config = WORKLOAD_TIERS[tier];
  const [backupAge, wal] = await Promise.all([
    getLastBackupAgeSeconds(supabase),
    getWalArchiveEvidence(supabase, tier),
  ]);

  // RPO compliance: backup must be younger than RPO target
  const rpo_compliant = backupAge !== null && backupAge <= config.rpo_seconds;
  const rpo_breached = backupAge === null || backupAge > config.rpo_seconds * 2;

  // Last drill info
  const { data: lastDrillData } = await supabase
    .from("drill_results" as never)
    .select("status, duration_seconds, rto_target_seconds, rpo_target_seconds")
    .eq("tier", tier)
    .eq("status", "success")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const lastDrill = lastDrillData as unknown as DrillResultRow | null;

  return {
    tier,
    rpo_target_seconds: config.rpo_seconds,
    rto_target_seconds: config.rto_seconds,
    last_backup_age_seconds: backupAge,
    rpo_compliant,
    rpo_breached,
    wal_gap_seconds: wal.gap_seconds,
    wal_evidence_state: wal.state,
    wal_last_archived_age_seconds: wal.last_archived_age_seconds,
    wal_compliant: wal.compliant,
    wal_alert: wal.alert,
    last_drill_status: lastDrill?.status ?? null,
    last_drill_duration_seconds: lastDrill?.duration_seconds ?? null,
    last_drill_rto_compliant:
      lastDrill?.duration_seconds !== null && lastDrill?.duration_seconds !== undefined
        ? lastDrill.duration_seconds <= config.rto_seconds
        : null,
  };
}

// ─── Drill Lifecycle ────────────────────────────────────────────────────────

export type DrillType = "weekly" | "monthly" | "quarterly";

/**
 * drill_results is absent from the generated Database type (stale
 * types.ts): the columns the health/list/read paths select, mirroring
 * DrillRecord where the row is returned as one.
 */
interface DrillResultRow {
  id: string;
  drill_type: string;
  tier: string;
  status: string;
  duration_seconds: number | null;
  rto_target_seconds: number;
  rpo_target_seconds: number | null;
  last_backup_age_seconds: number | null;
  wal_gap_seconds: number | null;
  started_at: string;
  completed_at: string | null;
  environment: string;
  operator: string | null;
}

/**
 * Start a new DR drill. Returns the drill ID.
 */
export async function startDrill(
  _supabase: SupabaseClient,
  _opts: {
    drillType: DrillType;
    tier: WorkloadTier;
    environment?: string;
    operator?: string;
  },
): Promise<string | null> {
  return retiredDisasterRecoveryOperation();
}

/**
 * Complete a drill with measured results.
 */
export async function completeDrill(
  _supabase: SupabaseClient,
  _opts: {
    drillId: string;
    status: "success" | "failure" | "timeout";
    durationSeconds: number;
    lastBackupAgeSeconds: number | null;
    walGapSeconds: number | null;
    tablesValidated?: number;
    validationQueriesPassed?: number;
    validationQueriesTotal?: number;
    appHealthChecksPassed?: number;
    appHealthChecksTotal?: number;
    notes?: string;
  },
): Promise<boolean> {
  return retiredDisasterRecoveryOperation();
}

/**
 * List recent drill results.
 */
export async function listDrillResults(
  supabase: SupabaseClient,
  opts: { limit?: number; drillType?: string; tier?: string } = {},
): Promise<DrillRecord[]> {
  let query = supabase
    .from("drill_results" as never)
    .select("*")
    .order("started_at", { ascending: false });

  if (opts.drillType) {
    query = query.eq("drill_type", opts.drillType);
  }
  if (opts.tier) {
    query = query.eq("tier", opts.tier);
  }

  const { data } = await query.limit(opts.limit ?? 20);
  const rows = (data ?? []) as unknown as DrillResultRow[];

  return rows.map((r) => ({
    id: r.id,
    drill_type: r.drill_type,
    tier: r.tier,
    status: r.status,
    duration_seconds: r.duration_seconds,
    rto_target_seconds: r.rto_target_seconds,
    rto_compliant: r.duration_seconds !== null ? r.duration_seconds <= r.rto_target_seconds : null,
    last_backup_age_seconds: r.last_backup_age_seconds,
    wal_gap_seconds: r.wal_gap_seconds,
    started_at: r.started_at,
    completed_at: r.completed_at,
    environment: r.environment,
    operator: r.operator,
  }));
}

/**
 * Get the most recent successful restore drill time.
 */
export async function getLastVerifiedRestore(
  supabase: SupabaseClient,
  tier: WorkloadTier = "tier_1",
): Promise<{ at: string | null; age_seconds: number | null } | null> {
  const { data } = await supabase
    .from("drill_results" as never)
    .select("completed_at")
    .eq("tier", tier)
    .eq("status", "success")
    .eq("drill_type", "monthly")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const row = data as unknown as { completed_at: string } | null;
  if (!row) return { at: null, age_seconds: null };

  const age = Math.floor((Date.now() - new Date(row.completed_at).getTime()) / 1000);
  return { at: row.completed_at, age_seconds: age };
}

// ─── Compliance Check ───────────────────────────────────────────────────────

/**
 * Full compliance check across all tiers. Returns true only if ALL tiers
 * are within their RPO targets and WAL gap is acceptable.
 */
export async function isDrCompliant(supabase: SupabaseClient): Promise<{
  compliant: boolean;
  summaries: BackupHealthSummary[];
  breaches: string[];
}> {
  const tiers: WorkloadTier[] = ["tier_1", "tier_2", "tier_3"];
  const summaries: BackupHealthSummary[] = [];
  const breaches: string[] = [];

  for (const tier of tiers) {
    const summary = await getBackupHealthSummary(supabase, tier);
    summaries.push(summary);

    if (!summary.rpo_compliant) {
      breaches.push(
        `${tier}: backup age ${summary.last_backup_age_seconds ?? "unknown"}s exceeds RPO ${summary.rpo_target_seconds}s`,
      );
    }
    if (summary.wal_evidence_state === "unknown") {
      breaches.push(`${tier}: WAL archive evidence unavailable; do not assume RPO coverage`);
    } else if (summary.wal_alert) {
      breaches.push(`${tier}: WAL archive state is stale (gap ${summary.wal_gap_seconds}s)`);
    }
  }

  return {
    compliant: breaches.length === 0,
    summaries,
    breaches,
  };
}

/**
 * Emit RPO/RTO breach alerts as security events. Called by cron or manually.
 */
export async function emitDrBreachAlerts(
  _supabase: SupabaseClient,
  _summaries: BackupHealthSummary[],
): Promise<number> {
  return retiredDisasterRecoveryOperation();
}

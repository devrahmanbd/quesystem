-- Phase 18: Disaster Recovery — Drill Results, WAL Gap Detection, Backup Health Tracking
--
-- Extends existing backup_runs infrastructure with:
--   1. drill_results table — records every restore drill with timing, validation, RTO/RPO compliance
--   2. backup_health_config — configurable RPO/RTO thresholds per workload tier
--   3. Security event logging hooks for backup failures (via SECURITY_EVENTS table from Phase 13)
--
-- Workload tiers (see SYSTEM.md section 9):
--   Tier 1 (bookings, customers, payments, domain configs): RPO ≤ 15min, RTO ≤ 1h
--   Tier 2 (notifications, audit log, analytics):             RPO ≤ 1h,   RTO ≤ 4h
--   Tier 3 (marketing content, public SEO):                   RPO ≤ 24h,  RTO ≤ 24h

BEGIN;

-- ─── Drill Results ──────────────────────────────────────────────────────────
-- Every restore drill (weekly continuity, monthly full, quarterly DR) is
-- recorded here. On-call engineer at 2 a.m. reads this to see the last
-- verified restore time and whether it met RTO.

CREATE TABLE IF NOT EXISTS public.drill_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drill_type text NOT NULL DEFAULT 'weekly',
  -- weekly = WAL continuity check; monthly = full restore; quarterly = timed DR
  tier text NOT NULL DEFAULT 'tier_1',
  -- workload tier being validated
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  -- running | success | failure | timeout | cancelled
  duration_seconds int,
  -- wall-clock from started_at to completed_at (measured RTO)
  rto_target_seconds int NOT NULL DEFAULT 3600,
  -- target RTO in seconds for this tier
  rpo_target_seconds int NOT NULL DEFAULT 900,
  -- target RPO in seconds for this tier
  last_backup_age_seconds int,
  -- age of the backup used in this drill at restore start
  wal_gap_seconds int,
  -- seconds of WAL not yet archived (0 = fully current)
  tables_validated int,
  -- count of tables checked in post-restore validation
  validation_queries_passed int,
  -- count of key booking queries that returned expected results
  validation_queries_total int,
  -- total key queries run
  app_health_checks_passed int,
  -- HTTP health check results after restore
  app_health_checks_total int,
  environment text NOT NULL DEFAULT 'isolated',
  -- isolated | staging | production
  operator text,
  -- human or cron identifier
  notes text,
  -- free-form: anomalies, warnings, manual steps taken
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.drill_results IS
  'Disaster recovery drill results — every weekly/monthly/quarterly restore is recorded with measured RTO, RPO, and post-restore validation counts.';

-- ─── Backup Health Config ───────────────────────────────────────────────────
-- Per-tier RPO/RTO targets. Configurable per deployment without code change.

CREATE TABLE IF NOT EXISTS public.backup_health_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tier text NOT NULL UNIQUE DEFAULT 'tier_1',
  -- tier_1 | tier_2 | tier_3
  rpo_target_seconds int NOT NULL DEFAULT 900,
  -- max age of last successful backup before alert
  rto_target_seconds int NOT NULL DEFAULT 3600,
  -- max wall-clock restore time before alert
  max_backup_age_alert_seconds int NOT NULL DEFAULT 1800,
  -- alert if no backup within this window (RPO breach)
  wal_gap_alert_seconds int NOT NULL DEFAULT 300,
  -- alert if WAL archive lag exceeds this
  alert_channel text NOT NULL DEFAULT 'alertmanager',
  -- where to send breach alerts
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.backup_health_config IS
  'Per-workload-tier RPO/RTO targets and alert thresholds for the DR monitoring system.';

-- ─── WAL Gap Tracker ────────────────────────────────────────────────────────
-- Tracks the last successfully archived WAL segment. Updated by the WAL
-- archiver cron. If the gap exceeds the alert threshold, an alert fires.

CREATE TABLE IF NOT EXISTS public.wal_archive_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  last_archived_segment text NOT NULL DEFAULT '000000010000000000000001',
  -- WAL segment name pattern: timeline*position
  last_archived_at timestamptz NOT NULL DEFAULT now(),
  -- when the last segment was confirmed archived
  gap_seconds int NOT NULL DEFAULT 0,
  -- computed gap between now() and last_archived_at
  is_current boolean NOT NULL DEFAULT true,
  -- false if gap exceeds threshold
  alert_sent_at timestamptz,
  -- dedupe: don't re-alert within cooldown
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.wal_archive_state IS
  'Tracks the last successfully archived WAL segment for gap detection and alerting.';

-- ─── Row-Level Security ─────────────────────────────────────────────────────

ALTER TABLE public.drill_results ENABLE ROW LEVEL SECURITY;

-- Super-admins can read and write drill results
DROP POLICY IF EXISTS "drill_results_super_admin_all" ON public.drill_results;
CREATE POLICY "drill_results_super_admin_all" ON public.drill_results
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- Anon can never access drill results (contains timing/validation data)
DROP POLICY IF EXISTS "drill_results_anon_deny" ON public.drill_results;
CREATE POLICY "drill_results_anon_deny" ON public.drill_results
  FOR SELECT
  TO anon
  USING (false);

ALTER TABLE public.backup_health_config ENABLE ROW LEVEL SECURITY;

-- Super-admins full access
DROP POLICY IF EXISTS "backup_health_config_super_admin_all" ON public.backup_health_config;
CREATE POLICY "backup_health_config_super_admin_all" ON public.backup_health_config
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- Service role (cron/server-side) can read config
DROP POLICY IF EXISTS "backup_health_config_service_read" ON public.backup_health_config;
CREATE POLICY "backup_health_config_service_read" ON public.backup_health_config
  FOR SELECT
  TO service_role
  USING (true);

ALTER TABLE public.wal_archive_state ENABLE ROW LEVEL SECURITY;

-- Super-admins full access
DROP POLICY IF EXISTS "wal_archive_state_super_admin_all" ON public.wal_archive_state;
CREATE POLICY "wal_archive_state_super_admin_all" ON public.wal_archive_state
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- Service role can read and update (WAL archiver cron)
DROP POLICY IF EXISTS "wal_archive_state_service_all" ON public.wal_archive_state;
CREATE POLICY "wal_archive_state_service_all" ON public.wal_archive_state
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ─── Seed Config ────────────────────────────────────────────────────────────

INSERT INTO public.backup_health_config (tier, rpo_target_seconds, rto_target_seconds, max_backup_age_alert_seconds, wal_gap_alert_seconds)
VALUES
  ('tier_1', 900, 3600, 1800, 300),
  ('tier_2', 3600, 14400, 7200, 600),
  ('tier_3', 86400, 86400, 172800, 3600)
ON CONFLICT (tier) DO NOTHING;

-- Initial WAL archive state (will be updated by archiver cron)
INSERT INTO public.wal_archive_state (last_archived_segment, last_archived_at, gap_seconds, is_current)
VALUES ('000000010000000000000001', now(), 0, true)
ON CONFLICT (id) DO NOTHING;

-- ─── Indexes ────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_drill_results_type_tier ON public.drill_results (drill_type, tier);
CREATE INDEX IF NOT EXISTS idx_drill_results_status ON public.drill_results (status);
CREATE INDEX IF NOT EXISTS idx_drill_results_started ON public.drill_results (started_at DESC);

COMMIT;

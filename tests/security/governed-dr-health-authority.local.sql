-- Phase 9 governed disaster-recovery health authority evidence.
-- Run only through the guarded P9 runner against an approved local disposable
-- database. This fixture creates synthetic evidence in one transaction and
-- ends in ROLLBACK. It never starts a backup, restore, drill, WAL update, or
-- alert, and it must never target production, a shared system, or user data.
BEGIN;
SET LOCAL statement_timeout = '15s';
SELECT set_config('app.security_test_target', :'p9_target_marker', true);

DO $$
BEGIN
  IF current_setting('app.security_test_target', true) IS DISTINCT FROM 'p9-disposable' THEN
    RAISE EXCEPTION 'Phase 9 authority fixture requires the runner-only disposable target marker';
  END IF;
END $$;

-- Synthetic identities are transaction-local and intentionally disclose no
-- customer, provider, deployment, backup-object, or recovery-run information.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('94000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p9-super-admin@example.invalid', '{}', '{}', now(), now()),
  ('94000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p9-unprivileged@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('94000000-0000-0000-0000-000000000001', 'super_admin'),
  ('94000000-0000-0000-0000-000000000002', 'staff')
ON CONFLICT DO NOTHING;

-- The fixture inserts only synthetic source evidence before assuming the
-- authenticated application role. It does not invoke a backup/drill/WAL/alert
-- command and rolls the evidence back at the end.
INSERT INTO public.backup_runs (stamp, status, bytes, sha256, object_key, destinations, created_at)
VALUES ('p9-synthetic-current', 'ok', 0, repeat('a', 64), NULL, '[]'::jsonb, now() - interval '60 seconds');

INSERT INTO public.wal_archive_state (last_archived_segment, last_archived_at, gap_seconds, is_current, updated_at)
VALUES ('000000010000000000000009', now() - interval '30 seconds', 15, true, now())
ON CONFLICT DO NOTHING;

INSERT INTO public.drill_results (
  drill_type, tier, started_at, completed_at, status, duration_seconds,
  rto_target_seconds, rpo_target_seconds, environment, operator, notes
)
VALUES
  ('monthly', 'tier_1', now() - interval '20 minutes', now() - interval '10 minutes', 'success', 600, 3600, 900, 'isolated', 'p9-fixture', 'synthetic evidence only'),
  ('monthly', 'tier_2', now() - interval '30 minutes', now() - interval '15 minutes', 'success', 900, 14400, 3600, 'isolated', 'p9-fixture', 'synthetic evidence only'),
  ('monthly', 'tier_3', now() - interval '40 minutes', now() - interval '20 minutes', 'success', 1200, 86400, 86400, 'isolated', 'p9-fixture', 'synthetic evidence only');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '94000000-0000-0000-0000-000000000001', true);

-- A super administrator may read exactly the bounded health and drill
-- projections. This asserts neither an operational backup nor a restoration.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.get_governed_dr_health()) <> 3 THEN
    RAISE EXCEPTION 'super-admin did not receive all governed DR health tiers';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.get_governed_dr_health()
    WHERE tier = 'tier_1'
      AND (backup_evidence_state <> 'current' OR wal_evidence_state <> 'current' OR overall_state <> 'compliant')
  ) THEN
    RAISE EXCEPTION 'synthetic current evidence did not remain truthful through the governed read model';
  END IF;

  IF (SELECT count(*) FROM public.list_governed_dr_drills(20)) < 3 THEN
    RAISE EXCEPTION 'super-admin did not receive governed redacted drill evidence';
  END IF;
END $$;

-- Direct table reads and writes are deliberately unavailable to application
-- roles. The redacted read RPC is the only supported application surface.
DO $$
BEGIN
  PERFORM * FROM public.backup_runs;
  RAISE EXCEPTION 'authenticated caller unexpectedly read backup_runs directly';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  INSERT INTO public.drill_results (drill_type, tier, status, environment)
  VALUES ('monthly', 'tier_1', 'success', 'isolated');
  RAISE EXCEPTION 'authenticated caller unexpectedly inserted a drill record';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  UPDATE public.wal_archive_state SET is_current = false;
  RAISE EXCEPTION 'authenticated caller unexpectedly updated WAL evidence';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '94000000-0000-0000-0000-000000000002', true);

-- An authenticated non-super-admin cannot infer recovery health or drill
-- evidence through the governed read RPC.
DO $$
BEGIN
  PERFORM * FROM public.get_governed_dr_health();
  RAISE EXCEPTION 'non-super-admin unexpectedly read governed DR health';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);

DO $$
BEGIN
  PERFORM * FROM public.get_governed_dr_health();
  RAISE EXCEPTION 'anonymous caller unexpectedly read governed DR health';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P9_LOCAL_GOVERNED_DR_HEALTH_AUTHORITY_OK' AS result;

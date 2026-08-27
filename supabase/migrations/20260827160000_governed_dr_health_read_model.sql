-- Phase 9: governed disaster-recovery health read model.
--
-- This migration does not create, configure, run, schedule, validate, retain,
-- restore, or alert on backups. It exposes compact evidence facts to a platform
-- super-admin only and removes application-role direct mutation/read paths.

ALTER TABLE public.backup_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wal_archive_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drill_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_health_config ENABLE ROW LEVEL SECURITY;

-- Existing Phase 18 policies grant full super-admin access. Phase 9 has no
-- application-owned DR control plane, so authenticated users receive only the
-- narrowly redacted SECURITY DEFINER read functions below.
DROP POLICY IF EXISTS "drill_results_super_admin_all" ON public.drill_results;
DROP POLICY IF EXISTS "drill_results_anon_deny" ON public.drill_results;
DROP POLICY IF EXISTS "backup_health_config_super_admin_all" ON public.backup_health_config;
DROP POLICY IF EXISTS "backup_health_config_service_read" ON public.backup_health_config;
DROP POLICY IF EXISTS "wal_archive_state_super_admin_all" ON public.wal_archive_state;
DROP POLICY IF EXISTS "wal_archive_state_service_all" ON public.wal_archive_state;

CREATE POLICY "governed_drill_results_no_direct_authenticated_access"
  ON public.drill_results FOR ALL TO authenticated
  USING (false) WITH CHECK (false);
CREATE POLICY "governed_backup_health_config_no_direct_authenticated_access"
  ON public.backup_health_config FOR ALL TO authenticated
  USING (false) WITH CHECK (false);
CREATE POLICY "governed_wal_archive_state_no_direct_authenticated_access"
  ON public.wal_archive_state FOR ALL TO authenticated
  USING (false) WITH CHECK (false);
CREATE POLICY "governed_backup_runs_no_direct_authenticated_access"
  ON public.backup_runs FOR ALL TO authenticated
  USING (false) WITH CHECK (false);

REVOKE ALL ON TABLE public.backup_runs FROM anon, authenticated;
REVOKE ALL ON TABLE public.wal_archive_state FROM anon, authenticated;
REVOKE ALL ON TABLE public.drill_results FROM anon, authenticated;
REVOKE ALL ON TABLE public.backup_health_config FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.assert_governed_dr_health_reader()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'governed_dr_health_unauthenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RAISE EXCEPTION 'governed_dr_health_forbidden' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_governed_dr_health()
RETURNS TABLE (
  tier text,
  rpo_target_seconds integer,
  rto_target_seconds integer,
  backup_evidence_state text,
  last_backup_age_seconds integer,
  backup_rpo_compliant boolean,
  wal_evidence_state text,
  wal_gap_seconds integer,
  wal_last_archived_age_seconds integer,
  wal_compliant boolean,
  drill_evidence_state text,
  last_verified_drill_at timestamptz,
  last_drill_duration_seconds integer,
  last_drill_rto_compliant boolean,
  overall_state text,
  observed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  observed_at_value timestamptz := now();
  backup_at_value timestamptz;
  wal_at_value timestamptz;
  wal_gap_value integer;
  wal_current_value boolean;
  tier_row record;
  drill_at_value timestamptz;
  drill_duration_value integer;
BEGIN
  PERFORM public.assert_governed_dr_health_reader();

  SELECT max(created_at)
  INTO backup_at_value
  FROM public.backup_runs
  WHERE status IN ('success', 'ok')
    AND created_at <= observed_at_value;

  SELECT last_archived_at, gap_seconds, is_current
  INTO wal_at_value, wal_gap_value, wal_current_value
  FROM public.wal_archive_state
  ORDER BY updated_at DESC
  LIMIT 1;

  FOR tier_row IN
    SELECT * FROM (VALUES
      ('tier_1'::text, 900::integer, 3600::integer),
      ('tier_2'::text, 3600::integer, 14400::integer),
      ('tier_3'::text, 86400::integer, 86400::integer)
    ) AS tier_values(tier, rpo_target_seconds, rto_target_seconds)
  LOOP
    tier := tier_row.tier;
    rpo_target_seconds := tier_row.rpo_target_seconds;
    rto_target_seconds := tier_row.rto_target_seconds;

    IF backup_at_value IS NULL OR backup_at_value > observed_at_value THEN
      backup_evidence_state := 'unknown';
      last_backup_age_seconds := NULL;
      backup_rpo_compliant := false;
    ELSE
      last_backup_age_seconds := floor(extract(epoch FROM observed_at_value - backup_at_value))::integer;
      backup_evidence_state := CASE
        WHEN last_backup_age_seconds <= rpo_target_seconds THEN 'current'
        ELSE 'stale'
      END;
      backup_rpo_compliant := backup_evidence_state = 'current';
    END IF;

    IF wal_at_value IS NULL
      OR wal_at_value > observed_at_value
      OR wal_gap_value IS NULL
      OR wal_gap_value < 0
      OR wal_current_value IS DISTINCT FROM true THEN
      wal_evidence_state := 'unknown';
      wal_gap_seconds := NULL;
      wal_last_archived_age_seconds := NULL;
      wal_compliant := false;
    ELSE
      wal_gap_seconds := wal_gap_value;
      wal_last_archived_age_seconds := floor(extract(epoch FROM observed_at_value - wal_at_value))::integer;
      wal_evidence_state := CASE
        WHEN wal_gap_seconds <= (rpo_target_seconds / 3)
          AND wal_last_archived_age_seconds <= (rpo_target_seconds / 3)
          THEN 'current'
        ELSE 'stale'
      END;
      wal_compliant := wal_evidence_state = 'current';
    END IF;

    SELECT completed_at, duration_seconds
    INTO drill_at_value, drill_duration_value
    FROM public.drill_results
    WHERE tier = tier_row.tier
      AND drill_type = 'monthly'
      AND status = 'success'
      AND completed_at IS NOT NULL
      AND completed_at <= observed_at_value
    ORDER BY completed_at DESC
    LIMIT 1;

    last_verified_drill_at := drill_at_value;
    last_drill_duration_seconds := drill_duration_value;
    last_drill_rto_compliant := CASE
      WHEN drill_at_value IS NULL OR drill_duration_value IS NULL THEN NULL
      ELSE drill_duration_value <= rto_target_seconds
    END;
    drill_evidence_state := CASE
      WHEN drill_at_value IS NULL THEN 'not_recorded'
      WHEN drill_at_value < observed_at_value - interval '90 days' THEN 'overdue_or_stale'
      ELSE 'verified'
    END;

    overall_state := CASE
      WHEN backup_evidence_state = 'unknown' OR wal_evidence_state = 'unknown' THEN 'unknown'
      WHEN backup_rpo_compliant AND wal_compliant THEN 'compliant'
      ELSE 'breach'
    END;
    observed_at := observed_at_value;
    RETURN NEXT;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_governed_dr_drills(_limit integer DEFAULT 20)
RETURNS TABLE (
  id uuid,
  tier text,
  drill_type text,
  status text,
  completed_at timestamptz,
  duration_seconds integer,
  rto_target_seconds integer,
  rto_compliant boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_governed_dr_health_reader();

  IF _limit IS NULL OR _limit < 1 OR _limit > 50 THEN
    RAISE EXCEPTION 'governed_dr_health_invalid_limit' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT drill.id,
    drill.tier,
    drill.drill_type,
    drill.status,
    drill.completed_at,
    drill.duration_seconds,
    drill.rto_target_seconds,
    CASE
      WHEN drill.duration_seconds IS NULL THEN NULL
      ELSE drill.duration_seconds <= drill.rto_target_seconds
    END
  FROM public.drill_results drill
  ORDER BY drill.started_at DESC
  LIMIT _limit;
END;
$$;

REVOKE ALL ON FUNCTION public.assert_governed_dr_health_reader() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_governed_dr_health() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_governed_dr_drills(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_governed_dr_health() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_governed_dr_drills(integer) TO authenticated;

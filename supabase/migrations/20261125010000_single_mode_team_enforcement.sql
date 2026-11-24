-- Backend workflows audit, finding F8 (2026-11-24):
-- in `single` mode the service's assigned_staff_ids means "only these
-- staff". The evaluator previously checked only that the staff row
-- belonged to the company, so slot discovery offered staff the service
-- was never assigned to. This re-creates
-- availability_slots_authoritative with that rule added; the body is
-- otherwise identical to 20260825190000_p3_authoritative_availability.
-- createPublicBooking enforces the same rule in TypeScript, so slot
-- discovery and admission cannot drift. An empty assigned_staff_ids
-- list still means "any staff of the company".

CREATE OR REPLACE FUNCTION public.availability_slots_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _local_date date,
  _party_size integer DEFAULT 1
) RETURNS TABLE (start_at timestamptz, end_at timestamptz, schedule_version integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record;
  s record;
  override_row record;
  window_row record;
  candidate_local timestamp;
  candidate_start timestamptz;
  candidate_end timestamptz;
  version_value integer;
BEGIN
  SELECT id, timezone, is_published, COALESCE(is_suspended, false) AS is_suspended
  INTO c FROM public.companies WHERE id = _company_id;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RETURN;
  END IF;

  SELECT id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(assignment_mode, 'single') AS assignment_mode, assigned_staff_ids
  INTO s FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true;
  IF s.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.staff_members sm WHERE sm.id = _staff_id AND sm.company_id = _company_id
  ) THEN
    RETURN;
  END IF;

  -- F8: single mode means "only these staff". An empty team list means
  -- any staff of the company; round-robin / collective are resolved by
  -- the booking admission path, not by this per-staff slot query.
  IF s.assignment_mode = 'single'
     AND s.assigned_staff_ids IS NOT NULL
     AND cardinality(s.assigned_staff_ids) > 0
     AND NOT (_staff_id = ANY(s.assigned_staff_ids)) THEN
    RETURN;
  END IF;

  SELECT COALESCE((
    SELECT version FROM public.company_schedule_versions WHERE company_id = _company_id
  ), 1) INTO version_value;

  IF s.is_event THEN
    IF s.event_start_at IS NOT NULL
       AND (s.event_start_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = _local_date
       AND public.is_booking_slot_available_authoritative(
         _company_id, _service_id, ARRAY[_staff_id], s.event_start_at, _party_size
       ) THEN
      start_at := s.event_start_at;
      end_at := COALESCE(s.event_end_at, s.event_start_at + make_interval(mins => s.duration_minutes));
      schedule_version := version_value;
      RETURN NEXT;
    END IF;
    RETURN;
  END IF;

  SELECT o.is_closed, o.start_time, o.end_time
  INTO override_row
  FROM public.staff_hour_overrides o
  WHERE o.company_id = _company_id AND o.staff_id = _staff_id AND o.override_date = _local_date;
  IF FOUND AND (override_row.is_closed OR override_row.start_time IS NULL OR override_row.end_time IS NULL) THEN
    RETURN;
  END IF;

  FOR window_row IN
    SELECT override_row.start_time AS start_time, override_row.end_time AS end_time
    WHERE FOUND
    UNION ALL
    SELECT a.start_time, a.end_time
    FROM public.staff_availability a
    WHERE NOT FOUND
      AND a.staff_id = _staff_id
      AND a.weekday = EXTRACT(DOW FROM _local_date)::smallint
  LOOP
    FOR candidate_local IN
      SELECT generate_series(
        _local_date::timestamp + window_row.start_time + make_interval(mins => s.buffer_before_min),
        _local_date::timestamp + window_row.end_time - make_interval(mins => s.duration_minutes + s.buffer_after_min),
        interval '15 minutes'
      )
    LOOP
      candidate_start := candidate_local AT TIME ZONE COALESCE(c.timezone, 'UTC');
      -- Skip a nonexistent local time in a DST spring-forward gap. Ambiguous
      -- fall-back times resolve consistently through PostgreSQL's timezone rule.
      IF (candidate_start AT TIME ZONE COALESCE(c.timezone, 'UTC')) <> candidate_local THEN
        CONTINUE;
      END IF;
      IF public.is_booking_slot_available_authoritative(
        _company_id, _service_id, ARRAY[_staff_id], candidate_start, _party_size
      ) THEN
        start_at := candidate_start;
        end_at := candidate_start + make_interval(mins => s.duration_minutes);
        schedule_version := version_value;
        RETURN NEXT;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

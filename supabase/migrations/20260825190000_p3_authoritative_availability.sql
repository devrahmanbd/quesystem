-- P3: a single, bounded authority for bookable-slot evaluation.  This migration
-- intentionally exposes only slot timestamps and a schedule version; calendar
-- titles, feed credentials, customer records, and raw conflict rows stay private.

CREATE TABLE IF NOT EXISTS public.company_schedule_versions (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.company_schedule_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "published companies read their schedule version" ON public.company_schedule_versions;
CREATE POLICY "published companies read their schedule version"
  ON public.company_schedule_versions FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = company_schedule_versions.company_id
        AND c.is_published = true
        AND c.is_suspended IS NOT TRUE
    )
  );
GRANT SELECT ON public.company_schedule_versions TO anon, authenticated;
GRANT ALL ON public.company_schedule_versions TO service_role;

CREATE OR REPLACE FUNCTION public.bump_company_schedule_version(_company_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _company_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.company_schedule_versions (company_id, version, updated_at)
  VALUES (_company_id, 1, now())
  ON CONFLICT (company_id) DO UPDATE
    SET version = public.company_schedule_versions.version + 1,
        updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_company_schedule_version_from_company_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.bump_company_schedule_version(COALESCE(NEW.company_id, OLD.company_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_company_schedule_version_from_staff_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_company_id uuid;
BEGIN
  SELECT sm.company_id INTO target_company_id
  FROM public.staff_members sm
  WHERE sm.id = COALESCE(NEW.staff_id, OLD.staff_id);
  PERFORM public.bump_company_schedule_version(target_company_id);
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS p3_staff_availability_schedule_version ON public.staff_availability;
CREATE TRIGGER p3_staff_availability_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.staff_availability
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_staff_row();

DROP TRIGGER IF EXISTS p3_staff_time_off_schedule_version ON public.staff_time_off;
CREATE TRIGGER p3_staff_time_off_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.staff_time_off
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_staff_row();

DROP TRIGGER IF EXISTS p3_staff_override_schedule_version ON public.staff_hour_overrides;
CREATE TRIGGER p3_staff_override_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.staff_hour_overrides
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

DROP TRIGGER IF EXISTS p3_company_holiday_schedule_version ON public.company_holidays;
CREATE TRIGGER p3_company_holiday_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.company_holidays
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

DROP TRIGGER IF EXISTS p3_external_feed_schedule_version ON public.external_calendar_feeds;
CREATE TRIGGER p3_external_feed_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.external_calendar_feeds
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

DROP TRIGGER IF EXISTS p3_service_schedule_version ON public.services;
CREATE TRIGGER p3_service_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.services
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

CREATE OR REPLACE FUNCTION public.is_booking_slot_available_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_ids uuid[],
  _slot_start timestamptz,
  _party_size integer DEFAULT 1
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record;
  s record;
  target_staff uuid[];
  target_count integer;
  scheduled_local_date date;
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  staff_id_item uuid;
  override_row record;
  overlap_party integer;
  daily_count integer;
  weekly_count integer;
BEGIN
  IF _party_size IS NULL OR _party_size < 1 OR _slot_start IS NULL THEN
    RETURN false;
  END IF;

  SELECT id, timezone, is_published, COALESCE(is_suspended, false) AS is_suspended
  INTO c
  FROM public.companies
  WHERE id = _company_id;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RETURN false;
  END IF;

  SELECT id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min,
         GREATEST(COALESCE(capacity, 1), 1) AS capacity,
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes,
         COALESCE(booking_window_days, 60) AS booking_window_days,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(allow_group, false) AS allow_group, COALESCE(max_party_size, 1) AS max_party_size,
         assignment_mode, COALESCE(daily_booking_cap, 0) AS daily_booking_cap,
         COALESCE(weekly_booking_cap, 0) AS weekly_booking_cap
  INTO s
  FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true;
  IF s.id IS NULL OR _party_size > s.capacity OR _party_size > s.max_party_size
     OR (NOT s.allow_group AND _party_size <> 1) THEN
    RETURN false;
  END IF;

  target_staff := ARRAY(
    SELECT DISTINCT value
    FROM unnest(COALESCE(_staff_ids, ARRAY[]::uuid[])) AS value
    WHERE value IS NOT NULL
  );
  IF cardinality(target_staff) = 0 THEN
    RETURN false;
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RETURN false;
  END IF;

  IF s.is_event THEN
    IF s.event_start_at IS NULL OR _slot_start <> s.event_start_at THEN
      RETURN false;
    END IF;
    slot_end := COALESCE(s.event_end_at, _slot_start + make_interval(mins => s.duration_minutes));
    SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0) INTO overlap_party
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND b.scheduled_at = _slot_start;
    RETURN overlap_party + _party_size <= s.capacity;
  END IF;

  IF _slot_start < now() + make_interval(mins => s.min_notice_minutes)
     OR _slot_start > now() + make_interval(days => s.booking_window_days) THEN
    RETURN false;
  END IF;

  scheduled_local_date := (_slot_start AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date;
  slot_end := _slot_start + make_interval(mins => s.duration_minutes);
  occupied_start := _slot_start - make_interval(mins => s.buffer_before_min);
  occupied_end := slot_end + make_interval(mins => s.buffer_after_min);

  IF EXISTS (
    SELECT 1 FROM public.company_holidays h
    WHERE h.company_id = _company_id AND h.holiday_date = scheduled_local_date
  ) THEN
    RETURN false;
  END IF;

  FOREACH staff_id_item IN ARRAY target_staff LOOP
    SELECT o.is_closed, o.start_time, o.end_time
    INTO override_row
    FROM public.staff_hour_overrides o
    WHERE o.company_id = _company_id
      AND o.staff_id = staff_id_item
      AND o.override_date = scheduled_local_date;

    IF FOUND THEN
      IF override_row.is_closed OR override_row.start_time IS NULL OR override_row.end_time IS NULL
         OR occupied_start < ((scheduled_local_date + override_row.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
         OR occupied_end > ((scheduled_local_date + override_row.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC')) THEN
        RETURN false;
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1
      FROM public.staff_availability a
      WHERE a.staff_id = staff_id_item
        AND a.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
        AND occupied_start >= ((scheduled_local_date + a.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
        AND occupied_end <= ((scheduled_local_date + a.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
    ) THEN
      RETURN false;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.staff_time_off t
    WHERE t.staff_id = ANY(target_staff)
      AND t.starts_at < occupied_end
      AND t.ends_at > occupied_start
  ) THEN
    RETURN false;
  END IF;

  -- A malformed stored busy block fails closed rather than silently creating a
  -- slot. Event titles and feed metadata are never selected or returned.
  IF EXISTS (
    SELECT 1
    FROM public.external_calendar_feeds f
    WHERE f.company_id = _company_id
      AND f.staff_id = ANY(target_staff)
      AND jsonb_typeof(COALESCE(f.busy_blocks, '[]'::jsonb)) <> 'array'
  ) THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.external_calendar_feeds f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.busy_blocks, '[]'::jsonb)) AS block(value)
    WHERE f.company_id = _company_id
      AND f.staff_id = ANY(target_staff)
      AND (
        jsonb_typeof(block.value->'start') <> 'string'
        OR jsonb_typeof(block.value->'end') <> 'string'
        OR (block.value->>'start') !~ '^\d{4}-\d{2}-\d{2}T'
        OR (block.value->>'end') !~ '^\d{4}-\d{2}-\d{2}T'
      )
  ) THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.external_calendar_feeds f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.busy_blocks, '[]'::jsonb)) AS block(value)
    WHERE f.company_id = _company_id
      AND f.staff_id = ANY(target_staff)
      AND (block.value->>'start')::timestamptz < occupied_end
      AND (block.value->>'end')::timestamptz > occupied_start
  ) THEN
    RETURN false;
  END IF;

  IF s.assignment_mode = 'collective' AND cardinality(target_staff) > 1 THEN
    IF EXISTS (
      SELECT 1
      FROM public.bookings b
      LEFT JOIN public.services booked_service ON booked_service.id = b.service_id
      WHERE b.company_id = _company_id
        AND b.staff_id = ANY(target_staff)
        AND b.status NOT IN ('cancelled', 'no_show')
        AND occupied_start < b.scheduled_at + make_interval(mins => COALESCE(booked_service.duration_minutes, 30) + COALESCE(booked_service.buffer_after_min, 0))
        AND occupied_end > b.scheduled_at - make_interval(mins => COALESCE(booked_service.buffer_before_min, 0))
    ) THEN
      RETURN false;
    END IF;
  ELSE
    SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0) INTO overlap_party
    FROM public.bookings b
    LEFT JOIN public.services booked_service ON booked_service.id = b.service_id
    WHERE b.company_id = _company_id
      AND b.staff_id = target_staff[1]
      AND b.status NOT IN ('cancelled', 'no_show')
      AND occupied_start < b.scheduled_at + make_interval(mins => COALESCE(booked_service.duration_minutes, 30) + COALESCE(booked_service.buffer_after_min, 0))
      AND occupied_end > b.scheduled_at - make_interval(mins => COALESCE(booked_service.buffer_before_min, 0));
    IF overlap_party + _party_size > s.capacity THEN
      RETURN false;
    END IF;
  END IF;

  IF s.daily_booking_cap > 0 THEN
    SELECT count(*) INTO daily_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND (b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = scheduled_local_date;
    IF daily_count >= s.daily_booking_cap THEN
      RETURN false;
    END IF;
  END IF;
  IF s.weekly_booking_cap > 0 THEN
    SELECT count(*) INTO weekly_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND date_trunc('week', b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))
          = date_trunc('week', _slot_start AT TIME ZONE COALESCE(c.timezone, 'UTC'));
    IF weekly_count >= s.weekly_booking_cap THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
END;
$$;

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
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at
  INTO s FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true;
  IF s.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.staff_members sm WHERE sm.id = _staff_id AND sm.company_id = _company_id
  ) THEN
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

REVOKE ALL ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer) TO anon, authenticated, service_role;

-- Re-apply the serialized admission function with an explicit final call to the
-- P3 schedule authority. Existing locks and detailed errors remain in place;
-- this shared check prevents drift between slot discovery and final admission.
CREATE OR REPLACE FUNCTION public.create_public_booking_serialized(
  _company_id uuid, _service_id uuid, _staff_id uuid, _assigned_staff_ids uuid[],
  _scheduled_at timestamptz, _customer_name text, _customer_email text,
  _customer_phone text, _notes text, _party_size integer,
  _question_answers jsonb DEFAULT '{}'::jsonb, _customer_account_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record; s record; plan_limit integer; used_count integer; scheduled_local_date date;
  slot_end timestamptz; overlap_party integer; booking_id uuid := gen_random_uuid();
  target_staff uuid[]; target_count integer; daily_count integer; weekly_count integer;
BEGIN
  IF _party_size IS NULL OR _party_size < 1 OR _party_size > 500 THEN
    RAISE EXCEPTION 'Invalid party size.' USING ERRCODE = '22023';
  END IF;
  IF _scheduled_at IS NULL OR _scheduled_at < now() THEN
    RAISE EXCEPTION 'Cannot book in the past.' USING ERRCODE = '22023';
  END IF;
  IF _customer_account_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customer_accounts ca WHERE ca.id = _customer_account_id
      AND ca.company_id = _company_id AND ca.user_id = auth.uid()
      AND lower(ca.email) = lower(COALESCE(_customer_email, ''))
  ) THEN
    RAISE EXCEPTION 'Invalid customer account.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:quota:' || _company_id::text || ':' || to_char(_scheduled_at, 'YYYY-MM'), 0
  ));
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:slot:' || _company_id::text || ':' || _staff_id::text || ':' || _scheduled_at::date::text, 0
  ));

  SELECT id, is_published, COALESCE(is_suspended, false) AS is_suspended, timezone INTO c
  FROM public.companies WHERE id = _company_id FOR SHARE;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RAISE EXCEPTION 'Company not available for booking.' USING ERRCODE = 'P0001';
  END IF;
  SELECT id, company_id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min, GREATEST(COALESCE(capacity, 1), 1) AS capacity,
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes, COALESCE(booking_window_days, 60) AS booking_window_days,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(allow_group, false) AS allow_group, COALESCE(max_party_size, 1) AS max_party_size,
         assignment_mode, COALESCE(daily_booking_cap, 0) AS daily_booking_cap,
         COALESCE(weekly_booking_cap, 0) AS weekly_booking_cap
  INTO s FROM public.services WHERE id = _service_id AND company_id = _company_id AND is_active = true FOR SHARE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Service not available.' USING ERRCODE = 'P0001'; END IF;
  IF s.is_event AND s.event_start_at IS NOT NULL AND _scheduled_at <> s.event_start_at THEN
    RAISE EXCEPTION 'Invalid event time.' USING ERRCODE = '22023';
  END IF;
  IF NOT s.is_event AND _scheduled_at < now() + make_interval(mins => s.min_notice_minutes) THEN
    RAISE EXCEPTION 'Bookings require additional notice.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT s.is_event AND _scheduled_at > now() + make_interval(days => s.booking_window_days) THEN
    RAISE EXCEPTION 'Booking is outside the booking window.' USING ERRCODE = 'P0001';
  END IF;
  IF _party_size > s.capacity OR (NOT s.allow_group AND _party_size <> 1) OR _party_size > s.max_party_size THEN
    RAISE EXCEPTION 'Party size exceeds service capacity.' USING ERRCODE = '22023';
  END IF;

  target_staff := ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(_assigned_staff_ids, ARRAY[_staff_id]::uuid[])) AS value);
  IF NOT (_staff_id = ANY(target_staff)) THEN target_staff := array_append(target_staff, _staff_id); END IF;
  SELECT count(*) INTO target_count FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM 1 FROM public.staff_members sm WHERE sm.id = ANY(target_staff) FOR SHARE;

  -- The final schedule decision is the same bounded authority used by the
  -- public and API slot readers. This occurs after advisory locks are held.
  IF NOT public.is_booking_slot_available_authoritative(
    _company_id, _service_id, target_staff, _scheduled_at, _party_size
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.max_bookings_per_month INTO plan_limit
  FROM public.subscriptions sub JOIN public.plans p ON p.id = sub.plan_id
  WHERE sub.company_id = _company_id FOR SHARE;
  IF plan_limit IS NOT NULL THEN
    SELECT count(*) INTO used_count FROM public.bookings b
    WHERE b.company_id = _company_id AND b.created_at >= date_trunc('month', now());
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, company_id, service_id, staff_id, assigned_staff_ids, question_answers,
    customer_name, customer_email, customer_phone, notes, scheduled_at,
    party_size, status, customer_account_id, recurrence_index
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, 0
  );
  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at);
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid) TO anon, authenticated, service_role;

-- Core booking admission: quota, capacity, availability, and the insert must share
-- one database transaction. The previous implementation checked each condition in
-- the application and inserted afterward, which permitted concurrent overbooking.

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _assigned_staff_ids uuid[],
  _scheduled_at timestamptz,
  _customer_name text,
  _customer_email text,
  _customer_phone text,
  _notes text,
  _party_size integer,
  _question_answers jsonb DEFAULT '{}'::jsonb,
  _customer_account_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record;
  s record;
  plan_limit integer;
  used_count integer;
  scheduled_local_date date;
  slot_end timestamptz;
  overlap_party integer;
  booking_id uuid := gen_random_uuid();
  target_staff uuid[];
  target_count integer;
  daily_count integer;
  weekly_count integer;
BEGIN
  IF _party_size IS NULL OR _party_size < 1 OR _party_size > 500 THEN
    RAISE EXCEPTION 'Invalid party size.' USING ERRCODE = '22023';
  END IF;
  IF _scheduled_at IS NULL OR _scheduled_at < now() THEN
    RAISE EXCEPTION 'Cannot book in the past.' USING ERRCODE = '22023';
  END IF;
  IF _customer_account_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customer_accounts ca
    WHERE ca.id = _customer_account_id
      AND ca.company_id = _company_id
      AND ca.user_id = auth.uid()
      AND lower(ca.email) = lower(COALESCE(_customer_email, ''))
  ) THEN
    RAISE EXCEPTION 'Invalid customer account.' USING ERRCODE = '42501';
  END IF;

  -- A company/month lock serializes plan quota admission across all staff.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:quota:' || _company_id::text || ':' || to_char(_scheduled_at, 'YYYY-MM'), 0
  ));
  -- A service/event lock or staff/day lock serializes capacity checks that can race.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:slot:' || _company_id::text || ':' || _staff_id::text || ':' || _scheduled_at::date::text, 0
  ));

  SELECT id, is_published, COALESCE(is_suspended, false) AS is_suspended, timezone
  INTO c
  FROM public.companies
  WHERE id = _company_id
  FOR SHARE;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RAISE EXCEPTION 'Company not available for booking.' USING ERRCODE = 'P0001';
  END IF;

  SELECT id, company_id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min, GREATEST(COALESCE(capacity, 1), 1) AS capacity,
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes,
         COALESCE(booking_window_days, 60) AS booking_window_days,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(allow_group, false) AS allow_group, COALESCE(max_party_size, 1) AS max_party_size,
         assignment_mode, COALESCE(daily_booking_cap, 0) AS daily_booking_cap,
         COALESCE(weekly_booking_cap, 0) AS weekly_booking_cap
  INTO s
  FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true
  FOR SHARE;
  IF s.id IS NULL THEN
    RAISE EXCEPTION 'Service not available.' USING ERRCODE = 'P0001';
  END IF;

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
  IF NOT (_staff_id = ANY(target_staff)) THEN
    target_staff := array_append(target_staff, _staff_id);
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;

  -- Lock selected staff rows so availability edits cannot interleave with admission.
  PERFORM 1 FROM public.staff_members sm WHERE sm.id = ANY(target_staff) FOR SHARE;

  scheduled_local_date := (_scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date;
  IF EXISTS (
    SELECT 1 FROM public.company_holidays h
    WHERE h.company_id = _company_id AND h.holiday_date = scheduled_local_date
  ) THEN
    RAISE EXCEPTION 'That date is closed.' USING ERRCODE = 'P0001';
  END IF;

  slot_end := _scheduled_at + make_interval(mins => CASE
    WHEN s.is_event AND s.event_end_at IS NOT NULL THEN GREATEST(5, round(extract(epoch FROM (s.event_end_at - _scheduled_at)) / 60)::integer)
    ELSE s.duration_minutes
  END);

  IF EXISTS (
    SELECT 1 FROM public.staff_time_off t
    WHERE t.staff_id = ANY(target_staff)
      AND t.starts_at < slot_end
      AND t.ends_at > _scheduled_at
  ) THEN
    RAISE EXCEPTION 'Staff unavailable at that time.' USING ERRCODE = 'P0001';
  END IF;

  -- Collective services require every selected team member to be free. Event and
  -- standard services otherwise use the aggregate party-capacity rule.
  IF s.assignment_mode = 'collective' AND cardinality(target_staff) > 1 THEN
    IF EXISTS (
      SELECT 1
      FROM public.bookings b
      LEFT JOIN public.services bs ON bs.id = b.service_id
      WHERE b.company_id = _company_id
        AND b.staff_id = ANY(target_staff)
        AND b.status NOT IN ('cancelled', 'no_show')
        AND _scheduled_at - make_interval(mins => s.buffer_before_min)
              < b.scheduled_at + make_interval(mins => COALESCE(bs.duration_minutes, 30) + COALESCE(bs.buffer_after_min, 0))
        AND slot_end + make_interval(mins => s.buffer_after_min)
              > b.scheduled_at - make_interval(mins => COALESCE(bs.buffer_before_min, 0))
    ) THEN
      RAISE EXCEPTION 'One or more team members are not available at that time.' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0)
    INTO overlap_party
    FROM public.bookings b
    LEFT JOIN public.services bs ON bs.id = b.service_id
    WHERE b.company_id = _company_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND ((s.is_event AND b.service_id = _service_id) OR (
        NOT s.is_event AND b.staff_id = _staff_id
        AND _scheduled_at - make_interval(mins => s.buffer_before_min)
              < b.scheduled_at + make_interval(mins => COALESCE(bs.duration_minutes, 30) + COALESCE(bs.buffer_after_min, 0))
        AND slot_end + make_interval(mins => s.buffer_after_min)
              > b.scheduled_at - make_interval(mins => COALESCE(bs.buffer_before_min, 0))
      ));
    IF overlap_party + _party_size > s.capacity THEN
      RAISE EXCEPTION '%', CASE WHEN s.is_event THEN 'This event is sold out.' ELSE 'That slot is already full.' END USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF s.daily_booking_cap > 0 THEN
    SELECT count(*) INTO daily_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND (b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = scheduled_local_date;
    IF daily_count >= s.daily_booking_cap THEN
      RAISE EXCEPTION 'Daily booking limit reached for this service.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF s.weekly_booking_cap > 0 THEN
    SELECT count(*) INTO weekly_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND date_trunc('week', b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))
          = date_trunc('week', _scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'));
    IF weekly_count >= s.weekly_booking_cap THEN
      RAISE EXCEPTION 'Weekly booking limit reached for this service.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT p.max_bookings_per_month
  INTO plan_limit
  FROM public.subscriptions sub
  JOIN public.plans p ON p.id = sub.plan_id
  WHERE sub.company_id = _company_id
  FOR SHARE;
  IF plan_limit IS NOT NULL THEN
    SELECT count(*) INTO used_count
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.created_at >= date_trunc('month', now());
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

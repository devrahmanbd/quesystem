-- Public booking helpers: expose only bounded, tenant-checked operations to anon/authenticated clients.
-- These replace direct service-role reads/mutations from user-facing booking functions.

CREATE OR REPLACE FUNCTION public.booking_blocks_for_day(
  _company_id uuid,
  _staff_id uuid,
  _day date
) RETURNS TABLE(
  scheduled_at timestamptz,
  party_size integer,
  duration_minutes integer,
  buffer_before_min integer,
  buffer_after_min integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.scheduled_at,
    COALESCE(b.party_size, 1)::integer,
    COALESCE(s.duration_minutes, 30)::integer,
    COALESCE(s.buffer_before_min, 0)::integer,
    COALESCE(s.buffer_after_min, 0)::integer
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.company_id = _company_id
    AND b.staff_id = _staff_id
    AND b.status NOT IN ('cancelled', 'no_show')
    AND b.scheduled_at >= (_day::timestamptz)
    AND b.scheduled_at < ((_day + 1)::timestamptz)
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = _company_id AND c.is_published = true AND COALESCE(c.is_suspended, false) = false
    )
    AND EXISTS (
      SELECT 1 FROM public.staff_members sm
      WHERE sm.id = _staff_id AND sm.company_id = _company_id
    );
$$;

CREATE OR REPLACE FUNCTION public.booking_overlap_party(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _slot_start timestamptz,
  _slot_end timestamptz,
  _buffer_before_minutes integer DEFAULT 0,
  _buffer_after_minutes integer DEFAULT 0,
  _is_event boolean DEFAULT false,
  _exclude_booking_id uuid DEFAULT NULL
) RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0)::integer
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.company_id = _company_id
    AND b.status NOT IN ('cancelled', 'no_show')
    AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = _company_id AND c.is_published = true AND COALESCE(c.is_suspended, false) = false
    )
    AND (
      (_is_event = true AND b.service_id = _service_id)
      OR (
        _is_event = false
        AND b.staff_id = _staff_id
        AND b.scheduled_at >= date_trunc('day', _slot_start)
        AND b.scheduled_at < date_trunc('day', _slot_start) + interval '1 day'
        AND (
          _slot_start - (COALESCE(_buffer_before_minutes, 0) || ' minutes')::interval
            < b.scheduled_at + ((COALESCE(s.duration_minutes, 30) + COALESCE(s.buffer_after_min, 0)) || ' minutes')::interval
          AND
          _slot_end + (COALESCE(_buffer_after_minutes, 0) || ' minutes')::interval
            > b.scheduled_at - (COALESCE(s.buffer_before_min, 0) || ' minutes')::interval
        )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.booking_round_robin_staff(
  _company_id uuid,
  _team uuid[]
) RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sm.id
  FROM unnest(COALESCE(_team, '{}'::uuid[])) AS team(id)
  JOIN public.staff_members sm ON sm.id = team.id AND sm.company_id = _company_id
  JOIN public.companies c ON c.id = sm.company_id
  LEFT JOIN public.bookings b
    ON b.staff_id = sm.id
   AND b.status NOT IN ('cancelled', 'no_show')
   AND b.scheduled_at >= now() - interval '30 days'
  WHERE c.is_published = true AND COALESCE(c.is_suspended, false) = false
  GROUP BY sm.id
  ORDER BY COUNT(b.id) ASC, sm.id ASC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.booking_team_has_clash(
  _company_id uuid,
  _team uuid[],
  _slot_start timestamptz,
  _slot_end timestamptz,
  _exclude_booking_id uuid DEFAULT NULL
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.bookings b
    LEFT JOIN public.services s ON s.id = b.service_id
    WHERE b.company_id = _company_id
      AND b.staff_id = ANY(COALESCE(_team, '{}'::uuid[]))
      AND b.status NOT IN ('cancelled', 'no_show')
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
      AND EXISTS (
        SELECT 1 FROM public.companies c
        WHERE c.id = _company_id AND c.is_published = true AND COALESCE(c.is_suspended, false) = false
      )
      AND _slot_start < b.scheduled_at + ((COALESCE(s.duration_minutes, 30) + COALESCE(s.buffer_after_min, 0)) || ' minutes')::interval
      AND _slot_end > b.scheduled_at - (COALESCE(s.buffer_before_min, 0) || ' minutes')::interval
  );
$$;

CREATE OR REPLACE FUNCTION public.booking_by_management_token(_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'scheduled_at', b.scheduled_at,
    'status', b.status,
    'customer_name', b.customer_name,
    'customer_email', b.customer_email,
    'party_size', b.party_size,
    'notes', b.notes,
    'company_id', b.company_id,
    'service_id', b.service_id,
    'staff_id', b.staff_id,
    'service', jsonb_build_object(
      'name', s.name,
      'duration_minutes', s.duration_minutes,
      'cancellation_window_hours', s.cancellation_window_hours,
      'min_notice_minutes', s.min_notice_minutes,
      'booking_window_days', s.booking_window_days,
      'is_event', s.is_event
    ),
    'staff', jsonb_build_object('display_name', st.display_name),
    'company', jsonb_build_object('name', c.name, 'slug', c.slug, 'timezone', c.timezone)
  )
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  LEFT JOIN public.staff_members st ON st.id = b.staff_id
  JOIN public.companies c ON c.id = b.company_id
  WHERE b.management_token = _token
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking_by_customer(
  _booking_id uuid,
  _customer_email text,
  _reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  window_hours integer;
BEGIN
  SELECT bk.id, bk.scheduled_at, bk.status, bk.customer_email, s.cancellation_window_hours
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = _booking_id;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF lower(COALESCE(b.customer_email, '')) <> lower(COALESCE(_customer_email, '')) THEN
    RAISE EXCEPTION 'Email does not match booking.';
  END IF;
  IF b.status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', true, 'booking_id', b.id);
  END IF;

  window_hours := COALESCE(b.cancellation_window_hours, 24);
  IF now() > b.scheduled_at - (window_hours || ' hours')::interval THEN
    RAISE EXCEPTION 'Cancellations must be made at least %h in advance.', window_hours;
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = _reason, updated_at = now()
  WHERE id = b.id;

  RETURN jsonb_build_object('ok', true, 'booking_id', b.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking_by_management_token(
  _token uuid,
  _reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  window_hours integer;
  late_fee integer;
BEGIN
  SELECT bk.id, bk.scheduled_at, bk.status,
         s.cancellation_window_hours, s.cancellation_cutoff_hours, s.allow_self_cancel, s.cancellation_fee_cents
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.management_token = _token;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF b.status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', true, 'fee', 0, 'booking_id', b.id);
  END IF;
  IF b.allow_self_cancel = false THEN
    RAISE EXCEPTION 'Self-cancellation is disabled for this service.';
  END IF;

  window_hours := COALESCE(b.cancellation_cutoff_hours, b.cancellation_window_hours, 24);
  late_fee := CASE WHEN now() > b.scheduled_at - (window_hours || ' hours')::interval THEN COALESCE(b.cancellation_fee_cents, 0) ELSE 0 END;
  IF now() > b.scheduled_at - (window_hours || ' hours')::interval AND late_fee = 0 THEN
    RAISE EXCEPTION 'Cancellations must be made at least %h in advance.', window_hours;
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = _reason, updated_at = now()
  WHERE id = b.id;

  RETURN jsonb_build_object('ok', true, 'fee', late_fee, 'booking_id', b.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reschedule_booking_by_management_token(
  _token uuid,
  _scheduled_at timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  window_hours integer;
  new_start timestamptz := _scheduled_at;
  new_end timestamptz;
  overlap_party integer;
BEGIN
  SELECT bk.id, bk.scheduled_at, bk.status, bk.company_id, bk.service_id, bk.staff_id, COALESCE(bk.party_size, 1) AS party_size,
         s.duration_minutes, s.buffer_before_min, s.buffer_after_min, s.capacity, s.cancellation_window_hours,
         s.cancellation_cutoff_hours, s.reschedule_cutoff_hours, s.allow_self_reschedule, s.min_notice_minutes,
         s.booking_window_days, s.is_event
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.management_token = _token;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF b.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled bookings cannot be rescheduled.';
  END IF;
  IF b.is_event THEN
    RAISE EXCEPTION 'Events cannot be rescheduled.';
  END IF;
  IF b.allow_self_reschedule = false THEN
    RAISE EXCEPTION 'Self-reschedule is disabled for this service.';
  END IF;

  window_hours := COALESCE(b.reschedule_cutoff_hours, b.cancellation_window_hours, 24);
  IF now() > b.scheduled_at - (window_hours || ' hours')::interval THEN
    RAISE EXCEPTION 'Changes must be made at least %h in advance.', window_hours;
  END IF;
  IF new_start < now() + (COALESCE(b.min_notice_minutes, 0) || ' minutes')::interval THEN
    RAISE EXCEPTION 'Too close to the new time.';
  END IF;
  IF new_start > now() + (COALESCE(b.booking_window_days, 60) || ' days')::interval THEN
    RAISE EXCEPTION 'Outside the booking window.';
  END IF;

  new_end := new_start + (COALESCE(b.duration_minutes, 30) || ' minutes')::interval;
  SELECT public.booking_overlap_party(
    b.company_id,
    b.service_id,
    b.staff_id,
    new_start,
    new_end,
    COALESCE(b.buffer_before_min, 0),
    COALESCE(b.buffer_after_min, 0),
    false,
    b.id
  ) INTO overlap_party;

  IF overlap_party + b.party_size > GREATEST(COALESCE(b.capacity, 1), 1) THEN
    RAISE EXCEPTION 'That slot is already full.';
  END IF;

  UPDATE public.bookings
  SET scheduled_at = new_start, status = 'pending', updated_at = now()
  WHERE id = b.id;

  RETURN jsonb_build_object('ok', true, 'booking_id', b.id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.booking_blocks_for_day(uuid, uuid, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_overlap_party(uuid, uuid, uuid, timestamptz, timestamptz, integer, integer, boolean, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_round_robin_staff(uuid, uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_team_has_clash(uuid, uuid[], timestamptz, timestamptz, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_by_management_token(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_booking_by_customer(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_booking_by_management_token(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reschedule_booking_by_management_token(uuid, timestamptz) TO anon, authenticated;

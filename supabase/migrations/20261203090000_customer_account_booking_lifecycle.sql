-- Linked customer access must disappear even if the booking retains its email.
DROP POLICY IF EXISTS "customer reads own bookings by email" ON public.bookings;
CREATE POLICY "linked customer reads own bookings" ON public.bookings
FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.customer_accounts a
    WHERE a.id = bookings.customer_account_id
      AND a.company_id = bookings.company_id
      AND a.user_id = auth.uid()
  )
);

ALTER TABLE public.booking_lifecycle_events
  DROP CONSTRAINT booking_lifecycle_events_actor_kind_check,
  ADD CONSTRAINT booking_lifecycle_events_actor_kind_check
    CHECK (actor_kind IN ('operator', 'customer_token', 'customer_email', 'customer_account', 'system', 'customer_session'));

-- Only the lifecycle authorities may write their audit rows. Existing token,
-- email and system entry points run as their definer and retain access.
REVOKE ALL ON FUNCTION public.record_booking_lifecycle_event(
  uuid, uuid, text, public.booking_status, public.booking_status, integer, integer
) FROM PUBLIC, anon, authenticated, service_role;

CREATE VIEW public.customer_account_booking_context AS
SELECT b.id, b.company_id, b.service_id, b.staff_id, b.scheduled_at, b.status,
       b.operation_version, b.confirm_deadline, a.user_id, c.slug,
       COALESCE(NULLIF(c.timezone, ''), 'UTC') AS timezone,
       COALESCE(c.confirm_deadline_hours, 24) AS deadline_hours,
       s.name AS service_name, s.duration_minutes, s.buffer_before_min, s.buffer_after_min,
       s.min_notice_minutes, s.booking_window_days,
       s.id IS NOT NULL AS has_service,
       COALESCE(s.is_event, false) AS is_event,
       COALESCE(s.allow_self_reschedule, true) AS allow_reschedule,
       COALESCE(s.allow_self_cancel, true) AS allow_cancel,
       COALESCE(s.reschedule_cutoff_hours, s.cancellation_window_hours, 24) AS reschedule_hours,
       COALESCE(s.cancellation_cutoff_hours, s.cancellation_window_hours, 24) AS cancellation_hours,
       COALESCE(s.cancellation_fee_cents, 0) AS cancellation_fee_cents,
       COALESCE(b.party_size, 1) AS party_size,
       ARRAY(
         SELECT DISTINCT staff FROM unnest(b.assigned_staff_ids || ARRAY[b.staff_id]) staff
         WHERE staff IS NOT NULL ORDER BY staff
       ) AS staff_ids
FROM public.bookings b
JOIN public.customer_accounts a ON a.id = b.customer_account_id AND a.company_id = b.company_id
JOIN public.companies c ON c.id = b.company_id
LEFT JOIN public.services s ON s.id = b.service_id AND s.company_id = b.company_id;

REVOKE ALL ON public.customer_account_booking_context FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.customer_account_booking_actions(
  b public.customer_account_booking_context, at_time timestamptz
) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public
AS $$
  SELECT CASE WHEN b.has_service AND b.scheduled_at > at_time
    AND b.status IN ('pending', 'confirmed')
    AND (b.status = 'confirmed' OR b.confirm_deadline IS NULL OR at_time <= b.confirm_deadline)
  THEN array_remove(ARRAY[
    CASE WHEN b.status = 'pending' THEN 'confirm' END,
    CASE WHEN b.allow_reschedule AND NOT b.is_event AND b.staff_id IS NOT NULL
      AND at_time <= b.scheduled_at - make_interval(hours => b.reschedule_hours) THEN 'reschedule' END,
    CASE WHEN b.allow_cancel AND (b.cancellation_fee_cents > 0
      OR at_time <= b.scheduled_at - make_interval(hours => b.cancellation_hours)) THEN 'cancel' END
  ], NULL) ELSE ARRAY[]::text[] END;
$$;

CREATE FUNCTION public.customer_account_booking_snapshot(
  b public.customer_account_booking_context, at_time timestamptz
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'serviceName', b.service_name,
    'staffNames', ARRAY(
      SELECT sm.display_name FROM public.staff_members sm
      WHERE sm.company_id = b.company_id AND sm.id = ANY(b.staff_ids)
        AND sm.display_name IS NOT NULL
      ORDER BY (sm.id = b.staff_id) DESC, sm.display_name, sm.id
    ),
    'scheduledAt', b.scheduled_at,
    'status', b.status,
    'version', b.operation_version,
    'confirmDeadline', b.confirm_deadline,
    'timezone', b.timezone,
    'actions', public.customer_account_booking_actions(b, at_time),
    'lateCancellation', b.cancellation_fee_cents > 0
      AND at_time > b.scheduled_at - make_interval(hours => b.cancellation_hours)
  );
$$;

-- The account page never selects raw booking columns.
CREATE FUNCTION public.list_customer_account_bookings(_slug text, _offset integer)
RETURNS SETOF jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT public.customer_account_booking_snapshot(b, statement_timestamp())
  FROM public.customer_account_booking_context b
  WHERE b.slug = _slug AND b.user_id = auth.uid()
  ORDER BY b.scheduled_at DESC, b.id DESC
  LIMIT 21 OFFSET greatest(_offset, 0);
$$;

CREATE FUNCTION public.customer_account_reschedule_has_quota(
  b public.customer_account_booking_context, at_time timestamptz
) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.subscriptions sub JOIN public.plans p ON p.id = sub.plan_id
    WHERE sub.company_id = b.company_id AND p.max_bookings_per_month IS NOT NULL
      AND (SELECT count(*) FROM public.bookings bk
           WHERE bk.company_id = b.company_id AND bk.id <> b.id
             AND bk.created_at >= date_trunc('month', at_time)) >= p.max_bookings_per_month
  );
$$;

CREATE FUNCTION public.get_customer_account_reschedule_slots(
  _slug text, _booking_id uuid, _expected_version integer, _local_date date
) RETURNS TABLE (start_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  b public.customer_account_booking_context;
  at_time timestamptz := statement_timestamp();
BEGIN
  SELECT * INTO b FROM public.customer_account_booking_context cb
  WHERE cb.id = _booking_id AND cb.slug = _slug AND cb.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking unavailable.' USING ERRCODE = 'PT404'; END IF;
  IF _expected_version IS DISTINCT FROM b.operation_version THEN
    RAISE EXCEPTION 'Booking changed.' USING ERRCODE = 'PT409';
  END IF;
  IF NOT ('reschedule' = ANY(public.customer_account_booking_actions(b, at_time))) THEN
    RAISE EXCEPTION 'Rescheduling is no longer allowed.' USING ERRCODE = 'PT422';
  END IF;
  IF public.check_rate_limit('reschedule.account.read', auth.uid()::text, 120, 3600) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Too many availability requests.' USING ERRCODE = 'PT429';
  END IF;
  IF _local_date IS NULL OR _local_date NOT BETWEEN (at_time AT TIME ZONE b.timezone)::date
    AND ((at_time + make_interval(days => COALESCE(b.booking_window_days, 60))) AT TIME ZONE b.timezone)::date
  THEN RETURN; END IF;

  IF NOT public.customer_account_reschedule_has_quota(b, at_time) THEN RETURN; END IF;

  RETURN QUERY
  SELECT slots.start_at FROM public.reschedule_offered_slots_authoritative(
    b.company_id, b.service_id, b.staff_id, b.staff_ids, _local_date, b.party_size, b.id
  ) slots
  WHERE slots.start_at <> b.scheduled_at
  ORDER BY slots.start_at;
END;
$$;

CREATE FUNCTION public.change_customer_account_booking(
  _slug text, _booking_id uuid, _expected_version integer, _action text,
  _scheduled_at timestamptz DEFAULT NULL, _reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  b public.customer_account_booking_context;
  updated public.customer_account_booking_context;
  actor uuid := auth.uid();
  at_time timestamptz;
  staff uuid;
  lock_day date;
  busy_start timestamptz;
  busy_end timestamptz;
  reason text := regexp_replace(_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g');
BEGIN
  -- Lock the link before the booking. Account deletion takes the same row
  -- first (the booking FK is ON DELETE SET NULL). A caller with no link
  -- does not get to acquire a lifecycle lock for somebody else's booking.
  PERFORM 1 FROM public.customer_accounts a
  JOIN public.companies c ON c.id = a.company_id
  JOIN public.bookings bk ON bk.customer_account_id = a.id AND bk.company_id = a.company_id
  WHERE bk.id = _booking_id AND c.slug = _slug AND a.user_id = actor
  FOR SHARE OF a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking unavailable.' USING ERRCODE = 'PT404'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  PERFORM 1 FROM public.bookings bk WHERE bk.id = _booking_id FOR UPDATE;

  SELECT * INTO b FROM public.customer_account_booking_context cb
  WHERE cb.id = _booking_id AND cb.slug = _slug AND cb.user_id = actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking unavailable.' USING ERRCODE = 'PT404'; END IF;
  IF _expected_version IS DISTINCT FROM b.operation_version THEN
    RAISE EXCEPTION 'Booking changed.' USING ERRCODE = 'PT409';
  END IF;

  at_time := clock_timestamp();
  IF _action IS NULL OR NOT (_action = ANY(public.customer_account_booking_actions(b, at_time))) THEN
    RAISE EXCEPTION 'This action is no longer allowed.' USING ERRCODE = 'PT422';
  END IF;

  CASE _action
    WHEN 'confirm' THEN
      UPDATE public.bookings SET status = 'confirmed', updated_at = at_time WHERE id = b.id;
    WHEN 'cancel' THEN
      IF reason IS NULL OR char_length(reason) NOT BETWEEN 3 AND 500 OR reason !~ '[[:alnum:]]' THEN
        RAISE EXCEPTION 'A cancellation reason is required.' USING ERRCODE = 'PT422';
      END IF;
      UPDATE public.bookings
      SET status = 'cancelled', cancelled_at = at_time, cancel_reason = reason, updated_at = at_time
      WHERE id = b.id;
    WHEN 'reschedule' THEN
      IF _scheduled_at IS NULL OR NOT isfinite(_scheduled_at) OR _scheduled_at = b.scheduled_at
        OR _scheduled_at < at_time + make_interval(mins => COALESCE(b.min_notice_minutes, 0))
        OR _scheduled_at > at_time + make_interval(days => COALESCE(b.booking_window_days, 60))
      THEN RAISE EXCEPTION 'Choose a new offered time.' USING ERRCODE = 'PT422'; END IF;

      busy_start := _scheduled_at - make_interval(mins => COALESCE(b.buffer_before_min, 0));
      busy_end := _scheduled_at + make_interval(mins =>
        COALESCE(b.duration_minutes, 30) + COALESCE(b.buffer_after_min, 0));
      FOREACH staff IN ARRAY b.staff_ids LOOP
        -- Match the existing admission/operator lock buckets. Local days
        -- are used by the evaluator and picker, not by these shared keys.
        FOR lock_day IN SELECT DISTINCT d FROM unnest(ARRAY[busy_start::date, busy_end::date]) d ORDER BY d LOOP
          PERFORM pg_advisory_xact_lock(hashtextextended(
            'que:slot:' || b.company_id::text || ':' || staff::text || ':' || lock_day::text, 0
          ));
        END LOOP;
      END LOOP;

      at_time := clock_timestamp();
      IF NOT ('reschedule' = ANY(public.customer_account_booking_actions(b, at_time))) THEN
        RAISE EXCEPTION 'Rescheduling is no longer allowed.' USING ERRCODE = 'PT422';
      END IF;
      IF _scheduled_at < at_time + make_interval(mins => COALESCE(b.min_notice_minutes, 0))
        OR NOT EXISTS (
          SELECT 1 FROM public.reschedule_offered_slots_authoritative(
            b.company_id, b.service_id, b.staff_id, b.staff_ids,
            (_scheduled_at AT TIME ZONE b.timezone)::date, b.party_size, b.id
          ) slots WHERE slots.start_at = _scheduled_at
        )
      THEN RAISE EXCEPTION 'This time is no longer available.' USING ERRCODE = 'PT409'; END IF;

      PERFORM 1
      FROM public.subscriptions sub JOIN public.plans p ON p.id = sub.plan_id
      WHERE sub.company_id = b.company_id FOR SHARE;
      IF NOT public.customer_account_reschedule_has_quota(b, at_time) THEN
        RAISE EXCEPTION 'The business has reached its monthly booking limit.' USING ERRCODE = 'PT422';
      END IF;

      UPDATE public.bookings
      SET scheduled_at = _scheduled_at, status = 'pending', updated_at = at_time,
          confirm_deadline = greatest(_scheduled_at - make_interval(hours => b.deadline_hours),
                                     at_time + interval '60 minutes')
      WHERE id = b.id;
  END CASE;

  SELECT * INTO STRICT updated FROM public.customer_account_booking_context WHERE id = b.id;
  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id,
    previous_status, next_status, previous_version, next_version
  ) VALUES (
    b.id, b.company_id, actor, 'customer_account',
    public.booking_lifecycle_event_operation_id(b.id, updated.operation_version),
    b.status, updated.status, b.operation_version, updated.operation_version
  );
  RETURN public.customer_account_booking_snapshot(updated, at_time);
END;
$$;

REVOKE ALL ON FUNCTION public.customer_account_booking_actions(public.customer_account_booking_context, timestamptz),
  public.customer_account_booking_snapshot(public.customer_account_booking_context, timestamptz),
  public.customer_account_reschedule_has_quota(public.customer_account_booking_context, timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.list_customer_account_bookings(text, integer),
  public.get_customer_account_reschedule_slots(text, uuid, integer, date),
  public.change_customer_account_booking(text, uuid, integer, text, timestamptz, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_customer_account_bookings(text, integer),
  public.get_customer_account_reschedule_slots(text, uuid, integer, date),
  public.change_customer_account_booking(text, uuid, integer, text, timestamptz, text)
  TO authenticated;

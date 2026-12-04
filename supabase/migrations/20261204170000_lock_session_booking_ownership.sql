-- Preserve the Q1 RPC signatures and result shapes. Lock the customer link
-- before the lifecycle lock, then re-check the complete ownership join while
-- acquiring the booking row. A concurrent unlink can clear the booking's link
-- without deleting the customer account in the same transaction.
-- The earlier RPC migration may already be applied in staging.

-- Preserve both account actor labels when upgrading databases that
-- previously applied only the Q1 constraint definition.
ALTER TABLE public.booking_lifecycle_events
  DROP CONSTRAINT booking_lifecycle_events_actor_kind_check,
  ADD CONSTRAINT booking_lifecycle_events_actor_kind_check CHECK (
    actor_kind IN ('operator', 'customer_token', 'customer_email', 'customer_account', 'system', 'customer_session')
  );

CREATE OR REPLACE FUNCTION public.confirm_booking_for_session_customer(
  _booking_id uuid,
  _expected_version integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  booking_id uuid;
  b record;
  updated_row public.bookings%ROWTYPE;
  updated_count integer;
BEGIN
  IF _expected_version IS NULL THEN
    RAISE EXCEPTION 'expected_version_required' USING ERRCODE = 'P0001';
  END IF;

  -- Ownership: the booking must be linked to a customer account the
  -- caller owns. No match (including auth.uid() NULL) is the same
  -- 'Booking not found.' an unknown token produces.
  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  JOIN public.customer_accounts ca
    ON ca.id = bk.customer_account_id
   AND ca.company_id = bk.company_id
  WHERE bk.id = _booking_id
    AND ca.user_id = auth.uid()
  FOR SHARE OF ca;

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.status, bk.confirm_deadline, bk.operation_version
  INTO b
  FROM public.bookings bk
  JOIN public.customer_accounts ca
    ON ca.id = bk.customer_account_id AND ca.company_id = bk.company_id
  WHERE bk.id = booking_id AND ca.user_id = auth.uid()
  FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  -- Version-first on this surface (a deliberate tightening over the
  -- token RPC's idempotency-first order): a caller holding a stale
  -- version is told so even when the desired end-state already holds.
  -- A replay carrying the CURRENT version still reaches the
  -- already_confirmed return below.
  IF _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = 'PT409';
  END IF;
  IF b.status = 'confirmed' THEN
    RETURN jsonb_build_object('ok', true, 'already_confirmed', true, 'booking_id', b.id);
  END IF;
  IF b.status <> 'pending' THEN
    RAISE EXCEPTION 'Booking cannot be confirmed.';
  END IF;
  IF b.confirm_deadline IS NOT NULL AND now() > b.confirm_deadline THEN
    RAISE EXCEPTION 'Confirmation deadline has passed.';
  END IF;

  UPDATE public.bookings
  SET status = 'confirmed', updated_at = now()
  WHERE id = b.id AND status = 'pending'
  RETURNING * INTO updated_row;
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = 'PT409';
  END IF;

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id,
    previous_status, next_status, previous_version, next_version
  ) VALUES (
    updated_row.id, updated_row.company_id, auth.uid(), 'customer_session',
    public.booking_lifecycle_event_operation_id(updated_row.id, updated_row.operation_version),
    'pending'::public.booking_status, 'confirmed'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  ) ON CONFLICT (operation_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'already_confirmed', false, 'booking_id', b.id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_booking_for_session_customer(
  _booking_id uuid,
  _expected_version integer,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  booking_id uuid;
  b record;
  updated_row public.bookings%ROWTYPE;
  window_hours integer;
  late_fee integer;
BEGIN
  IF _expected_version IS NULL THEN
    RAISE EXCEPTION 'expected_version_required' USING ERRCODE = 'P0001';
  END IF;

  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  JOIN public.customer_accounts ca
    ON ca.id = bk.customer_account_id
   AND ca.company_id = bk.company_id
  WHERE bk.id = _booking_id
    AND ca.user_id = auth.uid()
  FOR SHARE OF ca;

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.scheduled_at, bk.status, bk.operation_version,
         s.cancellation_window_hours, s.cancellation_cutoff_hours, s.allow_self_cancel, s.cancellation_fee_cents
  INTO b
  FROM public.bookings bk
  JOIN public.customer_accounts ca
    ON ca.id = bk.customer_account_id AND ca.company_id = bk.company_id
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = booking_id AND ca.user_id = auth.uid()
  FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  IF _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_cancel_conflict' USING ERRCODE = 'PT409';
  END IF;
  IF b.status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', true, 'fee', 0, 'booking_id', b.id);
  END IF;
  IF b.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Booking cannot be cancelled.';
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
  WHERE id = b.id
  RETURNING * INTO updated_row;

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id,
    previous_status, next_status, previous_version, next_version
  ) VALUES (
    updated_row.id, updated_row.company_id, auth.uid(), 'customer_session',
    public.booking_lifecycle_event_operation_id(updated_row.id, updated_row.operation_version),
    b.status, 'cancelled'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  ) ON CONFLICT (operation_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'fee', late_fee, 'booking_id', b.id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.reschedule_booking_for_session_customer(
  _booking_id uuid,
  _expected_version integer,
  _scheduled_at timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  booking_id uuid;
  b record;
  target_staff uuid[];
  plan_limit integer;
  used_count integer;
  deadline_hours integer := 24;
  new_deadline timestamptz;
  updated_row public.bookings%ROWTYPE;
  window_hours integer;
  new_start timestamptz := _scheduled_at;
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  lock_dates date[];
  staff_id_item uuid;
  lock_date date;
BEGIN
  IF _expected_version IS NULL THEN
    RAISE EXCEPTION 'expected_version_required' USING ERRCODE = 'P0001';
  END IF;

  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  JOIN public.customer_accounts ca
    ON ca.id = bk.customer_account_id
   AND ca.company_id = bk.company_id
  WHERE bk.id = _booking_id
    AND ca.user_id = auth.uid()
  FOR SHARE OF ca;

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.scheduled_at, bk.status, bk.operation_version, bk.company_id, bk.service_id, bk.staff_id,
         bk.assigned_staff_ids, COALESCE(bk.party_size, 1) AS party_size,
         s.duration_minutes, s.buffer_before_min, s.buffer_after_min, s.capacity, s.cancellation_window_hours,
         s.cancellation_cutoff_hours, s.reschedule_cutoff_hours, s.allow_self_reschedule, s.min_notice_minutes,
         s.booking_window_days, s.is_event
  INTO b
  FROM public.bookings bk
  JOIN public.customer_accounts ca
    ON ca.id = bk.customer_account_id AND ca.company_id = bk.company_id
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = booking_id AND ca.user_id = auth.uid()
  FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  IF _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_reschedule_conflict' USING ERRCODE = 'PT409';
  END IF;
  IF b.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Booking cannot be rescheduled.';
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

  target_staff := ARRAY(
    SELECT DISTINCT value FROM unnest(
      COALESCE(b.assigned_staff_ids, ARRAY[b.staff_id]::uuid[])
    ) AS value ORDER BY value
  );
  IF NOT (b.staff_id = ANY(target_staff)) THEN
    target_staff := ARRAY(
      SELECT value FROM unnest(target_staff || b.staff_id) AS value ORDER BY value
    );
  END IF;
  slot_end := new_start + make_interval(mins => COALESCE(b.duration_minutes, 30));
  occupied_start := new_start - make_interval(mins => COALESCE(b.buffer_before_min, 0));
  occupied_end := slot_end + make_interval(mins => COALESCE(b.buffer_after_min, 0));
  lock_dates := ARRAY(
    SELECT DISTINCT d FROM unnest(ARRAY[occupied_start::date, occupied_end::date]) AS d ORDER BY d
  );
  FOREACH staff_id_item IN ARRAY target_staff LOOP
    FOREACH lock_date IN ARRAY lock_dates LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(
        'que:slot:' || b.company_id::text || ':' || staff_id_item::text || ':' || lock_date::text, 0
      ));
    END LOOP;
  END LOOP;

  IF NOT public.is_booking_slot_available_authoritative(b.company_id, b.service_id, target_staff, new_start, b.party_size, b.id) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT public.is_offered_slot_authoritative(
    b.company_id, b.service_id, b.staff_id, new_start, b.party_size, b.id
  ) THEN
    RAISE EXCEPTION 'slot_not_offered' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.max_bookings_per_month INTO plan_limit
  FROM public.subscriptions sub
  JOIN public.plans p ON p.id = sub.plan_id
  WHERE sub.company_id = b.company_id
  FOR SHARE;
  IF plan_limit IS NOT NULL THEN
    SELECT count(*) INTO used_count
    FROM public.bookings bk
    WHERE bk.company_id = b.company_id
      AND bk.id <> b.id
      AND bk.created_at >= date_trunc('month', now());
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT COALESCE(c.confirm_deadline_hours, 24) INTO deadline_hours
  FROM public.companies c WHERE c.id = b.company_id;
  new_deadline := GREATEST(
    new_start - make_interval(hours => deadline_hours),
    now() + interval '60 minutes'
  );

  UPDATE public.bookings
  SET scheduled_at = new_start, status = 'pending', confirm_deadline = new_deadline, updated_at = now()
  WHERE id = b.id
  RETURNING * INTO updated_row;

  -- F-H1 guard, mirrored: record the event only when the update
  -- actually advanced operation_version.
  IF updated_row.operation_version > b.operation_version THEN
    INSERT INTO public.booking_lifecycle_events (
      booking_id, company_id, actor_id, actor_kind, operation_id,
      previous_status, next_status, previous_version, next_version
    ) VALUES (
      updated_row.id, updated_row.company_id, auth.uid(), 'customer_session',
      public.booking_lifecycle_event_operation_id(updated_row.id, updated_row.operation_version),
      b.status, 'pending'::public.booking_status,
      updated_row.operation_version - 1, updated_row.operation_version
    ) ON CONFLICT (operation_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'booking_id', b.id,
    'scheduled_at', updated_row.scheduled_at,
    'confirm_deadline', updated_row.confirm_deadline,
    'operation_version', updated_row.operation_version
  );
END;
$function$;

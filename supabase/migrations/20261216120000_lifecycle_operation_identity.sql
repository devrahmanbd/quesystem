-- Lifecycle operation identity: one client operation ID names exactly one
-- (booking, actor, payload) across every operator lifecycle command.
--
-- Before this migration the three operator commands serialized per booking
-- only. The same operation ID racing on two different bookings missed the
-- uncommitted event on both sides and the loser surfaced the raw
-- booking_lifecycle_events_operation_id_key uniqueness error. A sequential
-- reuse with a different payload on the same booking also replayed the
-- original result silently.
--
-- The commands now take an operation advisory lock after the booking lock
-- and before the replay check, so a concurrent reuse waits, then reads the
-- winner's committed event and answers with the deliberate stable conflict
-- (23505, booking_*_operation_conflict) instead of the raw index error.
-- Same booking, actor and payload replays the original status/version with
-- no new event, version change or cancellation work. Cross-actor reuse is
-- checked only after authorization on the caller's target booking and
-- reveals nothing about the original actor's result.
--
-- operation_payload stores a SHA-256 hash of the canonical command payload
-- (command, expected version, and target status / reason / instant). Rows
-- written before this migration keep NULL and replay on the derivable
-- identity (booking, actor, previous version, next status, and for
-- cancellations the recorded reason); a legacy reschedule target instant
-- cannot be re-verified and is accepted. Deterministic-ID writers
-- (customer token/session, operator admission) are unchanged: they already
-- insert ON CONFLICT DO NOTHING with booking-derived operation IDs.

ALTER TABLE public.booking_lifecycle_events
  ADD COLUMN IF NOT EXISTS operation_payload text;

COMMENT ON COLUMN public.booking_lifecycle_events.operation_payload IS
  'SHA-256 of the canonical operator command payload for client operation IDs; NULL for deterministic-ID and pre-20261216120000 rows.';

CREATE OR REPLACE FUNCTION public.transition_booking_for_operator(
  _booking_id uuid,
  _expected_version integer,
  _next_status public.booking_status,
  _operation_id uuid
)
RETURNS TABLE (
  id uuid,
  status public.booking_status,
  operation_version integer,
  cancelled_at timestamptz,
  cancel_reason text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_row public.bookings%ROWTYPE;
  previous_status public.booking_status;
  existing_event public.booking_lifecycle_events%ROWTYPE;
  operation_payload_hash text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_transition_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _expected_version IS NULL OR _expected_version < 1 OR _operation_id IS NULL THEN
    RAISE EXCEPTION 'booking_transition_invalid_version' USING ERRCODE = '22023';
  END IF;
  IF _next_status IS NULL OR _next_status = 'cancelled'::public.booking_status THEN
    RAISE EXCEPTION 'booking_transition_cancellation_required' USING ERRCODE = '22023';
  END IF;

  operation_payload_hash := encode(sha256(convert_to(
    'transition|' || _expected_version::text || '|' || _next_status::text, 'UTF8')), 'hex');

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_transition_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.operator_booking_scope(
      booking_row.company_id, booking_row.staff_id, booking_row.assigned_staff_ids, 'bookings.edit', true
    )
    OR public.lock_manager_booking_scope(booking_row.company_id, booking_row.location_id)
  ) THEN
    RAISE EXCEPTION 'booking_transition_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Serialize one client operation identity across bookings: the booking
  -- lock alone cannot stop the same operation ID racing on two bookings,
  -- where both sides would miss the uncommitted event and collide on the
  -- unique index. Lock order is booking, then operation; the operation
  -- holder already holds its booking and never waits for another booking,
  -- so this cannot cycle. After waiting, the replay check below reads the
  -- winner's committed event and answers deliberately.
  PERFORM pg_advisory_xact_lock(hashtextextended('que:lifecycle-operation:' || _operation_id::text, 0));

  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id IS DISTINCT FROM auth.uid()
       OR existing_event.previous_version <> _expected_version
       OR existing_event.next_status <> _next_status
       OR (existing_event.operation_payload IS NOT NULL
           AND existing_event.operation_payload <> operation_payload_hash) THEN
      RAISE EXCEPTION 'booking_transition_operation_conflict' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT booking_row.id, existing_event.next_status, existing_event.next_version,
      booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
    RETURN;
  END IF;

  IF _expected_version <> booking_row.operation_version THEN
    RAISE EXCEPTION 'booking_transition_conflict' USING ERRCODE = 'PT409';
  END IF;
  IF NOT (
    (booking_row.status = 'pending'::public.booking_status AND _next_status = 'confirmed'::public.booking_status)
    OR (booking_row.status = 'confirmed'::public.booking_status AND _next_status IN ('completed'::public.booking_status, 'no_show'::public.booking_status))
  ) THEN
    RAISE EXCEPTION 'booking_transition_invalid' USING ERRCODE = '22023';
  END IF;

  previous_status := booking_row.status;
  UPDATE public.bookings b SET
    status = _next_status,
    operation_version = b.operation_version + 1
  WHERE b.id = booking_row.id
  RETURNING * INTO booking_row;

  BEGIN
    INSERT INTO public.booking_lifecycle_events (
      booking_id, company_id, actor_id, actor_kind, operation_id, previous_status, next_status, previous_version, next_version, operation_payload
    ) VALUES (
      booking_row.id, booking_row.company_id, auth.uid(), 'operator', _operation_id, previous_status, _next_status,
      _expected_version, booking_row.operation_version, operation_payload_hash
    );
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'booking_transition_operation_conflict' USING ERRCODE = '23505';
  END;

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking_for_authorized_operator(
  _booking_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _reason text
)
RETURNS TABLE (
  id uuid,
  status public.booking_status,
  operation_version integer,
  cancelled_at timestamptz,
  cancel_reason text,
  updated_at timestamptz,
  cancellation_work_id uuid,
  cancellation_work_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_row public.bookings%ROWTYPE;
  existing_event public.booking_lifecycle_events%ROWTYPE;
  previous_status public.booking_status;
  event_id uuid;
  work_row public.booking_cancellation_work%ROWTYPE;
  delivery_is_enabled boolean;
  normalized_reason text;
  operation_payload_hash text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_cancellation_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_reason := btrim(coalesce(_reason, ''));
  IF _expected_version IS NULL OR _expected_version < 1 OR _operation_id IS NULL OR char_length(normalized_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'booking_cancellation_invalid' USING ERRCODE = '22023';
  END IF;

  operation_payload_hash := encode(sha256(convert_to(
    'cancel|' || _expected_version::text || '|' || normalized_reason, 'UTF8')), 'hex');

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_cancellation_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.operator_booking_scope(
      booking_row.company_id, booking_row.staff_id, booking_row.assigned_staff_ids, 'bookings.cancel', true
    )
    OR public.lock_manager_booking_scope(booking_row.company_id, booking_row.location_id)
  ) THEN
    RAISE EXCEPTION 'booking_cancellation_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Replay remains an authorization-checked read of the same actor/booking only,
  -- and fails closed when the durable record is unexpectedly absent or inconsistent.
  -- Serialize one client operation identity across bookings: the booking
  -- lock alone cannot stop the same operation ID racing on two bookings,
  -- where both sides would miss the uncommitted event and collide on the
  -- unique index. Lock order is booking, then operation; the operation
  -- holder already holds its booking and never waits for another booking,
  -- so this cannot cycle. After waiting, the replay check below reads the
  -- winner's committed event and answers deliberately.
  PERFORM pg_advisory_xact_lock(hashtextextended('que:lifecycle-operation:' || _operation_id::text, 0));

  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id IS DISTINCT FROM auth.uid()
       OR existing_event.previous_version <> _expected_version
       OR existing_event.next_status <> 'cancelled'::public.booking_status
       OR (existing_event.operation_payload IS NOT NULL
           AND existing_event.operation_payload <> operation_payload_hash) THEN
      RAISE EXCEPTION 'booking_cancellation_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO work_row FROM public.booking_cancellation_work WHERE lifecycle_event_id = existing_event.id;
    IF NOT FOUND
      OR work_row.booking_id <> booking_row.id
      OR work_row.company_id <> booking_row.company_id
      OR work_row.operation_id <> _operation_id
      OR work_row.requested_by <> auth.uid() THEN
      RAISE EXCEPTION 'booking_cancellation_work_inconsistent' USING ERRCODE = 'P0001';
    END IF;
    IF work_row.cancellation_reason <> normalized_reason THEN
      RAISE EXCEPTION 'booking_cancellation_operation_conflict' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT booking_row.id, existing_event.next_status, existing_event.next_version,
      booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at,
      work_row.id, work_row.status;
    RETURN;
  END IF;

  IF _expected_version <> booking_row.operation_version THEN
    RAISE EXCEPTION 'booking_cancellation_version_conflict' USING ERRCODE = 'PT409';
  END IF;
  IF booking_row.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RAISE EXCEPTION 'booking_cancellation_invalid' USING ERRCODE = '22023';
  END IF;

  previous_status := booking_row.status;
  UPDATE public.bookings b SET
    status = 'cancelled'::public.booking_status,
    cancelled_at = now(),
    cancel_reason = normalized_reason,
    operation_version = b.operation_version + 1
  WHERE b.id = booking_row.id
  RETURNING * INTO booking_row;

  BEGIN
    INSERT INTO public.booking_lifecycle_events (
      booking_id, company_id, actor_id, actor_kind, operation_id, previous_status, next_status, previous_version, next_version, operation_payload
    ) VALUES (
      booking_row.id, booking_row.company_id, auth.uid(), 'operator', _operation_id, previous_status,
      'cancelled'::public.booking_status, _expected_version, booking_row.operation_version, operation_payload_hash
    ) RETURNING booking_lifecycle_events.id INTO event_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'booking_cancellation_operation_conflict' USING ERRCODE = '23505';
  END;

  SELECT delivery_enabled INTO delivery_is_enabled
  FROM public.booking_cancellation_delivery_controls
  WHERE singleton = true
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_cancellation_delivery_control_missing' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.booking_cancellation_work (
    booking_id, company_id, lifecycle_event_id, operation_id, requested_by, cancellation_reason, status, skip_reason
  ) VALUES (
    booking_row.id, booking_row.company_id, event_id, _operation_id, auth.uid(), normalized_reason,
    CASE WHEN delivery_is_enabled THEN 'pending' ELSE 'skipped' END,
    CASE WHEN delivery_is_enabled THEN NULL ELSE 'delivery_disabled' END
  ) RETURNING * INTO work_row;

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at,
    work_row.id, work_row.status;
END;
$$;

CREATE OR REPLACE FUNCTION public.reschedule_booking_for_operator(
  _booking_id uuid,
  _expected_version integer,
  _scheduled_at timestamptz,
  _operation_id uuid
)
RETURNS TABLE (
  id uuid,
  status public.booking_status,
  operation_version integer,
  scheduled_at timestamptz,
  confirm_deadline timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_row public.bookings%ROWTYPE;
  service_row record;
  existing_event public.booking_lifecycle_events%ROWTYPE;
  previous_status public.booking_status;
  target_staff uuid[];
  staff_id_item uuid;
  lock_date date;
  lock_dates date[];
  plan_limit integer;
  used_count integer;
  deadline_hours integer;
  new_deadline timestamptz;
  new_start timestamptz := _scheduled_at;
  operation_payload_hash text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_reschedule_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _expected_version IS NULL OR _expected_version < 1 OR _operation_id IS NULL THEN
    RAISE EXCEPTION 'booking_reschedule_invalid' USING ERRCODE = '22023';
  END IF;
  IF _scheduled_at IS NULL THEN
    RAISE EXCEPTION 'booking_reschedule_invalid' USING ERRCODE = '22023';
  END IF;

  operation_payload_hash := encode(sha256(convert_to(
    'reschedule|' || _expected_version::text || '|'
      || to_char(_scheduled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), 'UTF8')), 'hex');

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));

  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_reschedule_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.operator_booking_scope(
      booking_row.company_id, booking_row.staff_id, booking_row.assigned_staff_ids, 'bookings.edit', true
    )
    OR public.lock_manager_booking_scope(booking_row.company_id, booking_row.location_id)
  ) THEN
    RAISE EXCEPTION 'booking_reschedule_forbidden' USING ERRCODE = '42501';
  END IF;

  -- A retried operation is only idempotent for the same authenticated actor and
  -- booking after the same tenant/capability checks as a new operation.
  -- Serialize one client operation identity across bookings: the booking
  -- lock alone cannot stop the same operation ID racing on two bookings,
  -- where both sides would miss the uncommitted event and collide on the
  -- unique index. Lock order is booking, then operation; the operation
  -- holder already holds its booking and never waits for another booking,
  -- so this cannot cycle. After waiting, the replay check below reads the
  -- winner's committed event and answers deliberately.
  PERFORM pg_advisory_xact_lock(hashtextextended('que:lifecycle-operation:' || _operation_id::text, 0));

  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id IS DISTINCT FROM auth.uid()
       OR existing_event.previous_version <> _expected_version
       OR existing_event.next_status <> 'pending'::public.booking_status
       OR (existing_event.operation_payload IS NOT NULL
           AND existing_event.operation_payload <> operation_payload_hash) THEN
      RAISE EXCEPTION 'booking_reschedule_operation_conflict' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT booking_row.id, existing_event.next_status, existing_event.next_version,
      booking_row.scheduled_at, booking_row.confirm_deadline,
      booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
    RETURN;
  END IF;

  IF _expected_version <> booking_row.operation_version THEN
    RAISE EXCEPTION 'booking_reschedule_conflict' USING ERRCODE = 'PT409';
  END IF;
  IF booking_row.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RAISE EXCEPTION 'booking_reschedule_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT s.duration_minutes, s.buffer_before_min, s.buffer_after_min, s.capacity,
         s.cancellation_window_hours, s.reschedule_cutoff_hours, s.allow_self_reschedule,
         s.min_notice_minutes, s.booking_window_days, s.is_event, s.assignment_mode
  INTO service_row
  FROM public.services s
  WHERE s.id = booking_row.service_id;
  IF service_row.is_event THEN
    RAISE EXCEPTION 'Events cannot be rescheduled.' USING ERRCODE = '22023';
  END IF;
  IF new_start < now() + (COALESCE(service_row.min_notice_minutes, 0) || ' minutes')::interval THEN
    RAISE EXCEPTION 'Too close to the new time.' USING ERRCODE = '22023';
  END IF;
  IF new_start > now() + (COALESCE(service_row.booking_window_days, 60) || ' days')::interval THEN
    RAISE EXCEPTION 'Outside the booking window.' USING ERRCODE = '22023';
  END IF;

  IF booking_row.staff_id IS NULL THEN
    RAISE EXCEPTION 'booking_reschedule_requires_primary_staff' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(DISTINCT staff_id ORDER BY staff_id) INTO target_staff
  FROM unnest(COALESCE(booking_row.assigned_staff_ids, '{}'::uuid[]) || booking_row.staff_id) AS staff_id
  WHERE staff_id IS NOT NULL;

  -- Share the existing admission and token-reschedule staff/date locks.
  -- The booking lock above serializes one booking, while these locks
  -- serialize different bookings competing for the same occupied window.
  SELECT array_agg(DISTINCT day ORDER BY day) INTO lock_dates
  FROM unnest(ARRAY[
    (new_start - make_interval(mins => COALESCE(service_row.buffer_before_min, 0)))::date,
    (new_start + make_interval(mins =>
      COALESCE(service_row.duration_minutes, 30) + COALESCE(service_row.buffer_after_min, 0)))::date
  ]) AS day;
  FOREACH staff_id_item IN ARRAY target_staff LOOP
    FOREACH lock_date IN ARRAY lock_dates LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(
        'que:slot:' || booking_row.company_id::text || ':' || staff_id_item::text || ':' || lock_date::text, 0
      ));
    END LOOP;
  END LOOP;
  IF NOT public.is_booking_slot_available_authoritative(
    booking_row.company_id, booking_row.service_id, target_staff,
    new_start, COALESCE(booking_row.party_size, 1), booking_row.id
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  -- DST-A (strict offered-slot admission), as revised by the owner's
  -- 2026-11-28 self-exclusion decision (migration 20261128090000): the
  -- target instant must be offered for this booking's staff member in
  -- the offered set computed EXCLUDING this booking's own occupancy --
  -- the same set the reschedule slot picker serves. A no-change
  -- reschedule is validated against that set like any other target.
  -- The operation-id replay above returns before this point, so a
  -- retried operation is never re-validated either.
  IF NOT public.is_offered_slot_authoritative(
    booking_row.company_id, booking_row.service_id, booking_row.staff_id,
    new_start, COALESCE(booking_row.party_size, 1), booking_row.id
  ) THEN
    RAISE EXCEPTION 'slot_not_offered' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.max_bookings_per_month INTO plan_limit
  FROM public.subscriptions sub
  JOIN public.plans p ON p.id = sub.plan_id
  WHERE sub.company_id = booking_row.company_id
  FOR SHARE;
  IF plan_limit IS NOT NULL THEN
    SELECT count(*) INTO used_count
    FROM public.bookings bk
    WHERE bk.company_id = booking_row.company_id
      AND bk.id <> booking_row.id
      AND bk.created_at >= date_trunc('month', now());
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT COALESCE(c.confirm_deadline_hours, 24) INTO deadline_hours
  FROM public.companies c
  WHERE c.id = booking_row.company_id;
  deadline_hours := COALESCE(deadline_hours, 24);
  new_deadline := GREATEST(
    new_start - (deadline_hours || ' hours')::interval,
    now() + interval '60 minutes'
  );

  previous_status := booking_row.status;
  UPDATE public.bookings b SET
    scheduled_at = new_start,
    status = 'pending'::public.booking_status,
    confirm_deadline = new_deadline,
    operation_version = b.operation_version + 1,
    updated_at = now()
  WHERE b.id = booking_row.id
  RETURNING * INTO booking_row;

  BEGIN
    INSERT INTO public.booking_lifecycle_events (
      booking_id, company_id, actor_id, actor_kind, operation_id, previous_status, next_status, previous_version, next_version, operation_payload
    ) VALUES (
      booking_row.id, booking_row.company_id, auth.uid(), 'operator', _operation_id, previous_status,
      'pending'::public.booking_status, _expected_version, booking_row.operation_version, operation_payload_hash
    );
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'booking_reschedule_operation_conflict' USING ERRCODE = '23505';
  END;

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.scheduled_at, booking_row.confirm_deadline,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
END;
$$;

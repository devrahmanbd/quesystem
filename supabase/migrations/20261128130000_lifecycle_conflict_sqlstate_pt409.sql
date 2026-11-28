-- WS15 (2026-11-28): booking lifecycle domain conflicts must not use
-- SQLSTATE 40001 -- PostgREST 14 retries it forever (the Gate 4 hang).
--
-- ROOT CAUSE (isolated live on staging, WS15): the booking lifecycle
-- functions raised their PERMANENT version conflicts with
-- ERRCODE = '40001'. 40001 is serialization_failure -- the one code
-- PostgREST (v14.x; fixed upstream in v16, see the Supabase KB
-- "SQLSTATE 40001 in an RPC function causes infinite retries") treats
-- as transient and retries automatically. A stale-version call over
-- PostgREST therefore never returned: the transaction was retried in
-- a tight loop (~390 rollbacks/sec measured on one backend; 10,487
-- rollbacks for a single direct-to-PostgREST request), persisted
-- after the client disconnected (Kong answered 504 at 60s while the
-- loop kept running), and every retry re-acquired the booking's
-- advisory transition lock, so concurrent loops starved each other
-- and later legitimate calls. The identical call in direct SQL
-- returned booking_reschedule_conflict instantly (23 ms as
-- authenticated-with-claims). Bisect: direct-to-PostgREST (bypassing
-- Kong/OpenResty) hung identically -- the introducing layer is
-- PostgREST's 40001 retry, not Kong, not the pooler, not the
-- function (no loop; the version check sits after the advisory lock
-- by design and raises immediately).
--
-- FIX: the five booking-lifecycle functions below re-raise their
-- domain version conflicts with ERRCODE = 'PT409' -- the PostgREST
-- PT-prefixed code that maps to HTTP 409 and is NOT retried. Error
-- MESSAGES are unchanged (booking_reschedule_conflict,
-- booking_confirm_conflict, booking_transition_conflict,
-- booking_cancellation_version_conflict), as are all semantics:
-- stale version still fails, no version bump, no lifecycle event,
-- booking untouched. Genuine engine serialization failures (a real
-- 40001 raised by PostgreSQL itself) are unaffected and remain
-- retryable/transient at the layers that classify them.
--
-- Each body below is the CURRENT governing definition (reschedules:
-- 20261128090000; confirm/transition/cancel: 20261125052000) with
-- ONLY the conflict ERRCODE changed -- machine diff-verified in the
-- WS15 evidence. Signatures are unchanged, so existing grants
-- persist; no privilege changes in this migration.
--
-- SCOPE NOTE: the governed CMS families (page publishing, booking
-- embeds, developer keys) still raise domain conflicts with 40001
-- and carry the same latent PostgREST exposure. They are outside
-- Gate 4 / the booking lifecycle and are NOT changed here; the
-- exposure is recorded in docs/handoffs/muse.md (WS15).
--
-- Files-only migration; applying it is part of the release apply
-- set (staging first under the WS14/WS15 authorization).


-- ─── reschedule_booking_for_operator (governing body: 20261128090000_reschedule_offered_set_self_exclusion.sql) ───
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
  plan_limit integer;
  used_count integer;
  deadline_hours integer;
  new_deadline timestamptz;
  new_start timestamptz := _scheduled_at;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_reschedule_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _expected_version < 1 THEN
    RAISE EXCEPTION 'booking_reschedule_invalid' USING ERRCODE = '22023';
  END IF;
  IF _scheduled_at IS NULL THEN
    RAISE EXCEPTION 'booking_reschedule_invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));

  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_reschedule_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_company_member(booking_row.company_id, auth.uid())
  ) THEN
    RAISE EXCEPTION 'booking_reschedule_forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_permission(auth.uid(), 'bookings.edit', booking_row.company_id) THEN
    RAISE EXCEPTION 'booking_reschedule_forbidden' USING ERRCODE = '42501';
  END IF;

  -- A retried operation is only idempotent for the same authenticated actor and
  -- booking after the same tenant/capability checks as a new operation.
  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'booking_reschedule_operation_conflict' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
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

  target_staff := COALESCE(booking_row.assigned_staff_ids, ARRAY[booking_row.staff_id]);
  IF cardinality(target_staff) = 0 THEN
    target_staff := ARRAY[booking_row.staff_id];
  END IF;
  IF NOT (booking_row.staff_id = ANY(target_staff)) THEN
    target_staff := array_append(target_staff, booking_row.staff_id);
  END IF;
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

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id, previous_status, next_status, previous_version, next_version
  ) VALUES (
    booking_row.id, booking_row.company_id, auth.uid(), 'operator', _operation_id, previous_status,
    'pending'::public.booking_status, _expected_version, booking_row.operation_version
  );

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.scheduled_at, booking_row.confirm_deadline,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
END;
$$;

-- ─── reschedule_booking_by_management_token (governing body: 20261128090000_reschedule_offered_set_self_exclusion.sql) ───
CREATE OR REPLACE FUNCTION public.reschedule_booking_by_management_token(
  _token uuid,
  _scheduled_at timestamptz,
  _expected_version integer DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  WHERE bk.management_token = _token;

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
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = booking_id
  FOR UPDATE OF bk;

  IF b.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled bookings cannot be rescheduled.';
  END IF;
  IF b.is_event THEN
    RAISE EXCEPTION 'Events cannot be rescheduled.';
  END IF;
  IF b.allow_self_reschedule = false THEN
    RAISE EXCEPTION 'Self-reschedule is disabled for this service.';
  END IF;

  -- A3: optimistic concurrency, matching the versioned operator path.
  -- NULL keeps the legacy behaviour for callers that do not pass a version.
  IF _expected_version IS NOT NULL AND _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_reschedule_conflict' USING ERRCODE = 'PT409';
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

  -- A7/A16: slot locks for every staff on the booking and both dates the
  -- occupied (buffered) window spans, in deterministic order.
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

  -- Authoritative evaluator: staff hours/overrides, time-off, holidays,
  -- external busy blocks, daily/weekly caps, and capacity — the checks
  -- admission runs that this RPC used to skip. The booking itself is
  -- excluded, so moving within its own occupied window or on a day whose
  -- cap it already counts toward is not falsely refused.
  IF NOT public.is_booking_slot_available_authoritative(b.company_id, b.service_id, target_staff, new_start, b.party_size, b.id) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  -- DST-A (strict offered-slot admission), as revised by the owner's
  -- 2026-11-28 self-exclusion decision (migration 20261128090000): the
  -- target instant must be offered for this booking's staff member in
  -- the offered set computed EXCLUDING this booking's own occupancy --
  -- the same set the reschedule slot picker serves. A no-change
  -- reschedule is validated against that set like any other target:
  -- its own instant is offered there precisely because the booking
  -- itself is excluded, so the F-H1 no-crash / no-event behaviour
  -- below is preserved without a special case.
  IF NOT public.is_offered_slot_authoritative(
    b.company_id, b.service_id, b.staff_id, new_start, b.party_size, b.id
  ) THEN
    RAISE EXCEPTION 'slot_not_offered' USING ERRCODE = 'P0001';
  END IF;

  -- Plan quota, as admission checks it — excluding this booking, because
  -- a move consumes no new monthly unit. Only a company already over its
  -- limit without this booking is refused.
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

  -- Recompute the confirm deadline from the NEW time (same rule as
  -- admission: scheduled_at minus the company deadline hours, floored at
  -- now + 60 minutes). Without this, a confirmed booking moved later kept
  -- a stale, possibly already-past deadline and the next sweep released it.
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

  -- F-H1 (2026-11-28): record the lifecycle event only when the
  -- update actually advanced operation_version. The normalize
  -- trigger bumps the version only when status or scheduled_at
  -- changed, so a no-change reschedule (same instant, already
  -- pending) leaves updated_row.operation_version = b.operation_version
  -- and the unguarded write computed previous_version = version - 1
  -- = 0 for a version-1 booking, violating the events table's
  -- previous_version >= 1 check. When no version advanced, no
  -- transition occurred and there is nothing to record; at version
  -- >= 2 the derived operation_id already made this write a
  -- conflict no-op, so the guard changes nothing there.
  IF updated_row.operation_version > b.operation_version THEN
    PERFORM public.record_booking_lifecycle_event(
      updated_row.id, updated_row.company_id, 'customer_token',
      b.status, 'pending'::public.booking_status,
      updated_row.operation_version - 1, updated_row.operation_version
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'booking_id', b.id,
    'scheduled_at', updated_row.scheduled_at,
    'confirm_deadline', updated_row.confirm_deadline,
    'operation_version', updated_row.operation_version
  );
END;
$$;

-- ─── confirm_booking_by_management_token (governing body: 20261125052000_booking_lifecycle_transitions.sql) ───
CREATE OR REPLACE FUNCTION public.confirm_booking_by_management_token(
  _token uuid,
  _expected_version integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_id uuid;
  b record;
  updated_row public.bookings%ROWTYPE;
  updated_count integer;
BEGIN
  -- Resolve the booking first: the shared transition lock is keyed by
  -- booking id, so a confirm and a sweep release of the same booking
  -- serialize on one lock instead of two different keys.
  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  WHERE bk.management_token = _token;

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  -- Re-read under the lock: the read above is only an id lookup.
  SELECT bk.id, bk.company_id, bk.status, bk.confirm_deadline, bk.operation_version
  INTO b
  FROM public.bookings bk
  WHERE bk.id = booking_id
  FOR UPDATE OF bk;

  IF b.status = 'confirmed' THEN
    RETURN jsonb_build_object('ok', true, 'already_confirmed', true, 'booking_id', b.id);
  END IF;
  IF b.status <> 'pending' THEN
    RAISE EXCEPTION 'Booking cannot be confirmed.';
  END IF;
  IF b.confirm_deadline IS NOT NULL AND now() > b.confirm_deadline THEN
    RAISE EXCEPTION 'Confirmation deadline has passed.';
  END IF;
  -- A3: optimistic concurrency, matching the versioned operator path.
  -- NULL keeps the legacy behaviour for callers that do not pass a version.
  IF _expected_version IS NOT NULL AND _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = 'PT409';
  END IF;

  UPDATE public.bookings
  SET status = 'confirmed', updated_at = now()
  WHERE id = b.id AND status = 'pending'
  RETURNING * INTO updated_row;
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = 'PT409';
  END IF;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'customer_token',
    'pending'::public.booking_status, 'confirmed'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object('ok', true, 'already_confirmed', false, 'booking_id', b.id);
END;
$$;

-- ─── transition_booking_for_operator (governing body: 20261125052000_booking_lifecycle_transitions.sql) ───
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
  required_permission text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_transition_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _expected_version < 1 THEN
    RAISE EXCEPTION 'booking_transition_invalid_version' USING ERRCODE = '22023';
  END IF;
  IF _next_status = 'cancelled'::public.booking_status THEN
    RAISE EXCEPTION 'booking_transition_cancellation_required' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_transition_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_company_member(booking_row.company_id, auth.uid())
  ) THEN
    RAISE EXCEPTION 'booking_transition_forbidden' USING ERRCODE = '42501';
  END IF;

  required_permission := 'bookings.edit';
  IF NOT public.has_permission(auth.uid(), required_permission, booking_row.company_id) THEN
    RAISE EXCEPTION 'booking_transition_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'booking_transition_operation_conflict' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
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

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id, previous_status, next_status, previous_version, next_version
  ) VALUES (
    booking_row.id, booking_row.company_id, auth.uid(), 'operator', _operation_id, previous_status, _next_status,
    _expected_version, booking_row.operation_version
  );

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
END;
$$;

-- ─── cancel_booking_for_authorized_operator (governing body: 20261125052000_booking_lifecycle_transitions.sql) ───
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
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_cancellation_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_reason := btrim(coalesce(_reason, ''));
  IF _expected_version < 1 OR char_length(normalized_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'booking_cancellation_invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_cancellation_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_company_member(booking_row.company_id, auth.uid())
  ) OR NOT public.has_permission(auth.uid(), 'bookings.cancel', booking_row.company_id) THEN
    RAISE EXCEPTION 'booking_cancellation_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Replay remains an authorization-checked read of the same actor/booking only,
  -- and fails closed when the durable record is unexpectedly absent or inconsistent.
  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id IS DISTINCT FROM auth.uid() THEN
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
    RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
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

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id, previous_status, next_status, previous_version, next_version
  ) VALUES (
    booking_row.id, booking_row.company_id, auth.uid(), 'operator', _operation_id, previous_status,
    'cancelled'::public.booking_status, _expected_version, booking_row.operation_version
  ) RETURNING booking_lifecycle_events.id INTO event_id;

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

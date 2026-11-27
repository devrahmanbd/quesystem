-- F-H1: a no-change customer-token reschedule at operation_version 1
-- crashed on booking_lifecycle_events_previous_version_check.
--
-- Reproduction (disposable DB, chain through 20261127120000): admit a
-- booking (operation_version = 1, no lifecycle events yet), then call
-- reschedule_booking_by_management_token with the booking's OWN
-- current instant. The call raised:
--   ERROR: new row for relation "booking_lifecycle_events" violates
--   check constraint "booking_lifecycle_events_previous_version_check"
--   (SQLSTATE 23514)
--
-- Root cause: the token reschedule's UPDATE does not set
-- operation_version; the BEFORE UPDATE trigger
-- bookings_normalize_lifecycle_operation_version (20260827140000)
-- bumps it only when status or scheduled_at actually changed. A
-- no-change reschedule therefore leaves the version at 1, and the
-- function unconditionally recorded a lifecycle event with
-- previous_version = updated_version - 1 = 0, violating the events
-- table's CHECK (previous_version >= 1) (20260827093000). The
-- constraint is correct — versions start at 1 and every recorded
-- event is a real (v -> v+1) transition — so the fix is on the
-- writer side: record the event only when a transition occurred.
-- At version >= 2 the pre-fix write was already a no-op (the
-- event's derived operation_id conflicts and is ignored), so this
-- guard preserves behavior everywhere except the crashing case.
--
-- The function body below is the governing definition from
-- 20261127120000 (DST-A) copied verbatim, with the single guarded
-- event write marked inline. DST-A offered-set behavior and
-- reschedule self-exclusion semantics are unchanged.
--
-- Migration number: 20261127130000 is the next clean timestamp
-- after the DST-A migration 20261127120000. 20261125070000 remains
-- reserved by the held D-1 fingerprint fix and is not used.
-- Forward-only; NOT applied to staging or production.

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
    RAISE EXCEPTION 'booking_reschedule_conflict' USING ERRCODE = '40001';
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

  -- DST-A (strict offered-slot admission): the target instant must be
  -- offered for this booking's staff member. A reschedule that does not
  -- change the instant is not re-validated against the offered set --
  -- the booking's own occupancy hides its current instant there.
  IF new_start IS DISTINCT FROM b.scheduled_at
     AND NOT public.is_offered_slot_authoritative(
       b.company_id, b.service_id, b.staff_id, new_start, b.party_size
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

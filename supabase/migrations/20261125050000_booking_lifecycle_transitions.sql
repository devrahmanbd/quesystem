-- Booking lifecycle transitions (audit findings 8, 12, 13, 14, 5).
--
-- What this migration does, and what it deliberately does NOT do:
--   * Finding 12 — token/system transitions now write booking_lifecycle_events
--     rows. The table's actor_id was NOT NULL, so it becomes nullable and a
--     new actor_kind column marks who acted ('operator' | 'customer_token' |
--     'customer_email' | 'system'). Existing rows are 'operator'. The
--     actor_id ON DELETE RESTRICT rule is unchanged.
--   * Finding 13 — every lifecycle transition now serializes on the SAME
--     per-booking advisory lock ('que:booking-transition:<id>') and re-reads
--     the row FOR UPDATE before acting. The token confirm lock used to be
--     keyed by token, the release lock by a different booking key, and the
--     operator cancel lock by yet another key; confirm also read without
--     FOR UPDATE. No _expected_version is added to the token RPCs (the token
--     holder does not know the version) — the lock + re-read is the fix.
--   * Finding 14 — token reschedule re-validates through the authoritative
--     evaluator (staff hours/overrides, time-off, holidays, external busy
--     blocks, caps, capacity) with the booking itself excluded, checks plan
--     quota excluding this booking, and recomputes confirm_deadline from the
--     new scheduled_at. The confirmed -> pending demotion is PRESERVED.
--   * Finding 8 — new operator reschedule RPC (owner / staff with
--     bookings.edit), version-checked, same lock/conflict/audit pattern.
--   * Finding 5 — new system no-show RPC for the confirm-release sweep:
--     a still-confirmed booking whose scheduled end passed 60 minutes ago
--     becomes no_show with a system audit row. No automatic completion is
--     added anywhere (attendance cannot be inferred from time passing).
--   * NOT added: no 'declined' status, no decline-confirmation transition,
--     no production timer, no reminder-transport change.
-- This migration is a file only until it is applied; it changes no live data.

-- ======================================================================
-- 1. Lifecycle events: nullable actor + actor kind (Finding 12).
-- ======================================================================

ALTER TABLE public.booking_lifecycle_events
  ALTER COLUMN actor_id DROP NOT NULL;

ALTER TABLE public.booking_lifecycle_events
  ADD COLUMN IF NOT EXISTS actor_kind text NOT NULL DEFAULT 'operator'
  CHECK (actor_kind IN ('operator', 'customer_token', 'customer_email', 'system'));

-- ======================================================================
-- 2. Audit-row helpers for token/system transitions (Finding 12).
--
-- The operation id is deterministic per (booking, resulting version): a
-- version value is produced by exactly one transition, so the id doubles
-- as the idempotency key — a replayed token/system call that reaches the
-- insert again (or a concurrent one serialized behind the shared lock)
-- inserts nothing twice (ON CONFLICT DO NOTHING).
-- ======================================================================

CREATE OR REPLACE FUNCTION public.booking_lifecycle_event_operation_id(
  _booking_id uuid,
  _next_version integer
)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT (
    substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-' || substr(h, 13, 4)
      || '-' || substr(h, 17, 4) || '-' || substr(h, 21, 12)
  )::uuid
  FROM (
    SELECT md5('que:lifecycle-event:' || _booking_id::text || ':' || _next_version::text) AS h
  ) s;
$$;

CREATE OR REPLACE FUNCTION public.record_booking_lifecycle_event(
  _booking_id uuid,
  _company_id uuid,
  _actor_kind text,
  _previous_status public.booking_status,
  _next_status public.booking_status,
  _previous_version integer,
  _next_version integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  event_id uuid;
BEGIN
  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, actor_kind, operation_id,
    previous_status, next_status, previous_version, next_version
  ) VALUES (
    _booking_id, _company_id, NULL, _actor_kind,
    public.booking_lifecycle_event_operation_id(_booking_id, _next_version),
    _previous_status, _next_status, _previous_version, _next_version
  )
  ON CONFLICT (operation_id) DO NOTHING
  RETURNING id INTO event_id;
  RETURN event_id;
END;
$$;

REVOKE ALL ON FUNCTION public.booking_lifecycle_event_operation_id(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_booking_lifecycle_event(uuid, uuid, text, public.booking_status, public.booking_status, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_lifecycle_event_operation_id(uuid, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_booking_lifecycle_event(uuid, uuid, text, public.booking_status, public.booking_status, integer, integer) TO anon, authenticated, service_role;

-- ======================================================================
-- 3. Authoritative evaluator: exclude-self support (Finding 14).
--
-- Body is the P3 function verbatim except the new optional
-- _exclude_booking_id parameter, applied at the five booking-count
-- sites (event overlap, collective clash, party overlap, daily cap,
-- weekly cap). Existing 5-arg calls keep working via the default, and
-- availability_slots_authoritative (which calls the 5-arg form) is
-- untouched.
-- ======================================================================

DROP FUNCTION IF EXISTS public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer);

CREATE OR REPLACE FUNCTION public.is_booking_slot_available_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_ids uuid[],
  _slot_start timestamptz,
  _party_size integer DEFAULT 1,
  _exclude_booking_id uuid DEFAULT NULL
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
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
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
        AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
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
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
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
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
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
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
      AND date_trunc('week', b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))
          = date_trunc('week', _slot_start AT TIME ZONE COALESCE(c.timezone, 'UTC'));
    IF weekly_count >= s.weekly_booking_cap THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid) TO anon, authenticated, service_role;


-- ======================================================================
-- 4. Token / system RPCs: shared lock + FOR UPDATE re-read + audit row
--    (Findings 12, 13, 14). Signatures and grants are unchanged; only the
--    bodies below change.
-- ======================================================================

-- 4a. Token confirm: lock was 'que:booking-confirm:<token>' and the row
--     was read without FOR UPDATE; now the shared per-booking lock + a
--     locked re-read, and a 'customer_token' audit row on the transition.
CREATE OR REPLACE FUNCTION public.confirm_booking_by_management_token(_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_id uuid;
  b record;
  updated_row public.bookings%ROWTYPE;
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
  SELECT bk.id, bk.company_id, bk.status, bk.confirm_deadline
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

  UPDATE public.bookings
  SET status = 'confirmed', updated_at = now()
  WHERE id = b.id
  RETURNING * INTO updated_row;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'customer_token',
    'pending'::public.booking_status, 'confirmed'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object('ok', true, 'already_confirmed', false, 'booking_id', b.id);
END;
$$;

-- 4b. Token cancel: had no lock and no locked re-read; now the shared
--     per-booking lock + FOR UPDATE, and a 'customer_token' audit row.
CREATE OR REPLACE FUNCTION public.cancel_booking_by_management_token(
  _token uuid,
  _reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_id uuid;
  b record;
  updated_row public.bookings%ROWTYPE;
  window_hours integer;
  late_fee integer;
BEGIN
  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  WHERE bk.management_token = _token;

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.scheduled_at, bk.status,
         s.cancellation_window_hours, s.cancellation_cutoff_hours, s.allow_self_cancel, s.cancellation_fee_cents
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = booking_id
  FOR UPDATE OF bk;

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
  WHERE id = b.id
  RETURNING * INTO updated_row;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'customer_token',
    b.status, 'cancelled'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object('ok', true, 'fee', late_fee, 'booking_id', b.id);
END;
$$;

-- 4c. Email cancel: had no lock and no locked re-read; now the shared
--     per-booking lock + FOR UPDATE, and a 'customer_email' audit row.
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
  updated_row public.bookings%ROWTYPE;
  window_hours integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.scheduled_at, bk.status, bk.customer_email, s.cancellation_window_hours
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = _booking_id
  FOR UPDATE OF bk;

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
  WHERE id = b.id
  RETURNING * INTO updated_row;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'customer_email',
    b.status, 'cancelled'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object('ok', true, 'booking_id', b.id);
END;
$$;

-- 4d. Token reschedule: shared lock + FOR UPDATE re-read (Finding 13);
--     authoritative-evaluator re-validation, plan quota, and a recomputed
--     confirm_deadline (Finding 14); 'customer_token' audit row
--     (Finding 12). The confirmed -> pending demotion is PRESERVED as
--     designed: a moved booking must confirm the new time, and the fresh
--     deadline is what keeps the sweep from releasing it immediately.
CREATE OR REPLACE FUNCTION public.reschedule_booking_by_management_token(
  _token uuid,
  _scheduled_at timestamptz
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
  deadline_hours integer;
  new_deadline timestamptz;
  updated_row public.bookings%ROWTYPE;
  window_hours integer;
  new_start timestamptz := _scheduled_at;
  new_end timestamptz;
  overlap_party integer;
BEGIN
  SELECT bk.id INTO booking_id
  FROM public.bookings bk
  WHERE bk.management_token = _token;

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.scheduled_at, bk.status, bk.company_id, bk.service_id, bk.staff_id, bk.assigned_staff_ids, COALESCE(bk.party_size, 1) AS party_size,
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

  -- Authoritative evaluator: staff hours/overrides, time-off, holidays,
  -- external busy blocks, daily/weekly caps, and capacity — the checks
  -- admission runs that this RPC used to skip. The booking itself is
  -- excluded, so moving within its own occupied window or on a day whose
  -- cap it already counts toward is not falsely refused.
  target_staff := COALESCE(b.assigned_staff_ids, ARRAY[b.staff_id]);
  IF cardinality(target_staff) = 0 THEN
    target_staff := ARRAY[b.staff_id];
  END IF;
  IF NOT (b.staff_id = ANY(target_staff)) THEN
    target_staff := array_append(target_staff, b.staff_id);
  END IF;
  IF NOT public.is_booking_slot_available_authoritative(
    b.company_id, b.service_id, target_staff, new_start, b.party_size, b.id
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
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
  FROM public.companies c
  WHERE c.id = b.company_id;
  deadline_hours := COALESCE(deadline_hours, 24);
  new_deadline := GREATEST(
    new_start - (deadline_hours || ' hours')::interval,
    now() + interval '60 minutes'
  );

  UPDATE public.bookings
  SET scheduled_at = new_start, status = 'pending', confirm_deadline = new_deadline, updated_at = now()
  WHERE id = b.id
  RETURNING * INTO updated_row;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'customer_token',
    b.status, 'pending'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object(
    'ok', true, 'booking_id', b.id,
    'scheduled_at', updated_row.scheduled_at,
    'confirm_deadline', updated_row.confirm_deadline
  );
END;
$$;

-- 4e. System release: the lock key was 'que:booking-release:<id>'; now
--     the shared per-booking transition lock (Finding 13), and a 'system'
--     audit row (Finding 12). The FOR UPDATE re-read is unchanged.
CREATE OR REPLACE FUNCTION public.release_unconfirmed_booking(
  _booking_id uuid,
  _reason text DEFAULT 'Confirmation deadline passed'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  updated_row public.bookings%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.status, bk.confirm_deadline
  INTO b
  FROM public.bookings bk
  WHERE bk.id = _booking_id
  FOR UPDATE OF bk;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF b.status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', true, 'released', false, 'booking_id', b.id);
  END IF;
  IF b.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending bookings can be released.';
  END IF;
  IF b.confirm_deadline IS NULL OR now() <= b.confirm_deadline THEN
    RAISE EXCEPTION 'Confirmation deadline has not passed.';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = _reason, updated_at = now()
  WHERE id = b.id
  RETURNING * INTO updated_row;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'system',
    'pending'::public.booking_status, 'cancelled'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object('ok', true, 'released', true, 'booking_id', b.id);
END;
$$;

-- ======================================================================
-- 5. Operator reschedule (Finding 8) — the missing transition.
--
-- Owner / staff with bookings.edit (the same authorization as operator
-- confirm), version-checked via _expected_version, same advisory lock and
-- conflict codes as the operator RPCs (40001 / 42501 / 22023), same
-- re-validations as token reschedule (notice, window, authoritative
-- evaluator excluding this booking, plan quota excluding this booking),
-- same confirm_deadline recompute, same audit row. A rescheduled
-- confirmed booking is demoted to pending, exactly as token reschedule
-- does — the customer must confirm the new time. No UI path is added.
-- ======================================================================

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
    RAISE EXCEPTION 'booking_reschedule_conflict' USING ERRCODE = '40001';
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

REVOKE ALL ON FUNCTION public.reschedule_booking_for_operator(uuid, integer, timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_booking_for_operator(uuid, integer, timestamptz, uuid) TO authenticated, service_role;

-- ======================================================================
-- 6. System no-show (Finding 5) — for the confirm-release sweep only.
--
-- Rule: a booking still 'confirmed' whose scheduled end (scheduled_at +
-- service duration, 30 minutes when the service is unknown) passed more
-- than 60 minutes ago becomes 'no_show'. The 60-minute grace is the
-- existing convention (confirm-deadline floor CONFIRM_GRACE_MINUTES and
-- the freed-slot lookback are both 60 minutes): it absorbs late arrivals
-- and clock skew without letting a stale confirmed booking sit forever.
-- The sweep calls this per candidate; the RPC re-validates under the
-- shared per-booking lock, so a concurrent operator action wins cleanly
-- instead (wrong status raises, already-no_show replays as marked:false).
-- No automatic completion is added: attendance cannot be inferred from
-- time passing, so 'completed' stays operator-only.
-- ======================================================================

CREATE OR REPLACE FUNCTION public.mark_booking_no_show_system(
  _booking_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  updated_row public.bookings%ROWTYPE;
  slot_end timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.status, bk.scheduled_at,
         COALESCE(s.duration_minutes, 30) AS duration_minutes
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = _booking_id
  FOR UPDATE OF bk;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF b.status = 'no_show' THEN
    RETURN jsonb_build_object('ok', true, 'marked', false, 'booking_id', b.id);
  END IF;
  IF b.status <> 'confirmed' THEN
    RAISE EXCEPTION 'Only confirmed bookings can be marked no-show.';
  END IF;

  slot_end := b.scheduled_at + (b.duration_minutes || ' minutes')::interval;
  IF now() <= slot_end + interval '60 minutes' THEN
    RAISE EXCEPTION 'Booking has not ended yet.';
  END IF;

  UPDATE public.bookings
  SET status = 'no_show', updated_at = now()
  WHERE id = b.id
  RETURNING * INTO updated_row;

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'system',
    'confirmed'::public.booking_status, 'no_show'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object('ok', true, 'marked', true, 'booking_id', b.id);
END;
$$;

REVOKE ALL ON FUNCTION public.mark_booking_no_show_system(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_booking_no_show_system(uuid) TO service_role;

-- ======================================================================
-- 7. Operator RPCs: lock unification + NULL-safe replay check (Finding 13).
--
-- Bodies are otherwise byte-identical to
-- 20260827110000_authorized_operator_booking_cancellation.sql:
--   * cancel now takes the SAME 'que:booking-transition:<id>' lock as
--     every other lifecycle transition (it used to take its own
--     'que:booking-cancellation:<id>' key).
--   * both replay checks compare actor_id with IS DISTINCT FROM instead
--     of '<>': since §1 made actor_id nullable, a NULL actor (a
--     token/system row) must read as "a different actor" and conflict,
--     not as an unknown that silently passes the check. For operator rows
--     the actor is never NULL, so behaviour is unchanged.
--   * the audit inserts now name actor_kind 'operator' explicitly.
-- ======================================================================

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
    RAISE EXCEPTION 'booking_transition_conflict' USING ERRCODE = '40001';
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
    RAISE EXCEPTION 'booking_cancellation_version_conflict' USING ERRCODE = '40001';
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

REVOKE ALL ON FUNCTION public.transition_booking_for_operator(uuid, integer, public.booking_status, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking_for_authorized_operator(uuid, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_booking_for_operator(uuid, integer, public.booking_status, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking_for_authorized_operator(uuid, integer, uuid, text) TO authenticated, service_role;

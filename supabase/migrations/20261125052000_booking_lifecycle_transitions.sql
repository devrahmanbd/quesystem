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
-- 3. Authoritative evaluator: OMITTED at merge (muse-on-backend).
--
-- The lifecycle draft redefined is_booking_slot_available_authoritative
-- from the PRE-availability evaluator (0 business_hours mentions vs 2 in
-- the availability version; no single-mode enforcement, no business-hours
-- outer bound, no staff_calendar_busy_blocks checks, only 5
-- _exclude_booking_id sites vs 7, and the superseded
-- external_calendar_feeds busy-block logic). Applying it after
-- 20261125040000 would REGRESS single-mode enforcement, the
-- business-hours outer bound, and the event-branch time-off/busy checks.
-- The admission migration (20261125050000, earlier in this chain) already
-- defines the availability evaluator plus the A8 whole-footprint
-- widening, with the same 6-arg signature (incl. _exclude_booking_id)
-- the reschedule paths need — so this section defines nothing. Verified
-- by diffing the three evaluator bodies: admission's is a strict superset
-- of availability's, and the lifecycle draft contributes no behaviour
-- outside it except the superseded feed logic (its other differing lines
-- are formatting variants of equivalent checks).
-- ======================================================================

-- ======================================================================
-- 4. Token / system RPCs: shared lock + FOR UPDATE re-read + audit row
--    (Findings 12, 13, 14).
--    MERGE NOTE (muse-on-backend): 4a/4d below are MERGED canonical
--    versions — the admission round's versioned signatures
--    (confirm 2-arg, reschedule 3-arg, _expected_version + 40001) with
--    the lifecycle round's shared 'que:booking-transition:' lock,
--    plan-quota-excluding-self check, and audit rows ported in. The
--    admission migration (earlier in the chain) already dropped the old
--    1-arg confirm / 2-arg reschedule and granted the versioned ones;
--    CREATE OR REPLACE here preserves those grants. 4b/4c/4e are the
--    lifecycle draft unchanged.
-- ======================================================================

-- 4a. Token confirm: lock was 'que:booking-confirm:<token>' and the row
--     was read without FOR UPDATE; now the shared per-booking lock + a
--     locked re-read, and a 'customer_token' audit row on the transition.
--     MERGED (see section 4 note): admission's versioned 2-arg signature
--     + status predicate + row-count check; the per-token lock key is NOT
--     carried over — the shared transition lock is the single key.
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
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = '40001';
  END IF;

  UPDATE public.bookings
  SET status = 'confirmed', updated_at = now()
  WHERE id = b.id AND status = 'pending'
  RETURNING * INTO updated_row;
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = '40001';
  END IF;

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
--     MERGED (see section 4 note): admission's versioned 3-arg signature
--     + per-staff slot locks; lifecycle's shared lock, quota-excluding-self
--     check, and audit row ported in. The draft's extra
--     booking_overlap_party capacity check is NOT ported: the authoritative
--     evaluator (admission's version) is the single capacity authority.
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

  PERFORM public.record_booking_lifecycle_event(
    updated_row.id, updated_row.company_id, 'customer_token',
    b.status, 'pending'::public.booking_status,
    updated_row.operation_version - 1, updated_row.operation_version
  );

  RETURN jsonb_build_object(
    'ok', true, 'booking_id', b.id,
    'scheduled_at', updated_row.scheduled_at,
    'confirm_deadline', updated_row.confirm_deadline,
    'operation_version', updated_row.operation_version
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

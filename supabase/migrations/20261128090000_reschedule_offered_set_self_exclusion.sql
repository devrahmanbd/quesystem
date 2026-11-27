-- Reschedule offered-set self-exclusion (owner decision 2026-11-28:
-- "Let the booking ignore itself"). This SUPERSEDES the DST-A literal
-- rule for the two RESCHEDULE paths only; ordinary public admission is
-- unchanged.
--
-- Background: DST-A (20261127120000) required a reschedule target to be
-- a member of the offered set, but the offered set
-- (availability_slots_authoritative) takes no exclusion parameter, so
-- the booking's OWN current occupancy hid instants that overlap it: a
-- booking could not be moved within its own occupied window even
-- though the reschedule arithmetic evaluator
-- (is_booking_slot_available_authoritative) already excludes the
-- booking being moved. The hardening round proved the edge as SO-6
-- (reschedule into own occupancy refused slot_not_offered on both
-- paths) and the owner has now decided the opposite semantics for
-- reschedules.
--
-- The rule now enforced at the database boundary, for reschedules only:
-- the target instant must be offered for the booking's primary staff
-- member in the offered set computed EXCLUDING that booking's own
-- occupancy -- and no other booking's. Picker and mutation use the
-- identical set: the operator picker endpoint
-- (getRescheduleOfferedSlots, src/lib/bookings.functions.ts) reads the
-- same exclusion-aware evaluator this migration adds, and both
-- reschedule RPCs re-validate against it under their existing locks
-- (booking row FOR UPDATE + advisory slot locks), so a slot taken by a
-- concurrent booking after the picker loaded still refuses the move,
-- with no lifecycle write.
--
-- What this migration contains, and nothing else:
--   1. availability_slots_authoritative_excluding(..., _exclude_booking_id):
--      the exclusion-aware variant, whose body is the governing five-argument
--      body (20261125040000) verbatim except that its two internal
--      evaluator calls pass the exclusion through. It carries its own
--      name rather than overloading the five-argument function: the
--      new parameter must carry a default (PostgreSQL requires
--      defaults after the defaulted _party_size), and a defaulted
--      overload would make existing five-argument calls ambiguous.
--      The five-argument function -- public discovery and DST-A
--      admission -- is NOT touched.
--      Grants: authenticated + service_role only. The exclusion
--      semantics stay off the anonymous public surface; the anonymous
--      five-argument discovery function is unchanged.
--   2. is_offered_slot_authoritative(..., _exclude_booking_id): the
--      exclusion-aware overload of the DST-A helper, EXISTS over the
--      exclusion-aware slots function. Internal only (no grants), like
--      the five-argument helper. The five-argument helper and the
--      admission core that calls it are NOT touched.
--   3. reschedule_booking_by_management_token: the governing F-H1 body
--      (20261127130000) verbatim, with the offered-set check switched
--      to the exclusion-aware helper for the booking being moved and
--      the former no-change exemption removed (it existed only
--      because the offered set hid the booking's own instant; with
--      self-exclusion the own instant is offered, so a no-change
--      reschedule validates like any other target and the F-H1
--      guarded event write below still records nothing for it).
--      Consequence, stated plainly: a no-change reschedule of a
--      booking whose current instant is no longer offered even with
--      self-exclusion (e.g. staff hours or a holiday changed since
--      the booking was made) is now refused slot_not_offered instead
--      of being waved through -- picker and mutation semantics are
--      identical, which is what the owner required.
--   4. reschedule_booking_for_operator: the governing DST-A body
--      (20261127120000) verbatim, with the same single offered-set
--      change. Tenant checks, bookings.edit, optimistic version,
--      operation-id idempotency and the audit event write are
--      unchanged.
--
-- Rejection shape is unchanged: RAISE EXCEPTION 'slot_not_offered'
-- USING ERRCODE 'P0001'.
--
-- Proofs: tests/security/strict-offered-slot.local.sql (SO-6 flipped
-- to the new semantics; SO-1..SO-5 unchanged) and
-- tests/security/reschedule-self-exclusion.local.sql (SE-1..SE-10).
--
-- Files-only migration; never applied by this change. Applying it is
-- part of the OD3 migration-apply set and needs that authorization.
-- Numbering: 20261128090000 -- the chain's previous tail is
-- 20261127130000 (F-H1); 20261125070000 is deliberately NOT used
-- (reserved by the held D-1 fingerprint fix on muse/d1-fingerprint-fix).

-- ─── 1. Offered set with self-exclusion (six-argument variant) ──────
-- Body verbatim from the governing five-argument definition in
-- 20261125040000 except the signature and the two internal evaluator
-- calls, which now pass _exclude_booking_id through.

CREATE OR REPLACE FUNCTION public.availability_slots_authoritative_excluding(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _local_date date,
  _party_size integer DEFAULT 1,
  _exclude_booking_id uuid DEFAULT NULL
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
  emitted timestamptz[] := ARRAY[]::timestamptz[];
BEGIN
  SELECT id, timezone, is_published, COALESCE(is_suspended, false) AS is_suspended
  INTO c FROM public.companies WHERE id = _company_id;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RETURN;
  END IF;

  SELECT id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(assignment_mode, 'single') AS assignment_mode, assigned_staff_ids
  INTO s FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true;
  IF s.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.staff_members sm WHERE sm.id = _staff_id AND sm.company_id = _company_id
  ) THEN
    RETURN;
  END IF;

  -- Single mode means "only these staff". An empty team list means
  -- any staff of the company; round-robin / collective are resolved by
  -- the booking admission path, not by this per-staff slot query.
  IF s.assignment_mode = 'single'
     AND s.assigned_staff_ids IS NOT NULL
     AND cardinality(s.assigned_staff_ids) > 0
     AND NOT (_staff_id = ANY(s.assigned_staff_ids)) THEN
    RETURN;
  END IF;

  SELECT COALESCE((
    SELECT version FROM public.company_schedule_versions WHERE company_id = _company_id
  ), 1) INTO version_value;

  IF s.is_event THEN
    IF s.event_start_at IS NOT NULL
       AND (s.event_start_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = _local_date
       AND public.is_booking_slot_available_authoritative(
         _company_id, _service_id, ARRAY[_staff_id], s.event_start_at, _party_size, _exclude_booking_id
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
      -- fall-back times resolve consistently through PostgreSQL's timezone rule
      -- (first occurrence; the repeated hour's second pass is not offered).
      IF (candidate_start AT TIME ZONE COALESCE(c.timezone, 'UTC')) <> candidate_local THEN
        CONTINUE;
      END IF;
      IF candidate_start = ANY(emitted) THEN
        CONTINUE;
      END IF;
      IF public.is_booking_slot_available_authoritative(
        _company_id, _service_id, ARRAY[_staff_id], candidate_start, _party_size, _exclude_booking_id
      ) THEN
        emitted := array_append(emitted, candidate_start);
        start_at := candidate_start;
        end_at := candidate_start + make_interval(mins => s.duration_minutes);
        schedule_version := version_value;
        RETURN NEXT;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.availability_slots_authoritative_excluding(uuid, uuid, uuid, date, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.availability_slots_authoritative_excluding(uuid, uuid, uuid, date, integer, uuid) TO authenticated, service_role;

-- ─── 2. Offered-set membership with self-exclusion ──────────────────
-- Internal (no public grants), like the five-argument DST-A helper:
-- only the SECURITY DEFINER reschedule entry points call it. Returns
-- true exactly when the exclusion-aware offered set contains the
-- instant for the company / service / staff / party size on the
-- instant's company-local date.

CREATE OR REPLACE FUNCTION public.is_offered_slot_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _slot_start timestamptz,
  _party_size integer,
  _exclude_booking_id uuid
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _slot_start IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.availability_slots_authoritative_excluding(
      _company_id,
      _service_id,
      _staff_id,
      ((_slot_start AT TIME ZONE COALESCE(
        (SELECT c.timezone FROM public.companies c WHERE c.id = _company_id),
        'UTC'))::date),
      COALESCE(_party_size, 1),
      _exclude_booking_id
    ) AS offered
    WHERE offered.start_at = _slot_start
  );
$$;

REVOKE ALL ON FUNCTION public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamptz, integer, uuid) FROM PUBLIC;

-- ─── 3. Customer token reschedule: self-exclusion offered check ─────
-- Body verbatim from the governing F-H1 definition (20261127130000)
-- except the offered-set check (marked inline above it).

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

-- ─── 4. Operator reschedule: self-exclusion offered check ───────────
-- Body verbatim from the governing DST-A definition (20261127120000)
-- except the offered-set check (marked inline above it).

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

REVOKE ALL ON FUNCTION public.reschedule_booking_for_operator(uuid, integer, timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_booking_for_operator(uuid, integer, timestamptz, uuid) TO authenticated, service_role;

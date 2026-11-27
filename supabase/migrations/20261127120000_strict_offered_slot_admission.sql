-- DST-A — Strict offered-slot admission (owner decision 2026-11-27,
-- Option A). Finding: Phase 01 DB assurance (docs/regressions.md, DST-A;
-- executable pins DA-4/DA-5 in tests/security/dst-admission.local.sql).
--
-- The defect: admission and reschedule validated a submitted instant
-- only ARITHMETICALLY (the evaluator: hours / overlap / caps). An
-- instant the authoritative discovery never offers could still be
-- admitted — the non-offered first showing of a fall-back repeated hour
-- (01:30 EDT where only 01:30 EST is offered) and any off-grid start
-- (e.g. 12:07) both booked successfully.
--
-- The rule now enforced at the database boundary: a booking or
-- reschedule is admitted only when its exact submitted timestamptz
-- instant equals a slot start returned by
-- availability_slots_authoritative() for the relevant company, service,
-- staff member and party size. The comparison is on the exact instant,
-- never the displayed local time.
--
-- Entry points bound (every database path that creates a booking or
-- moves one to a new instant):
--   * create_public_booking_serialized_internal() — the single admission
--     core. Binding it binds the public wrapper, the series RPC
--     (recurrence: per-sibling, inside the existing savepoint/outcome
--     semantics — no new recurrence policy), and the waitlist
--     accept/refill path (which admits through the public wrapper).
--   * reschedule_booking_by_management_token() — customer token path.
--   * reschedule_booking_for_operator() — management/operator path.
-- Direct INSERT into bookings is already revoked (20261125050000, A1),
-- so no creation path bypasses the admission core.
--
-- Ordering guarantees preserved:
--   * The check runs AFTER the idempotency replay and the duplicate
--     collapse in admission, so replaying an already-admitted booking
--     returns that booking even if its slot is no longer offered.
--   * In operator reschedule it runs after the operation-id replay.
--   * A reschedule whose target equals the current instant is not
--     re-validated (the booking's own occupancy hides that instant in
--     the offered set, which takes no exclusion parameter).
--   * Locking order, capacity checks, lifecycle transitions/audit,
--     staff assignment and recurrence behaviour are unchanged: the
--     three function bodies below are verbatim copies of the governing
--     definitions (20261125050000 internal admission; 20261125052000
--     reschedules) with only the offered-set check inserted after the
--     existing evaluator call.
--
-- Rejection shape: RAISE EXCEPTION 'slot_not_offered' USING ERRCODE
-- 'P0001' — the availability-refusal family (same SQLSTATE as 'That
-- time is no longer available.'), distinguishable by its message.
--
-- Files-only migration; never applied by this change. Applying it is
-- part of the OD3 migration-apply set and needs that authorization.
-- Numbering: 20261127120000 — the chain's previous tail is
-- 20261125060000; 20261125070000 is deliberately NOT used (reserved by
-- the held D-1 fingerprint fix on muse/d1-fingerprint-fix).

-- ─── Offered-set membership helper ──────────────────────────────────
-- Internal (no public grants): only the SECURITY DEFINER entry points
-- above call it. Returns true exactly when availability_slots_
-- authoritative offers _slot_start for the company / service / staff /
-- party size on the instant's company-local date.

CREATE OR REPLACE FUNCTION public.is_offered_slot_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _slot_start timestamptz,
  _party_size integer DEFAULT 1
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _slot_start IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.availability_slots_authoritative(
      _company_id,
      _service_id,
      _staff_id,
      ((_slot_start AT TIME ZONE COALESCE(
        (SELECT c.timezone FROM public.companies c WHERE c.id = _company_id),
        'UTC'))::date),
      COALESCE(_party_size, 1)
    ) AS offered
    WHERE offered.start_at = _slot_start
  );
$$;

REVOKE ALL ON FUNCTION public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamptz, integer) FROM PUBLIC;

-- ─── Admission core: offered-set check after the evaluator ──────────

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal(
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
  _customer_account_id uuid DEFAULT NULL,
  _idempotency_key text DEFAULT NULL,
  _confirm_deadline timestamptz DEFAULT NULL,
  _recurrence_parent_id uuid DEFAULT NULL,
  _recurrence_index integer DEFAULT 0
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
  booking_id uuid := gen_random_uuid();
  target_staff uuid[];
  target_count integer;
  existing record;
  retry_key text;
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  lock_dates date[];
  staff_id_item uuid;
  lock_date date;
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
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes, COALESCE(booking_window_days, 60) AS booking_window_days,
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

  -- Sorted target set: lock order must be deterministic across callers.
  target_staff := ARRAY(
    SELECT DISTINCT value FROM unnest(
      COALESCE(_assigned_staff_ids, ARRAY[_staff_id]::uuid[])
    ) AS value ORDER BY value
  );
  IF NOT (_staff_id = ANY(target_staff)) THEN
    target_staff := ARRAY(
      SELECT value FROM unnest(target_staff || _staff_id) AS value ORDER BY value
    );
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;

  -- Lock selected staff rows so availability edits cannot interleave with admission.
  PERFORM 1 FROM public.staff_members sm WHERE sm.id = ANY(target_staff) FOR SHARE;

  -- Occupied (buffered) window, same math as the evaluator: the slot
  -- locks below cover every date it spans, so a window crossing midnight
  -- cannot race a next-day booking for the same staff.
  IF s.is_event THEN
    slot_end := COALESCE(s.event_end_at, _scheduled_at + make_interval(mins => s.duration_minutes));
    occupied_start := _scheduled_at;
    occupied_end := slot_end;
  ELSE
    slot_end := _scheduled_at + make_interval(mins => s.duration_minutes);
    occupied_start := _scheduled_at - make_interval(mins => s.buffer_before_min);
    occupied_end := slot_end + make_interval(mins => s.buffer_after_min);
  END IF;
  lock_dates := ARRAY(
    SELECT DISTINCT d FROM unnest(ARRAY[occupied_start::date, occupied_end::date]) AS d ORDER BY d
  );

  -- A4: the quota bucket is the CREATED month — the same month the plan
  -- count below reads — so concurrent admissions for different future
  -- scheduled months serialize on one lock instead of overshooting.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:quota:' || _company_id::text || ':' || to_char(now(), 'YYYY-MM'), 0
  ));
  -- A7/A16: one slot lock per target staff id, for each date the occupied
  -- window spans. A single-staff booking inside one day takes exactly
  -- the historical key (company:staff:date).
  FOREACH staff_id_item IN ARRAY target_staff LOOP
    FOREACH lock_date IN ARRAY lock_dates LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(
        'que:slot:' || _company_id::text || ':' || staff_id_item::text || ':' || lock_date::text, 0
      ));
    END LOOP;
  END LOOP;

  -- A10: idempotency replay under the locks. The fingerprint is the full
  -- request identity (service + time + party size + customer); a key
  -- reused for a different booking is a client error. A no_show (or
  -- cancelled) original does not replay: the retry books anew. Because
  -- (company_id, idempotency_key) is unique, the re-booking takes a
  -- derived key — the walk below follows the ':retry' chain to the
  -- latest re-booking, so a further retry replays that one instead of
  -- inserting a third row. A key older than 24h expires (same TTL as
  -- IDEMPOTENCY_KEY_TTL_HOURS in src/lib/confirm-release-config.ts).
  IF _idempotency_key IS NOT NULL THEN
    retry_key := _idempotency_key;
    LOOP
      SELECT b.id, b.scheduled_at, b.service_id, COALESCE(b.party_size, 1) AS party_size,
             b.customer_name, b.customer_email, b.customer_phone, b.created_at, b.status
      INTO existing
      FROM public.bookings b
      WHERE b.company_id = _company_id
        AND b.idempotency_key = retry_key;
      IF NOT FOUND THEN
        EXIT;
      END IF;
      IF existing.status IN ('cancelled', 'no_show') THEN
        retry_key := retry_key || ':retry';
        CONTINUE;
      END IF;
      IF existing.created_at < now() - interval '24 hours' THEN
        RAISE EXCEPTION 'Idempotency key expired.' USING ERRCODE = '22023';
      END IF;
      IF existing.service_id <> _service_id OR existing.scheduled_at <> _scheduled_at
         OR existing.party_size <> _party_size
         OR existing.customer_name IS DISTINCT FROM _customer_name
         OR lower(COALESCE(existing.customer_email, '')) <> lower(COALESCE(_customer_email, ''))
         OR existing.customer_phone IS DISTINCT FROM _customer_phone THEN
        RAISE EXCEPTION 'Idempotency key already used for a different booking.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at);
    END LOOP;
    _idempotency_key := retry_key;
  END IF;

  -- A11: a duplicate submission carrying a DIFFERENT key collapses to
  -- the original booking (same company + service + staff + time +
  -- customer email + customer name, not cancelled/no_show). A genuinely
  -- different booking for the same slot must differ in customer name or
  -- staff, or use a larger party size. Bookings without an email carry
  -- no stable customer identity and are not deduped.
  IF _customer_email IS NOT NULL AND _customer_email <> '' THEN
    SELECT b.id, b.scheduled_at
    INTO existing
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.service_id = _service_id
      AND b.staff_id = _staff_id
      AND b.scheduled_at = _scheduled_at
      AND b.status NOT IN ('cancelled', 'no_show')
      AND lower(b.customer_email) = lower(_customer_email)
      AND b.customer_name IS NOT DISTINCT FROM _customer_name
    LIMIT 1;
    IF existing.id IS NOT NULL THEN
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at);
    END IF;
  END IF;

  -- The final schedule decision is the same bounded authority used by the
  -- public and API slot readers. This occurs after advisory locks are held.
  -- It covers single-mode, holidays, business hours, staff hours/overrides,
  -- time off (buffered), busy blocks, overlap/capacity, and daily/weekly
  -- caps — the checks Phase 22 duplicated here, minus the drift.
  IF NOT public.is_booking_slot_available_authoritative(
    _company_id, _service_id, target_staff, _scheduled_at, _party_size
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  -- DST-A (owner decision 2026-11-27, Option A: strict offered-slot
  -- admission): arithmetic availability is not sufficient. The submitted
  -- instant must be a slot the authoritative discovery actually offers
  -- for this company / service / staff member / party size. This runs
  -- AFTER the idempotency replay and the duplicate collapse above, so a
  -- replay of an already-admitted booking still returns that booking
  -- even when its slot has since ceased to be offered.
  IF NOT public.is_offered_slot_authoritative(
    _company_id, _service_id, _staff_id, _scheduled_at, _party_size
  ) THEN
    RAISE EXCEPTION 'slot_not_offered' USING ERRCODE = 'P0001';
  END IF;

  -- A4: the plan count excludes cancelled / no_show, like the evaluator's
  -- caps. No subscription row (or no plan limit) stays unlimited.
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
      AND b.created_at >= date_trunc('month', now())
      AND b.status NOT IN ('cancelled', 'no_show');
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, company_id, service_id, staff_id, assigned_staff_ids, question_answers,
    customer_name, customer_email, customer_phone, notes, scheduled_at,
    party_size, status, customer_account_id, recurrence_index, recurrence_parent_id,
    idempotency_key, confirm_deadline
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, _recurrence_index, _recurrence_parent_id,
    _idempotency_key, _confirm_deadline
  );

  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at);
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized_internal(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid, integer) FROM PUBLIC;

-- ─── Customer token reschedule: offered-set check ───────────────────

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

-- ─── Operator reschedule: offered-set check ─────────────────────────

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

  -- DST-A (strict offered-slot admission): the target instant must be
  -- offered for this booking's staff member. A reschedule that does not
  -- change the instant is not re-validated against the offered set --
  -- the booking's own occupancy hides its current instant there. The
  -- operation-id replay above returns before this point, so a retried
  -- operation is never re-validated either.
  IF new_start IS DISTINCT FROM booking_row.scheduled_at
     AND NOT public.is_offered_slot_authoritative(
       booking_row.company_id, booking_row.service_id, booking_row.staff_id,
       new_start, COALESCE(booking_row.party_size, 1)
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

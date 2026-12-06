-- Customer session booking actions (Phase Q1, 2026-12-03).
--
-- What this migration does, and what it deliberately does NOT do:
--   * The customer surface had three action contracts — management-token
--     RPCs, an email-matched cancel RPC, and session reads/bind/unbind —
--     but NO session-authenticated mutation: a signed-in customer could
--     read their bookings yet every action required the management
--     token. This migration adds the missing session contract as four
--     SECURITY DEFINER RPCs that mirror the management-token RPCs'
--     policy exactly (same state gates, deadlines, cancellation /
--     reschedule windows and fees, slot locks, authoritative evaluator,
--     strict offered-slot admission with self-exclusion, plan quota,
--     confirm-deadline recompute, F-H1 no-change event guard), with
--     three deliberate differences:
--       1. Ownership is derived server-side from auth.uid(): the
--          booking must be linked (bookings.customer_account_id) to a
--          customer_accounts row owned by the caller in the same
--          company. Anything else resolves to 'Booking not found.' —
--          the same no-oracle shape as an unknown token. Email-matched
--          but unlinked bookings are NOT actionable here; linking is
--          the bind flow's job.
--       2. _expected_version is REQUIRED (no legacy NULL skip — this is
--          a new surface) and a mismatch raises PT409, so a stale
--          session action racing an operator update is rejected, never
--          silently applied. All transitions serialize on the shared
--          per-booking advisory lock, like every other lifecycle path.
--       3. Lifecycle events are written with actor_kind
--          'customer_session' and actor_id = auth.uid() (the token
--          helper writes actor_id NULL; the operator RPCs write
--          auth.uid() directly — this follows the operator pattern,
--          with the same deterministic operation_id derivation, so
--          replays conflict-no-op instead of duplicating events).
--   * The actor_kind CHECK gains 'customer_session' (additive only; no
--     existing kind is removed or reinterpreted).
--   * Cancel is restricted to pending/confirmed (already-cancelled is
--     an idempotent ok, mirroring the token RPC). The token cancel RPC
--     predates a state whitelist; this new surface does not inherit
--     that looseness — completed / no_show bookings cannot be cancelled
--     by the session customer.
--   * NOT changed: no token RPC, no operator RPC, no RLS policy, no
--     grant on any existing object. New functions are EXECUTE-granted
--     to authenticated + service_role only (PUBLIC/anon revoked),
--     mirroring the operator RPC grant pattern; called without a
--     session (auth.uid() NULL) they resolve nothing and fail closed.
-- This migration is a file only until it is applied; it changes no live
-- data. Application status is tracked in docs/handoffs/codex.md.

-- ======================================================================
-- 1. actor_kind gains 'customer_session'.
-- ======================================================================

ALTER TABLE public.booking_lifecycle_events
  DROP CONSTRAINT booking_lifecycle_events_actor_kind_check;

ALTER TABLE public.booking_lifecycle_events
  ADD CONSTRAINT booking_lifecycle_events_actor_kind_check
  CHECK (actor_kind IN ('operator', 'customer_token', 'customer_email', 'customer_account', 'system', 'customer_session'));

-- ======================================================================
-- 2. Confirm — mirror of confirm_booking_by_management_token with
--    session ownership resolution and a required version check.
-- ======================================================================

CREATE OR REPLACE FUNCTION public.confirm_booking_for_session_customer(
  _booking_id uuid,
  _expected_version integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
    AND ca.user_id = auth.uid();

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.status, bk.confirm_deadline, bk.operation_version
  INTO b
  FROM public.bookings bk
  WHERE bk.id = booking_id
  FOR UPDATE OF bk;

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

-- ======================================================================
-- 3. Cancel — mirror of cancel_booking_by_management_token (service
--    self-cancel flag, cancellation window + fee) plus a required
--    version check and the pending/confirmed state restriction.
--    Slot release + recovery are driven by the existing
--    bookings_capture_released_slot trigger on the status change,
--    identical to the token and operator cancel paths.
-- ======================================================================

CREATE OR REPLACE FUNCTION public.cancel_booking_for_session_customer(
  _booking_id uuid,
  _expected_version integer,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
    AND ca.user_id = auth.uid();

  IF booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || booking_id::text, 0));
  SELECT bk.id, bk.company_id, bk.scheduled_at, bk.status, bk.operation_version,
         s.cancellation_window_hours, s.cancellation_cutoff_hours, s.allow_self_cancel, s.cancellation_fee_cents
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.id = booking_id
  FOR UPDATE OF bk;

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

-- ======================================================================
-- 4. Reschedule — full mirror of
--    reschedule_booking_by_management_token (slot locks, authoritative
--    evaluator, strict offered-slot admission with self-exclusion,
--    plan quota, confirm-deadline recompute, F-H1 event guard) with
--    session ownership resolution and a required version check.
-- ======================================================================

CREATE OR REPLACE FUNCTION public.reschedule_booking_for_session_customer(
  _booking_id uuid,
  _expected_version integer,
  _scheduled_at timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
    AND ca.user_id = auth.uid();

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

  IF _expected_version <> b.operation_version THEN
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

-- ======================================================================
-- 5. Offered-slots read — mirror of
--    reschedule_offered_slots_by_management_token. Ownership resolves
--    FIRST (an unowned booking returns empty without touching
--    rate-limit state, the WS13 ordering); the cap is keyed by the
--    SHA-256 of the booking id under its own bucket.
-- ======================================================================

CREATE OR REPLACE FUNCTION public.reschedule_offered_slots_for_session_customer(
  _booking_id uuid,
  _local_date date
)
RETURNS TABLE(start_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  bk record;
BEGIN
  IF _booking_id IS NULL OR _local_date IS NULL THEN
    RETURN;
  END IF;

  SELECT
    b.id,
    b.company_id,
    b.service_id,
    b.staff_id,
    b.assigned_staff_ids,
    COALESCE(b.party_size, 1) AS party_size,
    b.status,
    b.scheduled_at,
    COALESCE(s.is_event, false) AS is_event,
    COALESCE(s.allow_self_reschedule, true) AS allow_self_reschedule,
    COALESCE(s.reschedule_cutoff_hours, s.cancellation_window_hours, 24) AS cutoff_hours
  INTO bk
  FROM public.bookings b
  JOIN public.customer_accounts ca
    ON ca.id = b.customer_account_id
   AND ca.company_id = b.company_id
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.id = _booking_id
    AND ca.user_id = auth.uid();

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF NOT public.check_rate_limit(
    'reschedule.session.read',
    'bk:' || encode(sha256(_booking_id::text::bytea), 'hex'),
    120, 3600
  ) THEN
    RETURN;
  END IF;

  IF bk.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RETURN;
  END IF;
  IF bk.is_event OR NOT bk.allow_self_reschedule THEN
    RETURN;
  END IF;
  IF now() > bk.scheduled_at - (bk.cutoff_hours || ' hours')::interval THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT slots.start_at
  FROM public.reschedule_offered_slots_authoritative(
    bk.company_id,
    bk.service_id,
    bk.staff_id,
    bk.assigned_staff_ids,
    _local_date,
    bk.party_size,
    bk.id
  ) AS slots;
END;
$function$;

-- ======================================================================
-- 6. Grants — the operator RPC pattern: no PUBLIC, no anon.
-- ======================================================================

REVOKE ALL ON FUNCTION public.confirm_booking_for_session_customer(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking_for_session_customer(uuid, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reschedule_booking_for_session_customer(uuid, integer, timestamp with time zone) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reschedule_offered_slots_for_session_customer(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_booking_for_session_customer(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking_for_session_customer(uuid, integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reschedule_booking_for_session_customer(uuid, integer, timestamp with time zone) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reschedule_offered_slots_for_session_customer(uuid, date) TO authenticated, service_role;

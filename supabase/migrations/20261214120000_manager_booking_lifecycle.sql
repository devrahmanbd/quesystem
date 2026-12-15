-- Permission alone does not confer tenant-wide Staff authority. A separately
-- delegated booking capability remains an explicit company grant.
CREATE FUNCTION public.operator_booking_scope(
  _company_id uuid, _primary uuid, _assigned uuid[], _permission text, _lock boolean
)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF public.has_role(actor, 'super_admin'::public.app_role) THEN RETURN true; END IF;

  IF _lock THEN
    -- Acquire the rows that can revoke a membership, link or delegated grant.
    -- Read authorization after any concurrent edit holding one of these locks.
    PERFORM 1 FROM public.company_members m
      WHERE m.company_id = _company_id AND m.user_id = actor FOR SHARE;
    PERFORM 1 FROM public.staff_members p
      WHERE p.company_id = _company_id AND p.user_id = actor
        AND (p.id = _primary OR p.id = ANY(_assigned)) FOR SHARE;
    PERFORM 1 FROM public.user_custom_roles u
      JOIN public.custom_roles r ON r.id = u.custom_role_id
      JOIN public.custom_role_permissions g ON g.custom_role_id = r.id
      WHERE u.user_id = actor AND r.company_id = _company_id
        AND g.permission_key = _permission FOR SHARE OF u, r, g;
  END IF;

  RETURN public.is_company_member(_company_id, actor)
    AND public.has_permission(actor, _permission, _company_id)
    AND (
      EXISTS (SELECT 1 FROM public.companies c WHERE c.id = _company_id AND c.owner_id = actor)
      OR EXISTS (
        SELECT 1 FROM public.company_members m
        WHERE m.company_id = _company_id AND m.user_id = actor AND m.role::text = 'owner'
      )
      OR EXISTS (
        SELECT 1 FROM public.user_custom_roles u
        JOIN public.custom_roles r ON r.id = u.custom_role_id
        JOIN public.custom_role_permissions g ON g.custom_role_id = r.id
        WHERE u.user_id = actor AND r.company_id = _company_id AND g.permission_key = _permission
      )
      OR EXISTS (
        SELECT 1 FROM public.staff_members p
        WHERE p.company_id = _company_id AND p.user_id = actor
          AND (p.id = _primary OR p.id = ANY(_assigned))
      )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.operator_booking_scope(uuid, uuid, uuid[], text, boolean)
  FROM PUBLIC, anon, authenticated, service_role;

-- D7 exposes identifiable customer data only to linked assignees.
ALTER POLICY "bookings staff read" ON public.bookings USING (
  EXISTS (
    SELECT 1 FROM public.staff_members p
    WHERE p.company_id = bookings.company_id AND p.user_id = auth.uid()
      AND (p.id = bookings.staff_id OR p.id = ANY(bookings.assigned_staff_ids))
      AND public.is_company_member(bookings.company_id, auth.uid())
  )
);

-- Lifecycle RPCs call this after locking the booking and before reading replay history.
-- Hold the Manager's membership and active scope through commit so revocation
-- or reassignment cannot race a mutation. Compare the stored booking location.
CREATE FUNCTION public.lock_manager_booking_scope(_company_id uuid, _booking_location_id uuid)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE
  membership public.company_members%ROWTYPE;
BEGIN
  IF NOT coalesce(public.current_session_active(), false) THEN
    RETURN false;
  END IF;

  SELECT m.* INTO membership
  FROM public.company_members m
  JOIN public.companies c ON c.id = m.company_id
  WHERE m.user_id = auth.uid() AND m.company_id = _company_id
    AND m.role::text = 'manager' AND NOT c.is_suspended
  FOR SHARE OF m, c;

  IF NOT FOUND THEN RETURN false; END IF;
  IF membership.manager_scope = 'company' THEN RETURN true; END IF;
  IF membership.manager_scope IS DISTINCT FROM 'location'
     OR _booking_location_id IS NULL
     OR _booking_location_id IS DISTINCT FROM membership.manager_location_id THEN
    RETURN false;
  END IF;

  PERFORM 1 FROM public.locations l
    WHERE l.id = _booking_location_id AND l.company_id = _company_id AND l.is_active
    FOR SHARE;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.lock_manager_booking_scope(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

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
  IF _expected_version IS NULL OR _expected_version < 1 OR _operation_id IS NULL OR char_length(normalized_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'booking_cancellation_invalid' USING ERRCODE = '22023';
  END IF;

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

CREATE OR REPLACE FUNCTION public.get_reschedule_offered_slots_for_operator(
  _booking_id uuid,
  _local_date date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bk record;
  offered_slots jsonb;
BEGIN
  IF _booking_id IS NULL OR _local_date IS NULL THEN
    RETURN NULL;
  END IF;
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  -- Missing and unauthorized bookings both return NULL.
  SELECT
    b.company_id,
    b.service_id,
    b.staff_id,
    b.assigned_staff_ids,
    COALESCE(b.party_size, 1) AS party_size,
    b.status,
    COALESCE(s.is_event, false) AS service_is_event
  INTO bk
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.id = _booking_id
    AND (
      public.operator_booking_scope(b.company_id, b.staff_id, b.assigned_staff_ids, 'bookings.edit', false)
      OR EXISTS (
        SELECT 1 FROM public.get_my_manager_scope() m
        WHERE m.company_id = b.company_id
          AND (m.scope = 'company' OR (m.scope = 'location' AND m.location_id = b.location_id))
      )
    );

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Typed unsupported shapes — the WS10/WS11 operator contract,
  -- now judged inside the same boundary.
  IF bk.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'booking_not_reschedulable');
  END IF;
  IF bk.service_is_event THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'event_booking');
  END IF;
  IF bk.staff_id IS NULL THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'no_primary_staff');
  END IF;

  -- The WS11 parity offered set, computed here: the primary staff
  -- member's self-excluded offered set intersected with the
  -- arithmetic evaluator over EVERY assignee — the mutation's own
  -- two checks, in the mutation's own composition. Timestamps
  -- only, formatted as UTC ISO-8601.
  SELECT COALESCE(
    jsonb_agg(
      to_char(s.start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ORDER BY s.start_at
    ),
    '[]'::jsonb
  )
  INTO offered_slots
  FROM public.reschedule_offered_slots_authoritative(
    bk.company_id,
    bk.service_id,
    bk.staff_id,
    bk.assigned_staff_ids,
    _local_date,
    bk.party_size,
    _booking_id
  ) AS s;

  RETURN jsonb_build_object('supported', true, 'slots', offered_slots);
END;
$$;

CREATE OR REPLACE FUNCTION public.search_manager_booking_schedule(
  _company_id uuid, _from date, _through date, _page integer, _status public.booking_status,
  _search text, _professional_id uuid
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
  starts timestamptz;
  finishes timestamptz;
  search_term text := nullif(lower(btrim(_search)), '');
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;
  IF _from IS NULL OR _through IS NULL OR _through - _from NOT BETWEEN 0 AND 30
     OR _page IS NULL OR _page NOT BETWEEN 0 AND 10000
     OR length(search_term) > 120 THEN
    RAISE EXCEPTION 'manager_booking_range_invalid' USING ERRCODE = '22023';
  END IF;
  IF _professional_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.staff_members p
    WHERE p.id = _professional_id AND p.company_id = _company_id
      AND (scope.scope = 'company' OR p.location_id = scope.location_id)
  ) THEN
    RETURN jsonb_build_object('total', 0, 'rows', '[]'::jsonb);
  END IF;
  starts := _from::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');
  finishes := (_through + 1)::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');

  RETURN (
    WITH scoped_bookings AS MATERIALIZED (
      SELECT b.id, b.scheduled_at, b.status, b.customer_name, b.operation_version,
        coalesce(s.name, 'Appointment') AS service, p.display_name AS professional
      FROM public.bookings b
      LEFT JOIN public.services s ON s.id = b.service_id AND s.company_id = b.company_id
      LEFT JOIN public.staff_members p ON p.id = b.staff_id AND p.company_id = b.company_id
      WHERE b.company_id = _company_id AND b.scheduled_at >= starts AND b.scheduled_at < finishes
        AND (scope.scope = 'company' OR b.location_id = scope.location_id)
        AND (_status IS NULL OR b.status = _status)
        AND (_professional_id IS NULL OR b.staff_id = _professional_id
          OR _professional_id = ANY(b.assigned_staff_ids))
        AND (search_term IS NULL
          OR strpos(lower(coalesce(b.customer_name, '')), search_term) > 0
          OR strpos(lower(coalesce(s.name, 'Appointment')), search_term) > 0
          OR strpos(b.id::text, search_term) > 0)
    )
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM scoped_bookings),
      'rows', coalesce((
        SELECT jsonb_agg(to_jsonb(page_rows) ORDER BY scheduled_at, id)
        FROM (SELECT * FROM scoped_bookings ORDER BY scheduled_at, id LIMIT 50 OFFSET (_page * 50)) page_rows
      ), '[]'::jsonb)
    )
  );
END;
$$;

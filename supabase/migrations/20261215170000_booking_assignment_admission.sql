-- Extend the location-aware offered set and serialized admission in place.
-- Professional/date locks and final availability checks remain in the admission core.
-- Existing professionals remain active until a workspace marks them unavailable.
ALTER TABLE public.staff_members ADD COLUMN is_active boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.availability_slots_authoritative_excluding(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _local_date date,
  _party_size integer DEFAULT 1,
  _exclude_booking_id uuid DEFAULT NULL,
  _location_id uuid DEFAULT NULL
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
  effective_location uuid;
  location_ok boolean;
  target_staff uuid[];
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
  IF s.id IS NULL THEN RETURN; END IF;

  -- Any available uses the existing per-provider slot generator and
  -- collapses duplicate instants. Each call still uses the evaluator.
  IF s.assignment_mode = 'round_robin' AND _staff_id IS NULL THEN
    RETURN QUERY
      SELECT offered.start_at, max(offered.end_at), max(offered.schedule_version)
      FROM public.staff_members professional
      CROSS JOIN LATERAL public.availability_slots_authoritative_excluding(
        _company_id, _service_id, professional.id, _local_date, _party_size, _exclude_booking_id, _location_id
      ) AS offered
      WHERE professional.company_id = _company_id AND professional.is_active
        AND (coalesce(cardinality(s.assigned_staff_ids), 0) = 0 OR professional.id = ANY(s.assigned_staff_ids))
      GROUP BY offered.start_at ORDER BY offered.start_at;
    RETURN;
  END IF;

  IF s.assignment_mode = 'collective' AND coalesce(cardinality(s.assigned_staff_ids), 0) > 0
     AND _exclude_booking_id IS NULL THEN
    target_staff := s.assigned_staff_ids;
    _staff_id := target_staff[1];
  ELSIF _exclude_booking_id IS NOT NULL THEN
    SELECT b.assigned_staff_ids INTO target_staff FROM public.bookings b
      WHERE b.id = _exclude_booking_id AND b.company_id = _company_id AND b.service_id = _service_id;
  END IF;
  target_staff := coalesce(nullif(target_staff, ARRAY[]::uuid[]), ARRAY[_staff_id]);
  IF EXISTS (
       SELECT 1 FROM unnest(target_staff) member(id)
       LEFT JOIN public.staff_members sm ON sm.id = member.id AND sm.company_id = _company_id
       WHERE sm.id IS NULL OR NOT sm.is_active
     )
     OR (_exclude_booking_id IS NULL AND coalesce(cardinality(s.assigned_staff_ids), 0) > 0
         AND NOT (_staff_id = ANY(s.assigned_staff_ids))) THEN
    RETURN;
  END IF;

  SELECT r.location_id, r.ok INTO effective_location, location_ok
  FROM public.resolve_scheduling_location(
    _company_id, _service_id, target_staff, _location_id, _exclude_booking_id
  ) AS r;
  IF NOT location_ok THEN RETURN; END IF;

  SELECT COALESCE((
    SELECT version FROM public.company_schedule_versions WHERE company_id = _company_id
  ), 1) INTO version_value;

  IF s.is_event THEN
    IF s.event_start_at IS NOT NULL
       AND (s.event_start_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = _local_date
       AND public.is_booking_slot_available_authoritative(
         _company_id, _service_id, target_staff, s.event_start_at, _party_size, _exclude_booking_id, effective_location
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
      -- Same location precedence as the evaluator (20261215120000):
      -- enumerate only the windows that govern at the effective
      -- location, so a location-only window is actually offered.
      AND (
        (effective_location IS NOT NULL AND a.location_id = effective_location)
        OR (
          a.location_id IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM public.staff_availability scoped
            WHERE scoped.staff_id = _staff_id
              AND scoped.weekday = EXTRACT(DOW FROM _local_date)::smallint
              AND effective_location IS NOT NULL
              AND scoped.location_id = effective_location
          )
        )
      )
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
        _company_id, _service_id, target_staff, candidate_start, _party_size, _exclude_booking_id, effective_location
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

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal(_company_id uuid, _service_id uuid, _staff_id uuid, _assigned_staff_ids uuid[], _scheduled_at timestamp with time zone, _customer_name text, _customer_email text, _customer_phone text, _notes text, _party_size integer, _question_answers jsonb DEFAULT '{}'::jsonb, _customer_account_id uuid DEFAULT NULL::uuid, _idempotency_key text DEFAULT NULL::text, _confirm_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone, _recurrence_parent_id uuid DEFAULT NULL::uuid, _recurrence_index integer DEFAULT 0, _location_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  effective_location uuid;
  location_ok boolean;
  automatic_staff boolean := _staff_id IS NULL;
  eligible_locations uuid[];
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
         coalesce(assignment_mode, 'single') AS assignment_mode, assigned_staff_ids, COALESCE(daily_booking_cap, 0) AS daily_booking_cap,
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
             b.customer_name, b.customer_email, b.customer_phone, b.created_at, b.status, b.location_id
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
         OR existing.customer_phone IS DISTINCT FROM NULLIF(_customer_phone, '')
         OR (_location_id IS NOT NULL AND existing.location_id IS DISTINCT FROM _location_id) THEN
        RAISE EXCEPTION 'Idempotency key already used for a different booking.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at, 'location_id', existing.location_id);
    END LOOP;
    _idempotency_key := retry_key;
  END IF;

  -- NULL professional plus a supplied team is the public collective
  -- request shape. Reject a service-mode change after the form was loaded.
  IF automatic_staff AND _assigned_staff_ids IS NOT NULL AND s.assignment_mode <> 'collective' THEN
    RAISE EXCEPTION 'The required team changed. Choose a time again.' USING ERRCODE = 'P0001';
  END IF;
  IF s.assignment_mode = 'collective' AND coalesce(cardinality(s.assigned_staff_ids), 0) > 0 THEN
    IF _assigned_staff_ids IS NULL OR NOT (_assigned_staff_ids @> s.assigned_staff_ids
                                          AND _assigned_staff_ids <@ s.assigned_staff_ids) THEN
      RAISE EXCEPTION 'The required team changed. Choose a time again.' USING ERRCODE = 'P0001';
    END IF;
    _staff_id := s.assigned_staff_ids[1];
    _assigned_staff_ids := s.assigned_staff_ids;
  ELSIF s.assignment_mode = 'round_robin' THEN
    IF automatic_staff THEN
      IF _location_id IS NULL THEN
        SELECT array_agg(l.id ORDER BY l.id) INTO eligible_locations
        FROM public.locations l
        WHERE l.company_id = _company_id AND l.is_active AND EXISTS (
          SELECT 1 FROM public.staff_members p
          CROSS JOIN LATERAL public.resolve_scheduling_location(
            _company_id, _service_id, ARRAY[p.id], l.id, NULL
          ) AS scope
          WHERE p.company_id = _company_id AND p.is_active AND scope.ok
            AND (coalesce(cardinality(s.assigned_staff_ids), 0) = 0 OR p.id = ANY(s.assigned_staff_ids))
        );
        IF cardinality(eligible_locations) > 1 THEN
          RAISE EXCEPTION 'location_required' USING ERRCODE = '22023';
        END IF;
        _location_id := eligible_locations[1];
      END IF;
      SELECT public.booking_round_robin_staff(_company_id, array_agg(p.id))
      INTO _staff_id
      FROM public.staff_members p
      WHERE p.company_id = _company_id AND p.is_active
        AND (coalesce(cardinality(s.assigned_staff_ids), 0) = 0 OR p.id = ANY(s.assigned_staff_ids))
        AND public.is_offered_slot_authoritative(
          _company_id, _service_id, p.id, _scheduled_at, _party_size, NULL, _location_id
        );
    END IF;
    IF _staff_id IS NULL OR (coalesce(cardinality(s.assigned_staff_ids), 0) > 0
                            AND NOT (_staff_id = ANY(s.assigned_staff_ids))) THEN
      RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
    END IF;
    _assigned_staff_ids := ARRAY[_staff_id];
  END IF;
  IF _staff_id IS NULL THEN
    RAISE EXCEPTION 'Choose a professional.' USING ERRCODE = '22023';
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
  -- Hold eligibility stable through final admission, including races with deactivation.
  PERFORM 1 FROM public.staff_members sm
    WHERE sm.company_id = _company_id AND sm.is_active AND sm.id = ANY(target_staff)
    ORDER BY sm.id FOR SHARE;
  GET DIAGNOSTICS target_count = ROW_COUNT;
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;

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

  -- A11: a duplicate submission carrying a DIFFERENT key collapses to
  -- the original booking (same company + service + staff + time +
  -- customer email + customer name, not cancelled/no_show). A genuinely
  -- different booking for the same slot must differ in customer name or
  -- staff, or use a larger party size. Bookings without an email carry
  -- no stable customer identity and are not deduped.
  IF _customer_email IS NOT NULL AND _customer_email <> '' THEN
    SELECT b.id, b.scheduled_at, b.location_id
    INTO existing
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.service_id = _service_id
      AND b.staff_id = _staff_id
      AND (_location_id IS NULL OR b.location_id IS NOT DISTINCT FROM _location_id)
      AND b.scheduled_at = _scheduled_at
      AND b.status NOT IN ('cancelled', 'no_show')
      AND lower(b.customer_email) = lower(_customer_email)
      AND b.customer_name IS NOT DISTINCT FROM _customer_name
    LIMIT 1;
    IF existing.id IS NOT NULL THEN
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at, 'location_id', existing.location_id);
    END IF;
  END IF;

  -- The final schedule decision is the same bounded authority used by the
  -- public and API slot readers. This occurs after advisory locks are held.
  -- It covers single-mode, holidays, business hours, staff hours/overrides,
  -- time off (buffered), busy blocks, overlap/capacity, and daily/weekly
  -- caps — the checks Phase 22 duplicated here, minus the drift.
  -- Location scope (20261215120000): resolved AFTER the replay and
  -- duplicate collapse above (a replay returns its booking even if
  -- the location has since changed), before the evaluator. An
  -- explicit location that is foreign, inactive, or conflicts with
  -- the staff/service assignment refuses with the same generic
  -- availability message as any other unavailable slot.
  SELECT r.location_id, r.ok INTO effective_location, location_ok
  FROM public.resolve_scheduling_location(
    _company_id, _service_id, target_staff, _location_id, NULL
  ) AS r;
  IF NOT location_ok THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT public.is_booking_slot_available_authoritative(
    _company_id, _service_id, target_staff, _scheduled_at, _party_size, NULL, effective_location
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
    _company_id, _service_id, _staff_id, _scheduled_at, _party_size, NULL, effective_location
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
    idempotency_key, confirm_deadline, location_id
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, _recurrence_index, _recurrence_parent_id,
    _idempotency_key, _confirm_deadline, effective_location
  );

  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at, 'location_id', effective_location);
END;
$function$;

DROP FUNCTION public.admit_booking_for_operator(uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text);
CREATE OR REPLACE FUNCTION public.admit_booking_for_operator(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _scheduled_at timestamptz,
  _customer_name text,
  _customer_email text,
  _customer_phone text,
  _notes text,
  _party_size integer,
  _question_answers jsonb,
  _operation_id uuid,
  _location_id uuid DEFAULT NULL,
  _blocklist_override boolean DEFAULT false,
  _blocklist_override_reason text DEFAULT NULL,
  _expected_staff_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid := auth.uid();
  company public.companies;
  service public.services;
  answers jsonb := coalesce(_question_answers, '{}'::jsonb);
  request_hash text;
  receipt jsonb;
  receipt_at timestamptz;
  result jsonb;
  admission_key text;
  operator_membership public.company_members;
  assigned_location uuid;
  requested_staff uuid := _staff_id;
  expected_team uuid[];
  resolved_team uuid[];
  resolved_location uuid;
  booking_location uuid;
  booking_status public.booking_status;
  booking_version integer;
  newly_created boolean;
  blocklist_match record;
  override_reason text := nullif(btrim(coalesce(_blocklist_override_reason, '')), '');
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO company FROM public.companies WHERE id = _company_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
  IF company.owner_id IS DISTINCT FROM actor THEN
    SELECT * INTO operator_membership FROM public.company_members
      WHERE company_id = _company_id AND user_id = actor FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    IF operator_membership.role::text = 'manager' THEN
      IF operator_membership.manager_scope NOT IN ('company', 'location')
         OR operator_membership.manager_scope IS NULL THEN
        RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
      END IF;
      IF operator_membership.manager_scope = 'location' THEN
        PERFORM 1 FROM public.locations
          WHERE id = operator_membership.manager_location_id AND company_id = _company_id AND is_active FOR SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
        assigned_location := operator_membership.manager_location_id;
      END IF;
      IF _staff_id IS NOT NULL THEN
      PERFORM 1 FROM public.staff_members
        WHERE id = _staff_id AND company_id = _company_id
          AND (assigned_location IS NULL OR location_id = assigned_location)
        FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
      END IF;
    ELSE
      IF operator_membership.role <> 'staff'
        OR public.has_permission(actor, 'bookings.create', _company_id) IS NOT TRUE THEN
        RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
      END IF;
      SELECT id INTO _staff_id FROM public.staff_members
        WHERE company_id = _company_id AND user_id = actor AND (requested_staff IS NULL OR id = requested_staff)
        ORDER BY id LIMIT 1 FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    END IF;
  END IF;

  IF assigned_location IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.services WHERE id = _service_id AND company_id = _company_id
      AND (location_id IS NULL OR location_id = assigned_location)
  ) THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;

  _customer_name := btrim(_customer_name);
  _customer_email := nullif(lower(btrim(_customer_email)), '');
  _customer_phone := nullif(btrim(_customer_phone), '');
  _notes := nullif(btrim(_notes), '');
  IF _operation_id IS NULL OR _service_id IS NULL
     OR _scheduled_at IS NULL OR NOT isfinite(_scheduled_at)
     OR _party_size IS NULL OR _party_size NOT BETWEEN 1 AND 500
     OR _customer_name IS NULL OR char_length(_customer_name) NOT BETWEEN 1 AND 200
     OR char_length(_customer_email) > 254 OR char_length(_customer_phone) > 80
     OR char_length(_notes) > 2000
     OR jsonb_typeof(answers) <> 'object' OR octet_length(answers::text) > 16384
     OR char_length(override_reason) > 500
     OR (coalesce(_blocklist_override, false) AND override_reason IS NULL) THEN
    RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
  END IF;

  expected_team := _expected_staff_ids;
  request_hash := encode(sha256(convert_to(jsonb_build_array(
    _service_id, requested_staff, extract(epoch from _scheduled_at), _party_size,
    _customer_name, _customer_email, _customer_phone, _notes, answers,
    _location_id, coalesce(_blocklist_override, false), override_reason
  )::text || coalesce(to_jsonb(expected_team)::text, ''), 'UTF8')), 'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:operator-booking:' || _company_id || ':' || actor || ':' || _operation_id, 0
  ));
  SELECT metadata, created_at INTO receipt, receipt_at
  FROM public.audit_log
  WHERE action = 'booking.operator_admission' AND actor_id = actor
    AND metadata->>'company_id' = _company_id::text
    AND metadata->>'operation_id' = _operation_id::text;
  IF FOUND THEN
    IF receipt_at < statement_timestamp() - interval '24 hours'
       OR receipt->>'request_hash' IS DISTINCT FROM request_hash THEN
      RAISE EXCEPTION 'operator_booking_operation_conflict' USING ERRCODE = 'PT409';
    END IF;
    IF assigned_location IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.bookings WHERE company_id = _company_id AND location_id = assigned_location
        AND id = (receipt#>>'{result,id}')::uuid
    ) THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    RETURN receipt->'result';
  END IF;

  SELECT * INTO service FROM public.services
    WHERE id = _service_id AND company_id = _company_id AND is_active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'operator_booking_service_unavailable' USING ERRCODE = '22023';
  END IF;
  IF assigned_location IS NOT NULL AND service.location_id IS NOT NULL
     AND service.location_id <> assigned_location THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;
  IF expected_team IS NOT NULL AND service.assignment_mode IS DISTINCT FROM 'collective' THEN
    RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
  END IF;

  IF coalesce(service.assignment_mode, 'single') = 'single' AND requested_staff IS NULL THEN
    RAISE EXCEPTION 'operator_booking_professional_selection_unavailable' USING ERRCODE = '22023';
  END IF;

  IF service.assignment_mode = 'collective' THEN
    resolved_team := service.assigned_staff_ids;
    IF coalesce(cardinality(resolved_team), 0) = 0 OR expected_team IS NULL
       OR NOT (resolved_team @> expected_team AND resolved_team <@ expected_team) THEN
      RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (
      SELECT 1 FROM unnest(resolved_team) member(id)
      LEFT JOIN public.staff_members p ON p.id = member.id AND p.company_id = _company_id
      WHERE p.id IS NULL
         OR (assigned_location IS NOT NULL AND p.location_id IS DISTINCT FROM assigned_location)
         OR (operator_membership.role = 'staff' AND p.id IS DISTINCT FROM _staff_id)
    ) THEN
      RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
    END IF;
    _staff_id := resolved_team[1];
  ELSE
    resolved_team := ARRAY[_staff_id];
  END IF;

  -- A3: explicit > manager's assigned location > staff > service > sole.
  IF _location_id IS NOT NULL THEN
    PERFORM 1 FROM public.locations
      WHERE id = _location_id AND company_id = _company_id AND is_active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023'; END IF;
    IF assigned_location IS NOT NULL AND _location_id <> assigned_location THEN
      RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
    END IF;
    IF service.location_id IS NOT NULL AND service.location_id <> _location_id AND EXISTS (
      SELECT 1 FROM public.locations l
      WHERE l.id = service.location_id AND l.company_id = _company_id AND l.is_active
    ) THEN
      RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
    END IF;
    resolved_location := _location_id;
  ELSE
    resolved_location := assigned_location;
    IF service.assignment_mode = 'collective' AND resolved_location IS NULL THEN
      SELECT r.location_id INTO resolved_location FROM public.resolve_scheduling_location(
        _company_id, _service_id, resolved_team, NULL, NULL
      ) AS r WHERE r.ok;
    END IF;
    IF resolved_location IS NULL THEN
      SELECT l.id INTO resolved_location
      FROM public.staff_members p
      JOIN public.locations l ON l.id = p.location_id
        AND l.company_id = _company_id AND l.is_active
      WHERE p.id = _staff_id AND p.company_id = _company_id;
    END IF;
    IF resolved_location IS NULL AND service.location_id IS NOT NULL THEN
      SELECT l.id INTO resolved_location FROM public.locations l
      WHERE l.id = service.location_id AND l.company_id = _company_id AND l.is_active;
    END IF;
    IF resolved_location IS NULL THEN
      SELECT CASE WHEN count(*) = 1 THEN min(l.id::text)::uuid END INTO resolved_location
      FROM public.locations l
      WHERE l.company_id = _company_id AND l.is_active;
      IF resolved_location IS NULL AND _staff_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.locations l
        WHERE l.company_id = _company_id AND l.is_active
      ) THEN
        RAISE EXCEPTION 'operator_booking_location_required' USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  -- Booking questions: stored key is canonical, legacy id accepted
  -- (same normalization as the public path).
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(service.booking_questions, '[]'::jsonb)) AS q
    CROSS JOIN LATERAL (
      SELECT answers->coalesce(q->>'key', q->>'id') AS answer
    ) AS chosen
    WHERE q->'required' = 'true'::jsonb
      AND (NOT (q ? 'visibleIf')
        OR answers->coalesce(q#>>'{visibleIf,key}', q#>>'{visibleIf,questionId}')
          = q#>'{visibleIf,equals}')
      AND (chosen.answer IS NULL OR chosen.answer = 'null'::jsonb
        OR (jsonb_typeof(chosen.answer) = 'string' AND chosen.answer#>>'{}' ~ '^[[:space:]]*$'))
  ) THEN
    RAISE EXCEPTION 'operator_booking_required_questions' USING ERRCODE = '22023';
  END IF;

  -- A2: blocklist check with explicit audited override.
  SELECT NULL::uuid AS id, NULL::text AS scope, NULL::text AS entry_type,
         NULL::text AS entry_value INTO blocklist_match;
  IF _customer_email IS NOT NULL THEN
    SELECT b.id, b.scope, b.entry_type, b.entry_value INTO blocklist_match
    FROM public.tenant_blocklists b
    WHERE (b.scope = 'global' OR (b.scope = 'org' AND b.tenant_id = _company_id))
      AND (
        (b.entry_type = 'email' AND lower(b.entry_value) = _customer_email)
        OR (b.entry_type = 'domain'
            AND lower(b.entry_value) = split_part(_customer_email, '@', 2))
      )
    ORDER BY (b.scope = 'org') DESC, (b.entry_type = 'email') DESC, b.created_at, b.id
    LIMIT 1;
    IF FOUND AND NOT coalesce(_blocklist_override, false) THEN
      RAISE EXCEPTION 'operator_booking_blocklisted' USING ERRCODE = 'P0001',
        DETAIL = jsonb_build_object(
          'scope', blocklist_match.scope,
          'entry_type', blocklist_match.entry_type,
          'entry_value', blocklist_match.entry_value
        )::text;
    END IF;
  END IF;

  IF NOT public.check_rate_limit(
    'booking.operator_create', 'rpc:' || _company_id::text || ':' || actor::text, 60, 3600
  ) THEN
    RAISE EXCEPTION 'operator_booking_rate_limited' USING ERRCODE = 'P0001';
  END IF;

  IF _staff_id IS NULL AND assigned_location IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(
      'que:quota:' || _company_id::text || ':' || to_char(now(), 'YYYY-MM'), 0
    ));
    SELECT public.booking_round_robin_staff(_company_id, array_agg(p.id)) INTO _staff_id
    FROM public.staff_members p WHERE p.company_id = _company_id AND p.is_active AND p.location_id = assigned_location
      AND (coalesce(cardinality(service.assigned_staff_ids), 0) = 0 OR p.id = ANY(service.assigned_staff_ids))
      AND public.is_offered_slot_authoritative(
        _company_id, _service_id, p.id, _scheduled_at, _party_size, NULL, resolved_location
      );
    IF _staff_id IS NULL THEN RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'P0001'; END IF;
    PERFORM 1 FROM public.staff_members
      WHERE id = _staff_id AND company_id = _company_id AND is_active AND location_id = assigned_location FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    resolved_team := ARRAY[_staff_id];
  END IF;

  -- A1: no confirm deadline; the booking is confirmed below in the same
  -- transaction, so it is never visible as pending and never auto-releases.
  admission_key := gen_random_uuid()::text;
  BEGIN
    -- Location scope (20261215120000): the resolved location is now
    -- an admission input, not only a stamp applied afterwards, so a
    -- slot offered for one location cannot be admitted for another.
    result := public.create_public_booking_serialized_internal(
      _company_id, _service_id, _staff_id, resolved_team, _scheduled_at,
      _customer_name, _customer_email, _customer_phone, _notes, _party_size, answers,
      NULL, admission_key, NULL, NULL, 0, resolved_location
    );
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM = 'location_required' THEN
      RAISE EXCEPTION 'operator_booking_location_required' USING ERRCODE = '22023';
    END IF;
    RAISE;
  WHEN raise_exception THEN
    IF SQLERRM IN ('slot_not_offered', 'That time is no longer available.') THEN
      RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
    END IF;
    RAISE;
  END;

  SELECT b.idempotency_key = admission_key, b.location_id, b.status, b.operation_version
  INTO newly_created, booking_location, booking_status, booking_version
  FROM public.bookings b WHERE b.company_id = _company_id AND b.id = (result->>'id')::uuid;

  IF newly_created THEN
    UPDATE public.bookings
    SET status = 'confirmed', confirm_deadline = NULL
    WHERE company_id = _company_id AND id = (result->>'id')::uuid
    RETURNING operation_version INTO booking_version;
    INSERT INTO public.booking_lifecycle_events (
      booking_id, company_id, actor_id, actor_kind, operation_id,
      previous_status, next_status, previous_version, next_version
    ) VALUES (
      (result->>'id')::uuid, _company_id, actor, 'operator',
      public.booking_lifecycle_event_operation_id((result->>'id')::uuid, booking_version),
      booking_status, 'confirmed'::public.booking_status,
      booking_version - 1, booking_version
    ) ON CONFLICT (operation_id) DO NOTHING;
  ELSIF (assigned_location IS NOT NULL AND booking_location IS DISTINCT FROM assigned_location)
     OR (_location_id IS NOT NULL AND booking_location IS DISTINCT FROM _location_id) THEN
    -- Dedup returned an existing booking outside the requested scope;
    -- never mutate it from this path.
    RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
  END IF;

  result := result || jsonb_build_object(
    'status', CASE WHEN newly_created THEN 'confirmed' ELSE booking_status::text END,
    'location_id', booking_location,
    'source', 'operator'
  );

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (actor, 'booking.operator_admission', 'booking', (result->>'id')::uuid,
    jsonb_build_object(
      'company_id', _company_id, 'operation_id', _operation_id,
      'request_hash', request_hash, 'result', result,
      'created', coalesce(newly_created, false),
      'source', 'operator',
      'status', result->>'status',
      'location_id', result->'location_id',
      'blocklist_override', CASE
        WHEN blocklist_match.id IS NOT NULL AND coalesce(_blocklist_override, false)
        THEN jsonb_build_object(
          'reason', override_reason,
          'matched_entry_id', blocklist_match.id,
          'scope', blocklist_match.scope,
          'entry_type', blocklist_match.entry_type,
          'entry_value', blocklist_match.entry_value
        )
        ELSE NULL
      END
    ));
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admit_booking_for_operator(uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text, uuid[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admit_booking_for_operator(uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text, uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_manager_booking_options(_company_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;

  RETURN jsonb_build_object(
    'available', (SELECT is_published FROM public.companies WHERE id = _company_id),
    'timezone', coalesce(scope.timezone, 'UTC'),
    'restrictedLocationId', CASE WHEN scope.scope = 'location' THEN scope.location_id END,
    'locations', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) ORDER BY l.name, l.id)
      FROM public.locations l
      WHERE l.company_id = _company_id AND l.is_active
        AND (scope.scope = 'company' OR l.id = scope.location_id)
    ), '[]'::jsonb),
    'professionals', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'display_name', p.display_name, 'location_id', p.location_id) ORDER BY p.display_name, p.id)
      FROM public.staff_members p
      WHERE p.company_id = _company_id AND p.is_active AND (scope.scope = 'company' OR p.location_id = scope.location_id)
    ), '[]'::jsonb),
    'services', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'assignmentMode', coalesce(s.assignment_mode, 'single'), 'locationId', s.location_id, 'assignedStaffIds', ARRAY(
          SELECT p.id FROM public.staff_members p
          WHERE p.company_id = _company_id AND p.is_active AND p.id = ANY(s.assigned_staff_ids)
            AND (scope.scope = 'company' OR p.location_id = scope.location_id)
          ORDER BY p.id
        ),
        'questions', coalesce(s.booking_questions, '[]'::jsonb),
        'maxPartySize', CASE WHEN s.allow_group THEN greatest(1, least(50, s.max_party_size, s.capacity)) ELSE 1 END
      ) ORDER BY s.name, s.id)
      FROM public.services s
      WHERE s.company_id = _company_id AND s.is_active
        AND (scope.scope = 'company' OR s.location_id IS NULL OR s.location_id = scope.location_id)
        AND (s.assignment_mode IS DISTINCT FROM 'collective' OR (
          coalesce(cardinality(s.assigned_staff_ids), 0) > 0 AND NOT EXISTS (
            SELECT 1 FROM unnest(s.assigned_staff_ids) member(id)
            LEFT JOIN public.staff_members p ON p.id = member.id AND p.company_id = _company_id
            WHERE p.id IS NULL OR NOT p.is_active OR (scope.scope = 'location' AND p.location_id IS DISTINCT FROM scope.location_id)
          )
        ))
        AND (cardinality(coalesce(s.assigned_staff_ids, '{}'::uuid[])) = 0 OR EXISTS (
          SELECT 1 FROM public.staff_members p
          WHERE p.company_id = _company_id AND p.is_active AND p.id = ANY(s.assigned_staff_ids)
            AND (scope.scope = 'company' OR p.location_id = scope.location_id)
        ))
    ), '[]'::jsonb)
  );
END;
$$;

-- Restrict writes at the Data API as well as in the Owner server functions.
ALTER POLICY "Members can insert location business hours" ON public.location_business_hours
  WITH CHECK (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()));
ALTER POLICY "Members can update location business hours" ON public.location_business_hours
  USING (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()));
ALTER POLICY "Members can delete location business hours" ON public.location_business_hours
  USING (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()));

ALTER POLICY "availability self manage" ON public.staff_availability
  USING (location_id IS NULL AND EXISTS (
    SELECT 1 FROM public.staff_members s WHERE s.id = staff_id AND s.user_id = auth.uid()
  ))
  WITH CHECK (location_id IS NULL AND EXISTS (
    SELECT 1 FROM public.staff_members s WHERE s.id = staff_id AND s.user_id = auth.uid()
  ));

CREATE FUNCTION public.check_location_staff_availability() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.location_id IS NULL THEN RETURN NEW; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.staff_members s JOIN public.locations l ON l.company_id = s.company_id
    WHERE s.id = NEW.staff_id AND l.id = NEW.location_id
  ) THEN
    RAISE EXCEPTION 'Choose a location from this workspace.' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:staff-hours:' || NEW.staff_id, 0));
  IF NEW.start_time >= NEW.end_time OR EXISTS (
    SELECT 1 FROM public.staff_availability a
    WHERE a.staff_id = NEW.staff_id AND a.location_id = NEW.location_id AND a.weekday = NEW.weekday
      AND a.id IS DISTINCT FROM NEW.id
      AND a.start_time < NEW.end_time AND a.end_time > NEW.start_time
  ) THEN
    RAISE EXCEPTION 'Location availability must end after it starts and must not overlap.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_location_staff_availability() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER check_location_staff_availability
BEFORE INSERT OR UPDATE ON public.staff_availability
FOR EACH ROW EXECUTE FUNCTION public.check_location_staff_availability();

-- Supabase may grant new public-schema functions directly to its Data
-- API roles. Revoking PUBLIC alone does not protect these helpers.
REVOKE ALL ON FUNCTION public.create_public_booking_serialized_internal(
  uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text,
  integer, jsonb, uuid, text, timestamptz, uuid, integer, uuid
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_offered_slot_authoritative(
  uuid, uuid, uuid, timestamptz, integer, uuid, uuid
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_offered_slot_authoritative(
  uuid, uuid, uuid, timestamptz, integer, uuid
) FROM PUBLIC, anon, authenticated, service_role;

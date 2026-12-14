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
  _operation_id uuid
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
  submitted_deadline timestamptz;
  admission_key text;
  operator_membership public.company_members;
  assigned_location uuid;
  booking_location uuid;
  newly_created boolean;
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
      IF operator_membership.manager_scope NOT IN ('company', 'location') OR operator_membership.manager_scope IS NULL THEN
        RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
      END IF;
      IF operator_membership.manager_scope = 'location' THEN
        PERFORM 1 FROM public.locations
          WHERE id = operator_membership.manager_location_id AND company_id = _company_id AND is_active FOR SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
        assigned_location := operator_membership.manager_location_id;
      END IF;
      PERFORM 1 FROM public.staff_members
        WHERE id = _staff_id AND company_id = _company_id
          AND (assigned_location IS NULL OR location_id = assigned_location)
        FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    ELSE
      IF operator_membership.role <> 'staff'
        OR public.has_permission(actor, 'bookings.create', _company_id) IS NOT TRUE THEN
        RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
      END IF;
      PERFORM 1 FROM public.staff_members
        WHERE company_id = _company_id AND user_id = actor AND id = _staff_id FOR SHARE;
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
  IF _operation_id IS NULL OR _service_id IS NULL OR _staff_id IS NULL
     OR _scheduled_at IS NULL OR NOT isfinite(_scheduled_at)
     OR _party_size IS NULL OR _party_size NOT BETWEEN 1 AND 500
     OR _customer_name IS NULL OR char_length(_customer_name) NOT BETWEEN 1 AND 200
     OR char_length(_customer_email) > 254 OR char_length(_customer_phone) > 80
     OR char_length(_notes) > 2000
     OR jsonb_typeof(answers) <> 'object' OR octet_length(answers::text) > 16384 THEN
    RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
  END IF;

  request_hash := encode(sha256(convert_to(jsonb_build_array(
    _service_id, _staff_id, extract(epoch from _scheduled_at), _party_size,
    _customer_name, _customer_email, _customer_phone, _notes, answers
  )::text, 'UTF8')), 'hex');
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
  IF assigned_location IS NOT NULL AND service.location_id IS NOT NULL AND service.location_id <> assigned_location THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;
  IF coalesce(service.assignment_mode, 'single') <> 'single' THEN
    RAISE EXCEPTION 'operator_booking_professional_selection_unavailable' USING ERRCODE = '22023';
  END IF;

  -- The dashboard and public form use id and visibleIf.questionId. Stored
  -- configuration from before that contract may still use key.
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(service.booking_questions, '[]'::jsonb)) AS q
    CROSS JOIN LATERAL (
      SELECT answers->coalesce(q->>'id', q->>'key') AS answer
    ) AS chosen
    WHERE q->'required' = 'true'::jsonb
      AND (NOT (q ? 'visibleIf')
        OR answers->coalesce(q#>>'{visibleIf,questionId}', q#>>'{visibleIf,key}')
          = q#>'{visibleIf,equals}')
      AND (chosen.answer IS NULL OR chosen.answer = 'null'::jsonb
        OR (jsonb_typeof(chosen.answer) = 'string' AND chosen.answer#>>'{}' ~ '^[[:space:]]*$'))
  ) THEN
    RAISE EXCEPTION 'operator_booking_required_questions' USING ERRCODE = '22023';
  END IF;

  submitted_deadline := greatest(
    _scheduled_at - make_interval(hours => CASE WHEN company.confirm_deadline_hours BETWEEN 1 AND 72
      THEN company.confirm_deadline_hours ELSE 24 END),
    statement_timestamp() + interval '60 minutes'
  );
  admission_key := gen_random_uuid()::text;
  BEGIN
    result := public.create_public_booking_serialized(
      _company_id, _service_id, _staff_id, ARRAY[_staff_id], _scheduled_at,
      _customer_name, _customer_email, _customer_phone, _notes, _party_size, answers,
      NULL, admission_key, submitted_deadline
    );
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM IN ('slot_not_offered', 'That time is no longer available.') THEN
      RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
    END IF;
    RAISE;
  END;

  SELECT b.idempotency_key = admission_key, b.location_id INTO newly_created, booking_location
  FROM public.bookings b WHERE b.company_id = _company_id AND b.id = (result->>'id')::uuid;
  IF assigned_location IS NOT NULL THEN
    IF newly_created THEN
      UPDATE public.bookings SET location_id = assigned_location
        WHERE company_id = _company_id AND id = (result->>'id')::uuid;
    ELSIF booking_location IS DISTINCT FROM assigned_location THEN
      RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
    END IF;
  END IF;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (actor, 'booking.operator_admission', 'booking', (result->>'id')::uuid,
    jsonb_build_object(
      'company_id', _company_id, 'operation_id', _operation_id,
      'request_hash', request_hash, 'result', result,
      'created', coalesce(newly_created, false),
      'location_id', assigned_location
    ));
  RETURN result;
END;
$$;

CREATE FUNCTION public.get_manager_booking_options(_company_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;

  RETURN jsonb_build_object(
    'available', (SELECT is_published FROM public.companies WHERE id = _company_id),
    'timezone', coalesce(scope.timezone, 'UTC'),
    'professionals', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'display_name', p.display_name) ORDER BY p.display_name, p.id)
      FROM public.staff_members p
      WHERE p.company_id = _company_id AND (scope.scope = 'company' OR p.location_id = scope.location_id)
    ), '[]'::jsonb),
    'services', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'assignedStaffIds', ARRAY(
          SELECT p.id FROM public.staff_members p
          WHERE p.company_id = _company_id AND p.id = ANY(s.assigned_staff_ids)
            AND (scope.scope = 'company' OR p.location_id = scope.location_id)
          ORDER BY p.id
        ),
        'questions', coalesce(s.booking_questions, '[]'::jsonb),
        'maxPartySize', CASE WHEN s.allow_group THEN greatest(1, least(50, s.max_party_size, s.capacity)) ELSE 1 END
      ) ORDER BY s.name, s.id)
      FROM public.services s
      WHERE s.company_id = _company_id AND s.is_active AND coalesce(s.assignment_mode, 'single') = 'single'
        AND (scope.scope = 'company' OR s.location_id IS NULL OR s.location_id = scope.location_id)
        AND (cardinality(coalesce(s.assigned_staff_ids, '{}'::uuid[])) = 0 OR EXISTS (
          SELECT 1 FROM public.staff_members p
          WHERE p.company_id = _company_id AND p.id = ANY(s.assigned_staff_ids)
            AND (scope.scope = 'company' OR p.location_id = scope.location_id)
        ))
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_manager_booking_options(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_manager_booking_options(uuid) TO authenticated;

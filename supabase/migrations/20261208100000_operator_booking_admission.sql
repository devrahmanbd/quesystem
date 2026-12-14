-- An operator has an authenticated identity and a scoped professional.
-- Slot, quota, service assignment and concurrency decisions stay in the
-- same transaction path used by public booking admission.
CREATE FUNCTION public.admit_booking_for_operator(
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
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO company FROM public.companies WHERE id = _company_id FOR SHARE;
  IF NOT FOUND OR (
    company.owner_id IS DISTINCT FROM actor
    AND (
      public.has_permission(actor, 'bookings.create', _company_id) IS NOT TRUE
      OR NOT EXISTS (
        SELECT 1 FROM public.company_members m
        JOIN public.staff_members st
          ON st.company_id = m.company_id AND st.user_id = m.user_id
        WHERE m.company_id = _company_id AND m.user_id = actor AND m.role = 'staff'
          AND st.id = _staff_id
      )
    )
  ) THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;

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
    RETURN receipt->'result';
  END IF;

  SELECT * INTO service FROM public.services
    WHERE id = _service_id AND company_id = _company_id AND is_active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'operator_booking_service_unavailable' USING ERRCODE = '22023';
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

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (actor, 'booking.operator_admission', 'booking', (result->>'id')::uuid,
    jsonb_build_object(
      'company_id', _company_id, 'operation_id', _operation_id,
      'request_hash', request_hash, 'result', result,
      'created', EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.company_id = _company_id AND b.id = (result->>'id')::uuid
          AND b.idempotency_key = admission_key
      )
    ));
  RETURN result;
END;
$$;

CREATE UNIQUE INDEX audit_operator_booking_receipt
  ON public.audit_log (actor_id, (metadata->>'company_id'), (metadata->>'operation_id'))
  WHERE action = 'booking.operator_admission';

REVOKE ALL ON FUNCTION public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid
) TO authenticated;

-- PR #48 owner decisions A/A/A (2026-12-11):
--  A1 operator bookings are born confirmed (operator attests agreement;
--     reminder/info only if a channel exists; no auto-release;
--     audit actor + source 'operator').
--  A2 blocklist is checked in the operator path; a match is surfaced and
--     admission requires an explicit override with reason, audited with
--     actor, reason and matched entry. Never silent.
--  A3 location_id is stamped at admission: explicit operator choice >
--     staff member's location > service's location > sole company
--     location. Unresolved multi-location operator bookings must choose;
--     public booking derives the same way (trigger below) and may remain
--     NULL, visible to company-scope managers only. Existing NULL rows
--     are backfilled where the company has exactly one location.
-- Additive; not applied to production by this change.
--
-- WS12: admit_booking_for_operator stays the single protected definer
-- boundary (authenticated only, actor/company/scope re-derived in SQL).
-- It now calls create_public_booking_serialized_internal directly --
-- the same serialized admission core public booking uses -- instead of
-- the public wrapper, whose abuse check would silently reject a
-- blocklisted email with a generic error and rate-cap the operator at
-- public limits. Blocklist + an operator rate cap are enforced here.

-- ─── A3 (public path): derive location at insert when not stamped ─────────
CREATE OR REPLACE FUNCTION public.stamp_booking_location()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  derived uuid;
BEGIN
  IF NEW.location_id IS NOT NULL THEN RETURN NEW; END IF;
  SELECT l.id INTO derived
  FROM public.staff_members p
  JOIN public.locations l ON l.id = p.location_id
    AND l.company_id = NEW.company_id AND l.is_active
  WHERE p.id = NEW.staff_id AND p.company_id = NEW.company_id;
  IF derived IS NULL THEN
    SELECT l.id INTO derived
    FROM public.services s
    JOIN public.locations l ON l.id = s.location_id
      AND l.company_id = NEW.company_id AND l.is_active
    WHERE s.id = NEW.service_id AND s.company_id = NEW.company_id;
  END IF;
  IF derived IS NULL THEN
    SELECT CASE WHEN count(*) = 1 THEN min(l.id::text)::uuid END INTO derived
    FROM public.locations l
    WHERE l.company_id = NEW.company_id AND l.is_active;
  END IF;
  NEW.location_id := derived;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.stamp_booking_location() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS bookings_stamp_location ON public.bookings;
CREATE TRIGGER bookings_stamp_location
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.stamp_booking_location();

-- Backfill: single-location companies only; multi-location NULL rows stay
-- owner/company-scope visible for triage.
UPDATE public.bookings b
SET location_id = sole.id
FROM (
  SELECT company_id, min(id::text)::uuid AS id
  FROM public.locations GROUP BY company_id HAVING count(*) = 1
) sole
WHERE b.company_id = sole.company_id AND b.location_id IS NULL;

-- ─── A1+A2+A3: operator admission ───────────────────────────────────────────
DROP FUNCTION IF EXISTS public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid
);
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
  _operation_id uuid,
  _location_id uuid DEFAULT NULL,
  _blocklist_override boolean DEFAULT false,
  _blocklist_override_reason text DEFAULT NULL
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
     OR jsonb_typeof(answers) <> 'object' OR octet_length(answers::text) > 16384
     OR char_length(override_reason) > 500
     OR (coalesce(_blocklist_override, false) AND override_reason IS NULL) THEN
    RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
  END IF;

  request_hash := encode(sha256(convert_to(jsonb_build_array(
    _service_id, _staff_id, extract(epoch from _scheduled_at), _party_size,
    _customer_name, _customer_email, _customer_phone, _notes, answers,
    _location_id, coalesce(_blocklist_override, false), override_reason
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
  IF assigned_location IS NOT NULL AND service.location_id IS NOT NULL
     AND service.location_id <> assigned_location THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;
  IF coalesce(service.assignment_mode, 'single') <> 'single' THEN
    RAISE EXCEPTION 'operator_booking_professional_selection_unavailable' USING ERRCODE = '22023';
  END IF;

  -- A3: explicit > manager's assigned location > staff > service > sole.
  IF _location_id IS NOT NULL THEN
    PERFORM 1 FROM public.locations
      WHERE id = _location_id AND company_id = _company_id AND is_active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023'; END IF;
    IF assigned_location IS NOT NULL AND _location_id <> assigned_location THEN
      RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
    END IF;
    IF service.location_id IS NOT NULL AND service.location_id <> _location_id THEN
      RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
    END IF;
    resolved_location := _location_id;
  ELSE
    resolved_location := assigned_location;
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
      IF resolved_location IS NULL AND EXISTS (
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

  -- A1: no confirm deadline; the booking is confirmed below in the same
  -- transaction, so it is never visible as pending and never auto-releases.
  admission_key := gen_random_uuid()::text;
  BEGIN
    result := public.create_public_booking_serialized_internal(
      _company_id, _service_id, _staff_id, ARRAY[_staff_id], _scheduled_at,
      _customer_name, _customer_email, _customer_phone, _notes, _party_size, answers,
      NULL, admission_key, NULL
    );
  EXCEPTION WHEN raise_exception THEN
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
    SET status = 'confirmed', confirm_deadline = NULL, location_id = resolved_location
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
    'location_id', CASE WHEN newly_created THEN resolved_location ELSE booking_location END,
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
REVOKE ALL ON FUNCTION public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text
) TO authenticated;

-- Manager booking options gain the locations the operator may choose
-- (company scope: all active; location scope: only the assigned one).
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
    'locations', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) ORDER BY l.name, l.id)
      FROM public.locations l
      WHERE l.company_id = _company_id AND l.is_active
        AND (scope.scope = 'company' OR l.id = scope.location_id)
    ), '[]'::jsonb),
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

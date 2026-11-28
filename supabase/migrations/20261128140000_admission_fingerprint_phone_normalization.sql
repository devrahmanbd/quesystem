-- WS20 (2026-11-28): D-1 -- the idempotency-replay phone comparison now
-- normalizes '' to NULL, matching storage and the TS fingerprint.
--
-- DEFECT (docs/fault-precedence.md CONFLICT C-4 / defect D-1): bookings
-- store customer_phone via NULLIF(_customer_phone, ''), so a stored phone
-- is never ''. The replay comparison in
-- create_public_booking_serialized_internal compared the stored value
-- against the RAW argument:
--     existing.customer_phone IS DISTINCT FROM _customer_phone
-- A retry whose phone representation differed ('' vs NULL in either
-- direction -- including a byte-identical '' retry, whose stored value
-- is NULL) therefore raised 22023 "Idempotency key already used for a
-- different booking." instead of replaying, whenever the TS lookup
-- missed (the raced-retry case). The TS side already normalizes
-- (normalizeFingerprintPhone in src/lib/booking.functions.ts).
--
-- FIX: exactly one line -- the comparison now reads
--     existing.customer_phone IS DISTINCT FROM NULLIF(_customer_phone, '')
-- NULL is not a wildcard: a real-phone retry against a NULL original
-- (and vice versa) still raises the 22023 mismatch (proof D1-D / D1-E).
--
-- GOVERNING BODY: the function is re-created from its current governing
-- definition -- migration 20261127120000 (DST-A strict offered-set
-- admission) -- verified against the live catalogs of staging and
-- production on 2026-11-28 (pg_get_functiondef md5
-- f654a2b1dbb5811ab61d7c4ab27379cf, identical on both). The diff against
-- that definition is the single comparison line above; the replay
-- short-circuit still precedes the DST-A offered-set check, which is
-- unchanged, as is every other behavior. CREATE OR REPLACE preserves
-- the function's ACL (PUBLIC execute revoked in 20261127120000).
--
-- WHY THIS NUMBER: slot 20261125070000 was reserved for this fix on
-- 2026-11-26, before 20261127120000 redefined the function. A file at
-- 20261125070000 would sort BEFORE the governing definition in chain
-- order and be overwritten by it on a fresh build; its prepared body
-- (cut from 20261125050000) would have stripped the DST-A check if
-- applied to a live database. The fix therefore lands at the chain head
-- as 20261128140000 carrying the governing body; the reservation is
-- recorded as superseded here and in docs/fault-precedence.md (C-4).
--
-- Proof: tests/security/d1-fingerprint.local.sql (cases D1-A..D1-E),
-- runner scripts/run-d1-fingerprint-disposable.sh.

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal(_company_id uuid, _service_id uuid, _staff_id uuid, _assigned_staff_ids uuid[], _scheduled_at timestamp with time zone, _customer_name text, _customer_email text, _customer_phone text, _notes text, _party_size integer, _question_answers jsonb DEFAULT '{}'::jsonb, _customer_account_id uuid DEFAULT NULL::uuid, _idempotency_key text DEFAULT NULL::text, _confirm_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone, _recurrence_parent_id uuid DEFAULT NULL::uuid, _recurrence_index integer DEFAULT 0)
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
         OR existing.customer_phone IS DISTINCT FROM NULLIF(_customer_phone, '') THEN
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
$function$;


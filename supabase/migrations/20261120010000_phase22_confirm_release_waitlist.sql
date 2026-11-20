-- Phase 2.2: two-step confirm + auto-release + waitlist backfill.
--
-- Design (see 2.2 discovery report + adapter contracts):
--   * NO booking_status enum change. The "hold" is a pending booking plus
--     a confirm_deadline column; expiry releases through the versioned
--     release RPC below (service_role only, no actor, same as the
--     token-cancel pattern — the capture trigger still records the
--     booking_cancelled intent).
--   * Booking creation idempotency: bookings.idempotency_key (partial
--     unique index per company) + a replay check UNDER the admission
--     advisory lock inside create_public_booking_serialized, so a retry
--     replays the original booking instead of erroring on overlap with
--     itself (1.2 proved the error).
--   * Confirmation is link-based: confirm_booking_by_management_token
--     (token pattern, mirrors cancel_by_management_token).
--   * Waitlist reuses public.waitlist: an offer is status 'notified'
--     (the existing enum value, so the workflows cron — which only
--     notifies status='waiting' — cannot double-offer) plus
--     offer_expires_at + offered_booking_id. Expired offers return to
--     'waiting'; a decline opts the entry out ('cancelled').
--   * Reminders carry the new 2.2 waves (confirm_request, confirm_nudge,
--     release_notice, waitlist_offer), a payload jsonb for action links,
--     and provider_message_id for the Twilio SID (delivery measured).
--   * D2 defaults live per company (NULL = default): confirm_deadline_hours
--     (24) and waitlist_hold_minutes (15).

-- 1. Bookings: idempotency key + confirm deadline.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS confirm_deadline timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS bookings_company_idempotency_key_idx
  ON public.bookings (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS bookings_confirm_deadline_idx
  ON public.bookings (confirm_deadline)
  WHERE status = 'pending' AND confirm_deadline IS NOT NULL;

-- 2. Companies: per-company D2 overrides (NULL = default).
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS confirm_deadline_hours integer
    CHECK (confirm_deadline_hours IS NULL OR (confirm_deadline_hours BETWEEN 1 AND 72)),
  ADD COLUMN IF NOT EXISTS waitlist_hold_minutes integer
    CHECK (waitlist_hold_minutes IS NULL OR (waitlist_hold_minutes BETWEEN 5 AND 120));

-- 3. Waitlist: live-offer fields (offer = status 'notified' + live expiry).
ALTER TABLE public.waitlist
  ADD COLUMN IF NOT EXISTS offer_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS offered_booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS waitlist_offer_expiry_idx
  ON public.waitlist (offer_expires_at)
  WHERE status = 'notified' AND offer_expires_at IS NOT NULL;

-- 4. Reminders: 2.2 waves, action-link payload, provider message id.
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS provider_message_id text;

ALTER TABLE public.reminders DROP CONSTRAINT IF EXISTS reminders_wave_key_check;
ALTER TABLE public.reminders ADD CONSTRAINT reminders_wave_key_check CHECK (
  wave_key IN (
    'day_before', 'two_hours', 'booking_created',
    'confirm_request', 'confirm_nudge', 'release_notice', 'waitlist_offer'
  )
);

-- 5. Admission RPC: same body as 20260814090000_core_booking_admission,
--    plus an idempotency replay check under the lock and the two new
--    columns. The signature changes, so the old 12-arg function must be
--    dropped first — CREATE OR REPLACE cannot change a signature.
DROP FUNCTION IF EXISTS public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid);

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized(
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
  _confirm_deadline timestamptz DEFAULT NULL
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
  scheduled_local_date date;
  slot_end timestamptz;
  overlap_party integer;
  booking_id uuid := gen_random_uuid();
  target_staff uuid[];
  target_count integer;
  daily_count integer;
  weekly_count integer;
  existing record;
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

  -- A company/month lock serializes plan quota admission across all staff.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:quota:' || _company_id::text || ':' || to_char(_scheduled_at, 'YYYY-MM'), 0
  ));
  -- A service/event lock or staff/day lock serializes capacity checks that can race.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:slot:' || _company_id::text || ':' || _staff_id::text || ':' || _scheduled_at::date::text, 0
  ));

  -- 2.2 idempotency: a retry carrying the same key replays the original
  -- booking instead of failing on overlap with itself. Checked under the
  -- advisory locks, so two concurrent identical requests serialize and
  -- the second returns the first one's booking. A cancelled original does
  -- not replay — the client is re-booking. The replay is keyed to the
  -- service + scheduled instant, NOT the staff member: round-robin
  -- assignment picks staff server-side, so a retry may legitimately
  -- resolve to a different primary staff member. A key reused for a
  -- different service or time is a client error and raises.
  IF _idempotency_key IS NOT NULL THEN
    SELECT b.id, b.scheduled_at, b.service_id
    INTO existing
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.idempotency_key = _idempotency_key
      AND b.status <> 'cancelled';
    IF existing.id IS NOT NULL THEN
      IF existing.service_id <> _service_id OR existing.scheduled_at <> _scheduled_at THEN
        RAISE EXCEPTION 'Idempotency key already used for a different booking.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at);
    END IF;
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
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes,
         COALESCE(booking_window_days, 60) AS booking_window_days,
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

  target_staff := ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(_assigned_staff_ids, ARRAY[_staff_id]::uuid[])) AS value);
  IF NOT (_staff_id = ANY(target_staff)) THEN
    target_staff := array_append(target_staff, _staff_id);
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;

  -- Lock selected staff rows so availability edits cannot interleave with admission.
  PERFORM 1 FROM public.staff_members sm WHERE sm.id = ANY(target_staff) FOR SHARE;

  scheduled_local_date := (_scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date;
  IF EXISTS (
    SELECT 1 FROM public.company_holidays h
    WHERE h.company_id = _company_id AND h.holiday_date = scheduled_local_date
  ) THEN
    RAISE EXCEPTION 'That date is closed.' USING ERRCODE = 'P0001';
  END IF;

  slot_end := _scheduled_at + make_interval(mins => CASE
    WHEN s.is_event AND s.event_end_at IS NOT NULL THEN GREATEST(5, round(extract(epoch FROM (s.event_end_at - _scheduled_at)) / 60)::integer)
    ELSE s.duration_minutes
  END);

  IF EXISTS (
    SELECT 1 FROM public.staff_time_off t
    WHERE t.staff_id = ANY(target_staff)
      AND t.starts_at < slot_end
      AND t.ends_at > _scheduled_at
  ) THEN
    RAISE EXCEPTION 'Staff unavailable at that time.' USING ERRCODE = 'P0001';
  END IF;

  -- Collective services require every selected team member to be free. Event and
  -- standard services otherwise use the aggregate party-capacity rule.
  IF s.assignment_mode = 'collective' AND cardinality(target_staff) > 1 THEN
    IF EXISTS (
      SELECT 1
      FROM public.bookings b
      LEFT JOIN public.services bs ON bs.id = b.service_id
      WHERE b.company_id = _company_id
        AND b.staff_id = ANY(target_staff)
        AND b.status NOT IN ('cancelled', 'no_show')
        AND _scheduled_at - make_interval(mins => s.buffer_before_min)
              < b.scheduled_at + make_interval(mins => COALESCE(bs.duration_minutes, 30) + COALESCE(bs.buffer_after_min, 0))
        AND slot_end + make_interval(mins => s.buffer_after_min)
              > b.scheduled_at - make_interval(mins => COALESCE(bs.buffer_before_min, 0))
    ) THEN
      RAISE EXCEPTION 'One or more team members are not available at that time.' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0)
    INTO overlap_party
    FROM public.bookings b
    LEFT JOIN public.services bs ON bs.id = b.service_id
    WHERE b.company_id = _company_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND ((s.is_event AND b.service_id = _service_id) OR (
        NOT s.is_event AND b.staff_id = _staff_id
        AND _scheduled_at - make_interval(mins => s.buffer_before_min)
              < b.scheduled_at + make_interval(mins => COALESCE(bs.duration_minutes, 30) + COALESCE(bs.buffer_after_min, 0))
        AND slot_end + make_interval(mins => s.buffer_after_min)
              > b.scheduled_at - make_interval(mins => COALESCE(bs.buffer_before_min, 0))
      ));
    IF overlap_party + _party_size > s.capacity THEN
      RAISE EXCEPTION '%', CASE WHEN s.is_event THEN 'This event is sold out.' ELSE 'That slot is already full.' END USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF s.daily_booking_cap > 0 THEN
    SELECT count(*) INTO daily_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND (b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = scheduled_local_date;
    IF daily_count >= s.daily_booking_cap THEN
      RAISE EXCEPTION 'Daily booking limit reached for this service.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF s.weekly_booking_cap > 0 THEN
    SELECT count(*) INTO weekly_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND date_trunc('week', b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))
          = date_trunc('week', _scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'));
    IF weekly_count >= s.weekly_booking_cap THEN
      RAISE EXCEPTION 'Weekly booking limit reached for this service.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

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
      AND b.created_at >= date_trunc('month', now());
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, company_id, service_id, staff_id, assigned_staff_ids, question_answers,
    customer_name, customer_email, customer_phone, notes, scheduled_at,
    party_size, status, customer_account_id, recurrence_index,
    idempotency_key, confirm_deadline
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, 0,
    _idempotency_key, _confirm_deadline
  );

  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at);
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz) TO anon, authenticated, service_role;

-- 5b. Replay lookup for the public booking boundary: the server function
--    must spot a retry BEFORE its own overlap pre-check (which is what
--    makes retries error today — the first booking overlaps with itself).
--    Possession of the key authorizes the lookup, as with a management
--    token; the RPC returns only the booking's id, time, and service.
CREATE OR REPLACE FUNCTION public.find_booking_by_idempotency_key(
  _company_id uuid,
  _idempotency_key text
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'scheduled_at', b.scheduled_at,
    'service_id', b.service_id
  )
  FROM public.bookings b
  WHERE b.company_id = _company_id
    AND b.idempotency_key = _idempotency_key
    AND b.status <> 'cancelled'
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.find_booking_by_idempotency_key(uuid, text) TO anon, authenticated, service_role;

-- 6. Confirm by management token (link-based confirmation, D4). Mirrors
--    cancel_booking_by_management_token: token pattern, no auth context,
--    direct status update (the normalize trigger bumps operation_version;
--    the capture trigger records nothing for a confirm, as there is no
--    'booking_confirmed' lifecycle kind). Idempotent: confirming an
--    already-confirmed booking replays ok.
CREATE OR REPLACE FUNCTION public.confirm_booking_by_management_token(_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-confirm:' || _token::text, 0));
  SELECT bk.id, bk.status, bk.confirm_deadline
  INTO b
  FROM public.bookings bk
  WHERE bk.management_token = _token;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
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
  WHERE id = b.id;

  RETURN jsonb_build_object('ok', true, 'already_confirmed', false, 'booking_id', b.id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_booking_by_management_token(uuid) TO anon, authenticated;

-- 7. Booking lookup by token now also returns the confirm deadline, so the
--    manage-booking page can show it. Same signature: CREATE OR REPLACE works.
CREATE OR REPLACE FUNCTION public.booking_by_management_token(_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'scheduled_at', b.scheduled_at,
    'status', b.status,
    'customer_name', b.customer_name,
    'customer_email', b.customer_email,
    'party_size', b.party_size,
    'notes', b.notes,
    'company_id', b.company_id,
    'service_id', b.service_id,
    'staff_id', b.staff_id,
    'confirm_deadline', b.confirm_deadline,
    'service', jsonb_build_object(
      'name', s.name,
      'duration_minutes', s.duration_minutes,
      'cancellation_window_hours', s.cancellation_window_hours,
      'min_notice_minutes', s.min_notice_minutes,
      'booking_window_days', s.booking_window_days,
      'is_event', s.is_event
    ),
    'staff', jsonb_build_object('display_name', st.display_name),
    'company', jsonb_build_object('name', c.name, 'slug', c.slug, 'timezone', c.timezone)
  )
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  LEFT JOIN public.staff_members st ON st.id = b.staff_id
  JOIN public.companies c ON c.id = b.company_id
  WHERE b.management_token = _token
  LIMIT 1;
$$;

-- 8. System release of an unconfirmed booking (2.2 sweep). service_role
--    only: no auth user exists in the sweep, so this cannot use the
--    operator RPCs (they require auth.uid() + membership) and must not
--    use the customer-token cancel (it enforces the cancellation window
--    and can charge a late fee — the wrong semantics for a deadline
--    release). Fail-closed: wrong status, no deadline, or deadline not
--    yet passed all raise. Idempotent: an already-cancelled booking
--    replays ok with released=false. The capture trigger records the
--    booking_cancelled intent, as for any cancellation.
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
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-release:' || _booking_id::text, 0));
  SELECT bk.id, bk.status, bk.confirm_deadline
  INTO b
  FROM public.bookings bk
  WHERE bk.id = _booking_id
  FOR UPDATE;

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
  WHERE id = b.id;

  RETURN jsonb_build_object('ok', true, 'released', true, 'booking_id', b.id);
END;
$$;

REVOKE ALL ON FUNCTION public.release_unconfirmed_booking(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_unconfirmed_booking(uuid, text) TO service_role;

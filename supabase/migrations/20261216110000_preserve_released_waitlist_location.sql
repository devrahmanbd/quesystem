-- Offer the released booking's recorded branch through the existing evaluator.
-- Legacy bookings with no location keep the existing location derivation.
CREATE FUNCTION public.released_waitlist_slot_is_offered(
  _company_id uuid, _service_id uuid, _staff_id uuid, _start timestamptz,
  _party_size integer, _location_id uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_offered_slot_authoritative(
    _company_id, _service_id, _staff_id, _start, GREATEST(COALESCE(_party_size, 1), 1),
    NULL, _location_id
  );
$$;
REVOKE ALL ON FUNCTION public.released_waitlist_slot_is_offered(uuid, uuid, uuid, timestamptz, integer, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.offer_waitlist_slot(
  _entry_id uuid,
  _booking_id uuid,
  _company_id uuid,
  _channel text,
  _recipient_phone text,
  _recipient_email text,
  _provider text,
  _idempotency_key text,
  _payload jsonb,
  _expires_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e record;
  b record;
  slot_epoch bigint;
BEGIN
  -- The claim: the entry must still be waiting. FOR UPDATE serializes
  -- concurrent claims on the same entry; a loser sees offered=false.
  SELECT w.id, w.company_id, w.service_id, w.staff_id,
         w.status, w.preferred_from, w.preferred_to, w.party_size
  INTO e
  FROM public.waitlist w
  WHERE w.id = _entry_id
  FOR UPDATE;

  IF e.id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'entry_not_found');
  END IF;
  IF e.company_id <> _company_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'company_mismatch');
  END IF;
  IF e.status <> 'waiting' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_waiting');
  END IF;

  SELECT bk.id, bk.company_id, bk.service_id, bk.staff_id,
         bk.scheduled_at, bk.status, bk.location_id
  INTO b
  FROM public.bookings bk
  WHERE bk.id = _booking_id
  FOR SHARE;

  IF b.id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'booking_not_found');
  END IF;
  IF b.company_id <> _company_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'company_mismatch');
  END IF;
  IF b.status <> 'cancelled' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'booking_not_cancelled');
  END IF;

  -- The entry must match the freed slot (service, staff, preferred window).
  IF e.service_id <> b.service_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'service_mismatch');
  END IF;
  IF e.staff_id IS NOT NULL AND b.staff_id IS NOT NULL AND e.staff_id <> b.staff_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'staff_mismatch');
  END IF;
  IF e.preferred_from IS NOT NULL AND b.scheduled_at < e.preferred_from THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'outside_window');
  END IF;
  IF e.preferred_to IS NOT NULL AND b.scheduled_at > e.preferred_to THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'outside_window');
  END IF;

  -- Serialize offers for one slot: two concurrent offers for the same
  -- service/staff/instant (even from two different freed bookings) run
  -- one after the other, so the live-offer check below cannot race.
  slot_epoch := extract(epoch FROM b.scheduled_at)::bigint;
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:waitlist-slot:' || _company_id::text || '|' || b.service_id::text
      || '|' || b.staff_id::text || '|' || slot_epoch::text, 0
  ));

  -- Live-offer check per SLOT, not per freed booking: any live offer for
  -- the same company/service/staff/instant blocks a second one.
  IF EXISTS (
    SELECT 1
    FROM public.waitlist w
    JOIN public.bookings ob ON ob.id = w.offered_booking_id
    WHERE w.status = 'notified'
      AND w.offer_expires_at > now()
      AND ob.company_id = _company_id
      AND ob.service_id = b.service_id
      AND ob.staff_id = b.staff_id
      AND ob.scheduled_at = b.scheduled_at
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_already_offered');
  END IF;

  -- The slot must still be free at the exact instant: a direct rebooking
  -- after the sweep's slot check must not leave a doomed offer behind.
  -- (Full capacity is still enforced by admission at accept time.)
  IF EXISTS (
    SELECT 1
    FROM public.bookings live
    WHERE live.company_id = _company_id
      AND live.service_id = b.service_id
      AND live.staff_id = b.staff_id
      AND live.scheduled_at = b.scheduled_at
      AND live.status NOT IN ('cancelled', 'no_show')
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_taken');
  END IF;

  IF NOT public.released_waitlist_slot_is_offered(
    _company_id, b.service_id, b.staff_id, b.scheduled_at, e.party_size, b.location_id
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_unavailable');
  END IF;

  -- One transaction: flip the entry AND queue its notification. A plain
  -- INSERT (no ON CONFLICT) means an idempotency-key collision aborts
  -- the whole offer — the entry stays `waiting` and the sweep retries
  -- next pass — instead of leaving a live-but-silent offer behind.
  UPDATE public.waitlist
  SET status = 'notified',
      notified_at = now(),
      offer_expires_at = _expires_at,
      offered_booking_id = _booking_id
  WHERE id = _entry_id;

  INSERT INTO public.reminders (
    company_id, booking_id, recipient_role,
    recipient_phone_e164, recipient_email, recipient_staff_id,
    channel, wave_key, scheduled_at, status, error, provider,
    idempotency_key, payload
  ) VALUES (
    _company_id, _booking_id, 'customer',
    NULLIF(_recipient_phone, ''), NULLIF(_recipient_email, ''), NULL,
    _channel, 'waitlist_offer', now(), 'pending', NULL, COALESCE(_provider, 'none'),
    _idempotency_key, COALESCE(_payload, '{}'::jsonb)
  );

  UPDATE public.released_slots
  SET status = 'offered',
      offered_waitlist_entry_id = _entry_id,
      offered_at = now()
  WHERE booking_id = _booking_id AND status = 'open';

  RETURN jsonb_build_object('offered', true, 'reason', NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.manual_waitlist_offer_core(
  _booking_id uuid,
  _entry_id uuid,
  _operation_id uuid,
  _actor uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  e record;
  slot record;
  bk record;
  co record;
  replay jsonb;
  expires_at timestamptz;
  hold_minutes integer;
  channel text;
  provider text;
  twilio_sid text;
  slot_epoch bigint;
  reminder_id uuid;
  outcome jsonb;
BEGIN
  IF _actor IS NULL OR _entry_id IS NULL OR _operation_id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:recovery-operation:' || _operation_id::text, 0));

  replay := public.recovery_operation_replay(
    _operation_id, _actor, 'waitlist_offer_sent', NULL, _entry_id, _booking_id);
  IF replay IS NOT NULL THEN
    IF replay ->> 'reason' = 'operation_conflict' THEN
      RETURN jsonb_build_object('offered', false, 'reason', 'operation_conflict');
    END IF;
    RETURN replay;
  END IF;

  SELECT w.* INTO e FROM public.waitlist w WHERE w.id = _entry_id FOR UPDATE;
  IF NOT FOUND OR NOT public.recovery_actor_is_owner(e.company_id, _actor) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;
  IF e.status <> 'waiting' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_waiting');
  END IF;

  IF _booking_id IS NULL THEN
    SELECT rs.* INTO slot
    FROM public.released_slots rs
    JOIN public.bookings b ON b.id = rs.booking_id AND b.company_id = rs.company_id
    WHERE rs.company_id = e.company_id
      AND rs.service_id = e.service_id
      AND rs.status = 'open'
      AND rs.scheduled_at > now()
      AND (e.staff_id IS NULL OR rs.staff_id = e.staff_id)
      AND (e.preferred_from IS NULL OR rs.scheduled_at >= e.preferred_from)
      AND (e.preferred_to IS NULL OR rs.scheduled_at <= e.preferred_to)
      AND b.status = 'cancelled'
      AND public.released_waitlist_slot_is_offered(rs.company_id, rs.service_id, rs.staff_id,
        rs.scheduled_at, e.party_size, b.location_id)
    ORDER BY rs.scheduled_at ASC, rs.released_at ASC
    LIMIT 1;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('offered', false, 'reason', 'no_open_slot');
    END IF;
    _booking_id := slot.booking_id;
  END IF;

  -- Match sweep ordering: entry, booking, slot advisory lock, release row.
  -- The booking supplies the stable lock key. Re-read the released row
  -- after waiting, since the competing sweep may have claimed it.
  SELECT b.id, b.company_id, b.status, b.location_id, b.service_id, b.staff_id, b.scheduled_at INTO bk
  FROM public.bookings b WHERE b.id = _booking_id FOR SHARE;
  IF NOT FOUND OR bk.company_id <> e.company_id OR bk.status <> 'cancelled'
     OR bk.service_id IS NULL OR bk.staff_id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_not_open');
  END IF;

  slot_epoch := extract(epoch FROM bk.scheduled_at)::bigint;
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:waitlist-slot:' || e.company_id::text || '|' || bk.service_id::text
      || '|' || bk.staff_id::text || '|' || slot_epoch::text, 0));

  SELECT rs.* INTO slot
  FROM public.released_slots rs
  WHERE rs.booking_id = _booking_id
  FOR UPDATE;
  IF NOT FOUND OR slot.company_id <> e.company_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;
  IF slot.status <> 'open' OR slot.scheduled_at <= clock_timestamp()
     OR slot.service_id IS DISTINCT FROM bk.service_id
     OR slot.staff_id IS DISTINCT FROM bk.staff_id
     OR slot.scheduled_at IS DISTINCT FROM bk.scheduled_at THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_not_open');
  END IF;
  IF slot.service_id <> e.service_id
     OR (e.staff_id IS NOT NULL AND slot.staff_id <> e.staff_id)
     OR (e.preferred_from IS NOT NULL AND slot.scheduled_at < e.preferred_from)
     OR (e.preferred_to IS NOT NULL AND slot.scheduled_at > e.preferred_to)
  THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'entry_does_not_match_slot');
  END IF;

  -- One live offer per slot, exactly as the sweep's atomic claim.
  IF EXISTS (
    SELECT 1
    FROM public.waitlist w
    JOIN public.bookings ob ON ob.id = w.offered_booking_id
    WHERE w.status = 'notified'
      AND w.offer_expires_at > now()
      AND ob.company_id = e.company_id
      AND ob.service_id = slot.service_id
      AND ob.staff_id = slot.staff_id
      AND ob.scheduled_at = slot.scheduled_at
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_already_offered');
  END IF;

  SELECT c.id, c.timezone, c.notify_sms_enabled, c.reminder_sms_enabled,
         c.notify_email_enabled, c.waitlist_hold_minutes
  INTO co
  FROM public.companies c WHERE c.id = e.company_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;

  IF NOT public.released_waitlist_slot_is_offered(
    e.company_id, slot.service_id, slot.staff_id, slot.scheduled_at, e.party_size, bk.location_id
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_unavailable');
  END IF;

  hold_minutes := CASE
    WHEN co.waitlist_hold_minutes BETWEEN 5 AND 120 THEN co.waitlist_hold_minutes
    ELSE 15
  END;
  expires_at := now() + make_interval(mins => hold_minutes);

  -- Channel derivation mirrors pickChannel in confirm-release.server.ts:
  -- SMS only with a configured Twilio gateway, company SMS switches on,
  -- and a phone; else email when enabled; else in-app record only.
  SELECT cs.twilio_account_sid INTO twilio_sid
  FROM public.company_secrets cs WHERE cs.company_id = e.company_id;
  IF COALESCE(co.notify_sms_enabled, false)
     AND COALESCE(co.reminder_sms_enabled, false)
     AND NULLIF(btrim(COALESCE(twilio_sid, '')), '') IS NOT NULL
     AND NULLIF(btrim(COALESCE(e.customer_phone, '')), '') IS NOT NULL
  THEN
    channel := 'sms';
    provider := 'twilio';
  ELSIF COALESCE(co.notify_email_enabled, false)
     AND NULLIF(btrim(COALESCE(e.customer_email, '')), '') IS NOT NULL
  THEN
    channel := 'email';
    provider := 'smtp';
  ELSE
    channel := 'in_app';
    provider := 'que';
  END IF;

  IF e.notify_token IS NULL OR btrim(e.notify_token) = '' THEN
    UPDATE public.waitlist
    SET notify_token = replace(gen_random_uuid()::text, '-', '')
    WHERE id = e.id;
  END IF;

  UPDATE public.waitlist
  SET status = 'notified',
      notified_at = now(),
      offer_expires_at = expires_at,
      offered_booking_id = _booking_id
  WHERE id = e.id;

  -- Queued, never claimed sent. Plain INSERT: an idempotency collision
  -- aborts the whole offer instead of leaving a live-but-silent offer.
  INSERT INTO public.reminders (
    company_id, booking_id, recipient_role,
    recipient_phone_e164, recipient_email, recipient_staff_id,
    channel, wave_key, scheduled_at, status, error, provider,
    idempotency_key, payload
  ) VALUES (
    e.company_id, _booking_id, 'customer',
    NULLIF(e.customer_phone, ''), NULLIF(e.customer_email, ''), NULL,
    channel, 'waitlist_offer', now(), 'pending', NULL, provider,
    _booking_id::text || '|customer|' || channel || '|waitlist_offer|entry:'
      || e.id::text || ':'
      || to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    jsonb_build_object(
      'customer_name', e.customer_name,
      'waitlist_entry_id', e.id,
      'manual', true
    )
  )
  RETURNING id INTO reminder_id;

  UPDATE public.released_slots
  SET status = 'offered',
      offered_waitlist_entry_id = e.id,
      offered_at = now()
  WHERE booking_id = _booking_id AND status = 'open';

  outcome := jsonb_build_object(
    'offered', true,
    'reason', NULL,
    'entry_id', e.id,
    'booking_id', _booking_id,
    'offer_expires_at', expires_at,
    'channel', channel,
    'notification_status', 'pending',
    'reminder_id', reminder_id,
    'replayed', false
  );

  INSERT INTO public.recovery_action_events (
    company_id, actor_id, operation_id, action,
    waitlist_entry_id, released_slot_booking_id,
    previous_status, next_status, detail
  ) VALUES (
    e.company_id, _actor, _operation_id, 'waitlist_offer_sent',
    e.id, _booking_id, 'waiting', 'notified', outcome
  );

  RETURN outcome;
END;
$$;

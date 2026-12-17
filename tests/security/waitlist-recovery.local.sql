-- Waitlist / slot-recovery evidence (migration 20261125051000). The runner
-- executes this against a disposable Docker database and the transaction
-- rolls back every seed row.
--
-- Coverage (2026-11-25, waitlist-recovery):
--   F1  capture trigger records every cancellation as a released slot
--       (future + staffed only; past / staff-less cancellations are not
--       recorded; a re-cancel is a no-op); the backfill is proven by the
--       runner script, not here (it needs a pre-migration row).
--   F2  offer RPC is atomic: the entry flip and the reminder row commit
--       together; a reminder-key collision aborts the whole offer and
--       the entry stays `waiting`.
--   F5  the atomic claim refuses a non-waiting entry; the per-slot
--       advisory lock serializes concurrent offers (proven by the
--       sequential slot_already_offered case + the lock call in the
--       function body).
--   F8  two cancelled bookings for one slot yield one live offer.
--   F11 the waitlist status CHECK no longer contains 'expired'; an
--       'expired' insert is refused.
--   Audit note: the `booking_cancelled` capture claim is VERIFIED here —
--       the pre-existing governed-communication-intents trigger
--       (20260827140000) records a `booking_cancelled` intent on any
--       status -> cancelled transition, including a system release.
BEGIN;
SET LOCAL statement_timeout = '20s';

DO $$
DECLARE
  company_a uuid := '71000000-0000-0000-0000-000000000001';
  owner_a uuid := '72000000-0000-0000-0000-000000000001';
  staff_a uuid := '73000000-0000-0000-0000-000000000001';
  service_a uuid := '74000000-0000-0000-0000-000000000001';
  slot1 timestamptz := (date_trunc('day', now() AT TIME ZONE 'America/Toronto') + interval '7 days 10 hours') AT TIME ZONE 'America/Toronto';
  entry_a uuid := '76000000-0000-0000-0000-000000000001';
  entry_b uuid := '76000000-0000-0000-0000-000000000002';
  entry_c uuid := '76000000-0000-0000-0000-000000000003';
  booking_1 uuid := '75000000-0000-0000-0000-000000000001';
  booking_2 uuid := '75000000-0000-0000-0000-000000000002';
  booking_3 uuid := '75000000-0000-0000-0000-000000000003';
  booking_live uuid := '75000000-0000-0000-0000-000000000004';
  booking_past uuid := '75000000-0000-0000-0000-000000000005';
  result jsonb;
  key_a text := 'wltest-b1|customer|sms|waitlist_offer|entry:76000000-0000-0000-0000-000000000001';
BEGIN
  -- Objects exist (F1/F2/F11).
  IF to_regclass('public.released_slots') IS NULL THEN
    RAISE EXCEPTION 'released_slots table missing';
  END IF;
  IF to_regprocedure('public.offer_waitlist_slot(uuid,uuid,uuid,text,text,text,text,text,jsonb,timestamp with time zone)') IS NULL THEN
    RAISE EXCEPTION 'offer_waitlist_slot RPC missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'bookings_capture_released_slot') THEN
    RAISE EXCEPTION 'bookings_capture_released_slot trigger missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'waitlist_status_check'
      AND pg_get_constraintdef(oid) LIKE '%expired%'
  ) THEN
    RAISE EXCEPTION 'waitlist CHECK still contains expired';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.released_slots'::regclass) THEN
    RAISE EXCEPTION 'released_slots RLS is off';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_privileges
    WHERE table_name = 'released_slots' AND grantee = 'service_role'
      AND privilege_type = 'INSERT'
  ) THEN
    RAISE EXCEPTION 'service_role cannot write released_slots';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (owner_a, 'authenticated', 'authenticated', 'wl-owner-a@example.invalid', '{}', '{}', now(), now());

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES (company_a, owner_a, 'wl-recovery-a', 'WL recovery tenant A', 'America/Toronto', true);

  INSERT INTO public.staff_members (id, company_id, display_name)
  VALUES (staff_a, company_a, 'WL staff A');

  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode
  ) VALUES (service_a, company_a, 'WL service A', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single');

  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  SELECT staff_a, weekday, '09:00', '17:00' FROM generate_series(0, 6) weekday;

  INSERT INTO public.waitlist (id, company_id, service_id, staff_id, customer_name, customer_email, customer_phone, notify_token, status)
  VALUES
    (entry_a, company_a, service_a, NULL, 'Walt A', 'walt-a@example.invalid', '+12125550135', 'wltesttoken00000000000000000001', 'waiting'),
    (entry_b, company_a, service_a, NULL, 'Walt B', 'walt-b@example.invalid', '+12125550136', 'wltesttoken00000000000000000002', 'waiting'),
    (entry_c, company_a, service_a, NULL, 'Walt C', 'walt-c@example.invalid', '+12125550137', 'wltesttoken00000000000000000003', 'waiting');

  -- F11: 'expired' is refused by the CHECK.
  BEGIN
    INSERT INTO public.waitlist (company_id, service_id, customer_name, customer_email, notify_token, status)
    VALUES (company_a, service_a, 'X', 'x@example.invalid', 'wltesttoken-expired', 'expired');
    RAISE EXCEPTION 'waitlist CHECK still accepts expired';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- F1: cancel a future staffed booking -> a released slot is recorded,
  -- and the pre-existing capture trigger records a booking_cancelled
  -- intent for the same transition (audit note verified).
  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email, customer_phone)
  VALUES (booking_1, company_a, service_a, staff_a, slot1, 'pending', 'Ria', 'ria@example.invalid', '+12125550134');
  IF EXISTS (SELECT 1 FROM public.released_slots WHERE booking_id = booking_1) THEN
    RAISE EXCEPTION 'pending booking produced a released slot';
  END IF;
  UPDATE public.bookings
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'Confirmation deadline passed', updated_at = now()
  WHERE id = booking_1;
  IF NOT EXISTS (
    SELECT 1 FROM public.released_slots
    WHERE booking_id = booking_1 AND status = 'open'
      AND service_id = service_a AND staff_id = staff_a AND scheduled_at = slot1
      AND cancel_reason = 'Confirmation deadline passed'
  ) THEN
    RAISE EXCEPTION 'capture trigger did not record the released slot';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_communication_intents
    WHERE booking_id = booking_1 AND lifecycle_kind = 'booking_cancelled'
  ) THEN
    RAISE EXCEPTION 'capture trigger did not record a booking_cancelled intent';
  END IF;

  -- F1: a re-cancel records nothing new (ON CONFLICT DO NOTHING).
  UPDATE public.bookings SET updated_at = now() WHERE id = booking_1;
  IF (SELECT count(*) FROM public.released_slots WHERE booking_id = booking_1) <> 1 THEN
    RAISE EXCEPTION 're-cancel duplicated the released slot';
  END IF;

  -- F1: a past slot and a staff-less booking are not recorded.
  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES (booking_past, company_a, service_a, staff_a, now() - interval '1 day', 'pending', 'Pat', 'pat@example.invalid');
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = booking_past;
  IF EXISTS (SELECT 1 FROM public.released_slots WHERE booking_id = booking_past) THEN
    RAISE EXCEPTION 'past slot was recorded as releasable';
  END IF;
  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES ('75000000-0000-0000-0000-000000000006', company_a, service_a, NULL, slot1, 'pending', 'Nia', 'nia@example.invalid');
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), updated_at = now()
  WHERE id = '75000000-0000-0000-0000-000000000006';
  IF EXISTS (SELECT 1 FROM public.released_slots WHERE booking_id = '75000000-0000-0000-0000-000000000006') THEN
    RAISE EXCEPTION 'staff-less booking was recorded as releasable';
  END IF;

  -- F2/F5: the atomic offer — entry flip + reminder row + slot offered,
  -- in one transaction.
  result := public.offer_waitlist_slot(
    entry_a, booking_1, company_a, 'sms', '+12125550135', 'walt-a@example.invalid',
    'twilio', key_a, '{"accept_url": "https://example.invalid/waitlist/x", "waitlist_entry_id": "76000000-0000-0000-0000-000000000001"}'::jsonb,
    now() + interval '15 minutes'
  );
  IF NOT (result->>'offered')::boolean THEN
    RAISE EXCEPTION 'offer RPC refused a valid offer: %', result;
  END IF;
  IF (SELECT status FROM public.waitlist WHERE id = entry_a) <> 'notified' THEN
    RAISE EXCEPTION 'offer RPC did not flip the entry';
  END IF;
  IF (SELECT offered_booking_id FROM public.waitlist WHERE id = entry_a) <> booking_1 THEN
    RAISE EXCEPTION 'offer RPC did not set offered_booking_id';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.reminders
    WHERE booking_id = booking_1 AND wave_key = 'waitlist_offer'
      AND idempotency_key = key_a AND status = 'pending'
      AND recipient_phone_e164 = '+12125550135'
  ) THEN
    RAISE EXCEPTION 'offer RPC did not queue the reminder row';
  END IF;
  IF (SELECT status FROM public.released_slots WHERE booking_id = booking_1) <> 'offered' THEN
    RAISE EXCEPTION 'offer RPC did not mark the released slot offered';
  END IF;

  -- F5: the same entry cannot be claimed twice.
  result := public.offer_waitlist_slot(
    entry_a, booking_1, company_a, 'sms', '+12125550135', 'walt-a@example.invalid',
    'twilio', 'wltest-b1-second-key', '{}'::jsonb, now() + interval '15 minutes'
  );
  IF (result->>'offered')::boolean OR (result->>'reason') <> 'not_waiting' THEN
    RAISE EXCEPTION 'offer RPC re-claimed a notified entry: %', result;
  END IF;
  IF (SELECT count(*) FROM public.reminders WHERE wave_key = 'waitlist_offer' AND booking_id = booking_1) <> 1 THEN
    RAISE EXCEPTION 're-claim queued a second reminder row';
  END IF;

  -- F8: a second cancelled booking for the SAME slot cannot be offered
  -- while the first offer is live — even though its booking id differs.
  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES (booking_2, company_a, service_a, staff_a, slot1, 'pending', 'Ria2', 'ria2@example.invalid');
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'Confirmation deadline passed', updated_at = now() WHERE id = booking_2;
  result := public.offer_waitlist_slot(
    entry_b, booking_2, company_a, 'sms', '+12125550136', 'walt-b@example.invalid',
    'twilio', 'wltest-b2-key', '{}'::jsonb, now() + interval '15 minutes'
  );
  IF (result->>'offered')::boolean OR (result->>'reason') <> 'slot_already_offered' THEN
    RAISE EXCEPTION 'second offer for the same slot was not refused: %', result;
  END IF;
  IF (SELECT status FROM public.waitlist WHERE id = entry_b) <> 'waiting' THEN
    RAISE EXCEPTION 'refused second offer flipped the entry';
  END IF;

  -- F2: a reminder-key collision aborts the WHOLE offer — the entry
  -- stays `waiting` and no partial state lands.
  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES (booking_3, company_a, service_a, staff_a, slot1 + interval '2 hours', 'pending', 'Ria3', 'ria3@example.invalid');
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'Confirmation deadline passed', updated_at = now() WHERE id = booking_3;
  INSERT INTO public.reminders (company_id, booking_id, recipient_role, channel, wave_key, scheduled_at, status, provider, idempotency_key, payload)
  VALUES (company_a, booking_3, 'customer', 'sms', 'waitlist_offer', now(), 'pending', 'twilio', 'wltest-collide-key', '{}'::jsonb);
  BEGIN
    PERFORM public.offer_waitlist_slot(
      entry_c, booking_3, company_a, 'sms', '+12125550137', 'walt-c@example.invalid',
      'twilio', 'wltest-collide-key', '{}'::jsonb, now() + interval '15 minutes'
    );
    RAISE EXCEPTION 'offer RPC did not raise on idempotency-key collision';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  IF (SELECT status FROM public.waitlist WHERE id = entry_c) <> 'waiting' THEN
    RAISE EXCEPTION 'key collision flipped the entry';
  END IF;
  IF (SELECT status FROM public.released_slots WHERE booking_id = booking_3) <> 'open' THEN
    RAISE EXCEPTION 'key collision marked the released slot offered';
  END IF;

  -- The RPC's slot-taken check: a live booking at the instant refuses
  -- the offer even though the freed booking is still cancelled.
  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES (booking_live, company_a, service_a, staff_a, slot1 + interval '2 hours', 'confirmed', 'Liv', 'liv@example.invalid');
  result := public.offer_waitlist_slot(
    entry_c, booking_3, company_a, 'sms', '+12125550137', 'walt-c@example.invalid',
    'twilio', 'wltest-b3-clean-key', '{}'::jsonb, now() + interval '15 minutes'
  );
  IF (result->>'offered')::boolean OR (result->>'reason') <> 'slot_taken' THEN
    RAISE EXCEPTION 'offer for a rebooked slot was not refused: %', result;
  END IF;

  RAISE NOTICE 'waitlist-recovery.local.sql: all assertions passed';
END;
$$;
ROLLBACK;

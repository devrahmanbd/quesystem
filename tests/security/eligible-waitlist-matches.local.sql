-- Eligible-matches contract evidence (migration 20261219120000).
-- Runner: scripts/run-eligible-waitlist-disposable.sh (throwaway
-- supabase/postgres container, full migration chain, loopback only).
-- Transaction rolls back every seed row.
--
-- Coverage:
--   EW-1 eligible set for a released slot is exactly the entries the
--        offer RPC would accept (service+staff+window+party+
--        authoritative availability); staff/window/party/service/
--        status/company mismatches are excluded.
--   EW-2 board waiting_count equals the eligible dropdown length.
--   EW-3 member-owner (company_members role='owner', not
--        companies.owner_id) sees the same candidates; staff and
--        other-tenant owner see none.
--   EW-4 waitlist RLS lets the member-owner read rows (column grants
--        still hide contact/token); staff reads none.
--   EW-5 dedupe unique index rejects a repeat live join.
--   EW-6 an eligible entry offered by the member-owner succeeds.
BEGIN;
SET LOCAL statement_timeout = '30s';

DO $$
DECLARE
  company_a uuid := '91000000-0000-0000-0000-000000000001';
  company_b uuid := '91000000-0000-0000-0000-000000000002';
  owner_a uuid := '92000000-0000-0000-0000-000000000001';
  member_owner_a uuid := '92000000-0000-0000-0000-000000000002';
  staff_user_a uuid := '92000000-0000-0000-0000-000000000003';
  owner_b uuid := '92000000-0000-0000-0000-000000000004';
  staff_a uuid := '93000000-0000-0000-0000-000000000001';
  staff_a2 uuid := '93000000-0000-0000-0000-000000000002';
  staff_b uuid := '93000000-0000-0000-0000-000000000003';
  service_a uuid := '94000000-0000-0000-0000-000000000001';
  service_a2 uuid := '94000000-0000-0000-0000-000000000002';
  service_b uuid := '94000000-0000-0000-0000-000000000003';
  slot1 timestamptz := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    + interval '7 days' + interval '10 hours';
  booking_1 uuid := '95000000-0000-0000-0000-000000000001';
  e_ok_any uuid := '96000000-0000-0000-0000-000000000001';
  e_ok_staff uuid := '96000000-0000-0000-0000-000000000002';
  e_bad_staff uuid := '96000000-0000-0000-0000-000000000003';
  e_bad_window uuid := '96000000-0000-0000-0000-000000000004';
  e_bad_party uuid := '96000000-0000-0000-0000-000000000005';
  e_bad_service uuid := '96000000-0000-0000-0000-000000000006';
  e_notified uuid := '96000000-0000-0000-0000-000000000007';
  e_other_company uuid := '96000000-0000-0000-0000-000000000008';
  eligible_ids uuid[];
  board_count bigint;
  visible integer;
  result jsonb;
BEGIN
  IF to_regprocedure('public.list_eligible_waitlist_entries_for_recovery(uuid)') IS NULL THEN
    RAISE EXCEPTION 'EW eligible RPC missing';
  END IF;
  IF has_function_privilege('anon',
       'public.list_eligible_waitlist_entries_for_recovery(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated',
       'public.list_eligible_waitlist_entries_for_recovery(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'EW eligible RPC grants wrong';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (owner_a, 'authenticated', 'authenticated', 'ew-owner-a@example.invalid', '{}', '{}', now(), now()),
    (member_owner_a, 'authenticated', 'authenticated', 'ew-member-owner-a@example.invalid', '{}', '{}', now(), now()),
    (staff_user_a, 'authenticated', 'authenticated', 'ew-staff-a@example.invalid', '{}', '{}', now(), now()),
    (owner_b, 'authenticated', 'authenticated', 'ew-owner-b@example.invalid', '{}', '{}', now(), now());
  INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
  SELECT id, id, now(), now() FROM auth.users WHERE email LIKE 'ew-%@example.invalid';

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES
    (company_a, owner_a, 'ew-eligible-a', 'EW tenant A', 'UTC', true),
    (company_b, owner_b, 'ew-eligible-b', 'EW tenant B', 'UTC', true);
  INSERT INTO public.company_members (company_id, user_id, role, manager_scope)
  VALUES
    (company_a, member_owner_a, 'owner', NULL),
    (company_a, staff_user_a, 'staff', NULL);
  INSERT INTO public.staff_members (id, company_id, display_name, user_id)
  VALUES
    (staff_a, company_a, 'EW staff A', staff_user_a),
    (staff_a2, company_a, 'EW staff A2', NULL),
    (staff_b, company_b, 'EW staff B', NULL);
  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode, assigned_staff_ids
  ) VALUES
    (service_a, company_a, 'EW service A', 30, 0, 0, 2, true, 4, 0, 1000, true, 'single', ARRAY[staff_a, staff_a2]),
    (service_a2, company_a, 'EW service A2', 30, 0, 0, 2, true, 4, 0, 1000, true, 'single', ARRAY[staff_a]),
    (service_b, company_b, 'EW service B', 30, 0, 0, 2, true, 4, 0, 1000, true, 'single', ARRAY[staff_b]);
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  SELECT staff_a, d, time '08:00', time '20:00' FROM generate_series(0, 6) AS d;

  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES (booking_1, company_a, service_a, staff_a, slot1, 'pending', 'Ria', 'ria@example.invalid');
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), updated_at = now()
  WHERE id = booking_1;
  IF (SELECT count(*) FROM public.released_slots
      WHERE booking_id = booking_1 AND status = 'open') <> 1 THEN
    RAISE EXCEPTION 'fixture released slot not captured open';
  END IF;

  INSERT INTO public.waitlist
    (id, company_id, service_id, staff_id, customer_name, customer_email, party_size,
     preferred_from, preferred_to, status, created_at)
  VALUES
    (e_ok_any, company_a, service_a, NULL, 'Ok Any', 'ok-any@example.invalid', 1,
     slot1 - interval '1 day', slot1 + interval '1 day', 'waiting', now() - interval '8 minutes'),
    (e_ok_staff, company_a, service_a, staff_a, 'Ok Staff', 'ok-staff@example.invalid', 2,
     NULL, NULL, 'waiting', now() - interval '7 minutes'),
    (e_bad_staff, company_a, service_a, staff_a2, 'Bad Staff', 'bad-staff@example.invalid', 1,
     NULL, NULL, 'waiting', now() - interval '6 minutes'),
    (e_bad_window, company_a, service_a, NULL, 'Bad Window', 'bad-window@example.invalid', 1,
     slot1 + interval '2 days', slot1 + interval '3 days', 'waiting', now() - interval '5 minutes'),
    (e_bad_party, company_a, service_a, NULL, 'Bad Party', 'bad-party@example.invalid', 3,
     NULL, NULL, 'waiting', now() - interval '4 minutes'),
    (e_bad_service, company_a, service_a2, NULL, 'Bad Service', 'bad-service@example.invalid', 1,
     NULL, NULL, 'waiting', now() - interval '3 minutes'),
    (e_notified, company_a, service_a, NULL, 'Notified', 'notified@example.invalid', 1,
     NULL, NULL, 'notified', now() - interval '2 minutes'),
    (e_other_company, company_b, service_b, NULL, 'Other Co', 'other-co@example.invalid', 1,
     NULL, NULL, 'waiting', now() - interval '1 minute');

  -- EW-5: repeat live join (same company/service/staff/email/window) rejected.
  BEGIN
    INSERT INTO public.waitlist
      (company_id, service_id, staff_id, customer_name, customer_email, party_size,
       preferred_from, preferred_to, status)
    VALUES (company_a, service_a, NULL, 'Ok Any Again', 'OK-ANY@example.invalid', 1,
     slot1 - interval '1 day', slot1 + interval '1 day', 'waiting');
    RAISE EXCEPTION 'EW-5 duplicate live join was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL; -- expected
  END;

  -- EW-1/EW-2 as the companies.owner_id owner.
  PERFORM set_config('request.jwt.claim.sub', owner_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', owner_a, 'session_id', owner_a)::text, true);
  SELECT array_agg(entry_id ORDER BY created_at) INTO eligible_ids
  FROM public.list_eligible_waitlist_entries_for_recovery(booking_1);
  IF eligible_ids IS DISTINCT FROM ARRAY[e_ok_any, e_ok_staff] THEN
    RAISE EXCEPTION 'EW-1 eligible set wrong: %', eligible_ids;
  END IF;
  SELECT waiting_count INTO board_count
  FROM public.list_released_slots_for_recovery() WHERE booking_id = booking_1;
  IF board_count IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'EW-2 board waiting_count % <> eligible 2', board_count;
  END IF;

  -- EW-3: member-owner sees the same candidates and count.
  PERFORM set_config('request.jwt.claim.sub', member_owner_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', member_owner_a, 'session_id', member_owner_a)::text, true);
  SELECT array_agg(entry_id ORDER BY created_at) INTO eligible_ids
  FROM public.list_eligible_waitlist_entries_for_recovery(booking_1);
  IF eligible_ids IS DISTINCT FROM ARRAY[e_ok_any, e_ok_staff] THEN
    RAISE EXCEPTION 'EW-3 member-owner eligible set wrong: %', eligible_ids;
  END IF;
  SELECT waiting_count INTO board_count
  FROM public.list_released_slots_for_recovery() WHERE booking_id = booking_1;
  IF board_count IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'EW-3 member-owner board count % <> 2', board_count;
  END IF;

  -- EW-3: staff and other-tenant owner see none.
  PERFORM set_config('request.jwt.claim.sub', staff_user_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', staff_user_a, 'session_id', staff_user_a)::text, true);
  IF EXISTS (SELECT 1 FROM public.list_eligible_waitlist_entries_for_recovery(booking_1)) THEN
    RAISE EXCEPTION 'EW-3 staff saw eligible entries';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_b::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', owner_b, 'session_id', owner_b)::text, true);
  IF EXISTS (SELECT 1 FROM public.list_eligible_waitlist_entries_for_recovery(booking_1)) THEN
    RAISE EXCEPTION 'EW-3 other-tenant owner saw eligible entries';
  END IF;

  -- EW-4: RLS row visibility under the authenticated role.
  PERFORM set_config('request.jwt.claim.sub', member_owner_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', member_owner_a, 'session_id', member_owner_a)::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO visible FROM public.waitlist WHERE company_id = company_a;
  RESET ROLE;
  IF visible < 2 THEN
    RAISE EXCEPTION 'EW-4 member-owner RLS visible rows % < 2', visible;
  END IF;
  PERFORM set_config('request.jwt.claim.sub', staff_user_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', staff_user_a, 'session_id', staff_user_a)::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO visible FROM public.waitlist WHERE company_id = company_a;
  RESET ROLE;
  IF visible <> 0 THEN
    RAISE EXCEPTION 'EW-4 staff RLS visible rows % <> 0', visible;
  END IF;

  -- EW-6: member-owner offers an eligible entry; it succeeds.
  PERFORM set_config('request.jwt.claim.sub', member_owner_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', member_owner_a, 'session_id', member_owner_a)::text, true);
  result := public.offer_released_slot_to_waitlist_for_operator(
    booking_1, e_ok_any, '98000000-0000-0000-0000-000000000001');
  IF NOT (result->>'offered')::boolean THEN
    RAISE EXCEPTION 'EW-6 member-owner offer of eligible entry failed: %', result;
  END IF;

  RAISE NOTICE 'EW_OK eligible=2 board_count=2 member_owner=visible staff=denied dedupe=rejected offer=ok';
END $$;

ROLLBACK;

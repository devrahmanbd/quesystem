-- Manual recovery / waitlist-offer evidence (migration 20261215160000).
-- Runner: scripts/run-manual-recovery-disposable.sh (throwaway
-- supabase/postgres container, full migration chain, loopback only).
-- Transaction rolls back every seed row.
--
-- Coverage:
--   MR-1 staff, manager, and other-tenant owner are denied inside the RPC
--        (indistinguishable not_available; no state change, no audit row).
--   MR-2 owner offer succeeds: entry notified, expiry = hold minutes,
--        token minted server-side, reminder queued pending (never sent),
--        payload carries no accept_url/token/contact, recipient derived,
--        released slot offered, append-only audit row without PII.
--   MR-3 operation replay is idempotent; operation reuse for a different
--        target conflicts; a second offer for the same slot is refused.
--   MR-4 entry-only offer derives the oldest matching open slot.
--   MR-5 expiry semantics: after the sweep-style requeue, a re-offer gets
--        a fresh expiry (custom hold) and its own reminder row.
--   MR-6 task start/complete/dismiss with audit; invalid transition and
--        staff denial; replay.
--   MR-7 board read is owner-scoped with recorded notification state.
--   MR-8 grants: helpers executable by nobody client-side; commands
--        authenticated-only; audit ledger rejects UPDATE/DELETE.
BEGIN;
SET LOCAL statement_timeout = '30s';

DO $$
DECLARE
  company_a uuid := '81000000-0000-0000-0000-000000000001';
  company_b uuid := '81000000-0000-0000-0000-000000000002';
  owner_a uuid := '82000000-0000-0000-0000-000000000001';
  staff_user_a uuid := '82000000-0000-0000-0000-000000000002';
  manager_a uuid := '82000000-0000-0000-0000-000000000003';
  owner_b uuid := '82000000-0000-0000-0000-000000000004';
  staff_a uuid := '83000000-0000-0000-0000-000000000001';
  staff_b uuid := '83000000-0000-0000-0000-000000000002';
  service_a uuid := '84000000-0000-0000-0000-000000000001';
  service_b uuid := '84000000-0000-0000-0000-000000000002';
  slot1 timestamptz := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    + interval '7 days' + interval '10 hours';
  slot2 timestamptz := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    + interval '8 days' + interval '10 hours';
  booking_1 uuid := '85000000-0000-0000-0000-000000000001';
  booking_2 uuid := '85000000-0000-0000-0000-000000000002';
  entry_1 uuid := '86000000-0000-0000-0000-000000000001';
  entry_2 uuid := '86000000-0000-0000-0000-000000000002';
  task_1 uuid := '87000000-0000-0000-0000-000000000001';
  task_2 uuid := '87000000-0000-0000-0000-000000000002';
  op_offer uuid := '88000000-0000-0000-0000-000000000001';
  branch_a uuid := gen_random_uuid();
  branch_b uuid := gen_random_uuid();
  result jsonb;
  expiry timestamptz;
BEGIN
  -- Objects + grants (MR-8, checked first so a missing migration fails fast).
  IF to_regclass('public.recovery_action_events') IS NULL THEN
    RAISE EXCEPTION 'MR-8 recovery_action_events missing';
  END IF;
  IF has_function_privilege('authenticated',
       'public.manual_waitlist_offer_core(uuid,uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.manual_waitlist_offer_core(uuid,uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('service_role',
       'public.manual_waitlist_offer_core(uuid,uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated',
       'public.recovery_actor_is_owner(uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated',
       'public.recovery_operation_replay(uuid,uuid,text,uuid,uuid,uuid)', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'MR-8 internal helper is client-executable';
  END IF;
  IF NOT has_function_privilege('authenticated',
       'public.offer_released_slot_to_waitlist_for_operator(uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.offer_released_slot_to_waitlist_for_operator(uuid,uuid,uuid)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated',
       'public.transition_recovery_task_for_operator(uuid,text,uuid)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.list_released_slots_for_recovery()', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'MR-8 command grants wrong';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (owner_a, 'authenticated', 'authenticated', 'mr-owner-a@example.invalid', '{}', '{}', now(), now()),
    (staff_user_a, 'authenticated', 'authenticated', 'mr-staff-a@example.invalid', '{}', '{}', now(), now()),
    (manager_a, 'authenticated', 'authenticated', 'mr-manager-a@example.invalid', '{}', '{}', now(), now()),
    (owner_b, 'authenticated', 'authenticated', 'mr-owner-b@example.invalid', '{}', '{}', now(), now());
  INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
  SELECT id, id, now(), now() FROM auth.users WHERE email LIKE 'mr-%@example.invalid';

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES
    (company_a, owner_a, 'mr-recovery-a', 'MR tenant A', 'UTC', true),
    (company_b, owner_b, 'mr-recovery-b', 'MR tenant B', 'UTC', true);
  INSERT INTO public.company_members (company_id, user_id, role, manager_scope)
  VALUES
    (company_a, staff_user_a, 'staff', NULL),
    (company_a, manager_a, 'manager', 'company');
  INSERT INTO public.staff_members (id, company_id, display_name, user_id)
  VALUES (staff_a, company_a, 'MR staff A', staff_user_a), (staff_b, company_b, 'MR staff B', NULL);
  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode, assigned_staff_ids
  ) VALUES
    (service_a, company_a, 'MR service A', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_a]),
    (service_b, company_b, 'MR service B', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_b]);
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  SELECT staff_a, d, time '08:00', time '20:00' FROM generate_series(0, 6) AS d;

  INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email)
  VALUES
    (booking_1, company_a, service_a, staff_a, slot1, 'pending', 'Ria', 'ria@example.invalid'),
    (booking_2, company_a, service_a, staff_a, slot2, 'pending', 'Ria', 'ria@example.invalid');
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), updated_at = now()
  WHERE id IN (booking_1, booking_2);
  IF (SELECT count(*) FROM public.released_slots
      WHERE booking_id IN (booking_1, booking_2) AND status = 'open') <> 2 THEN
    RAISE EXCEPTION 'fixture released slots not captured open';
  END IF;

  INSERT INTO public.waitlist (id, company_id, service_id, staff_id, customer_name, customer_email, customer_phone, notify_token, status)
  VALUES
    (entry_1, company_a, service_a, NULL, 'Walt One', 'walt-one@example.invalid', '+12125550141', NULL, 'waiting'),
    (entry_2, company_a, service_a, NULL, 'Walt Two', 'walt-two@example.invalid', '+12125550142', 'mrtoken000000000000000000000002', 'waiting');
  INSERT INTO public.followup_tasks (id, company_id, kind, title, priority, status)
  VALUES
    (task_1, company_a, 'noshow_recovery', 'MR task one', 0, 'open'),
    (task_2, company_a, 'general', 'MR task two', 2, 'open');

  INSERT INTO public.locations (id, company_id, name)
  VALUES (branch_a, company_a, 'Released branch'), (branch_b, company_a, 'Other branch');
  UPDATE public.bookings SET location_id = branch_a WHERE id IN (booking_1, booking_2);
  INSERT INTO public.location_business_hours (company_id, location_id, weekday, is_closed)
  VALUES (company_a, branch_a, extract(dow FROM slot1 AT TIME ZONE 'UTC')::integer, true);
  IF NOT EXISTS (
    SELECT 1 FROM public.availability_slots_authoritative(
      company_a, service_a, staff_a, (slot1 AT TIME ZONE 'UTC')::date, 1, branch_b
    ) WHERE start_at = slot1
  ) THEN RAISE EXCEPTION 'Control branch must offer the released time'; END IF;
  result := public.offer_waitlist_slot(entry_1, booking_1, company_a, 'in_app',
    NULL, NULL, 'que', 'closed-branch-auto-test', '{}'::jsonb, now() + interval '15 minutes');
  IF result->>'reason' IS DISTINCT FROM 'slot_unavailable' THEN
    RAISE EXCEPTION 'Automatic Recovery offered a time at the wrong branch: %', result;
  END IF;
  result := public.manual_waitlist_offer_core(booking_1, entry_1, gen_random_uuid(), owner_a);
  IF result->>'reason' IS DISTINCT FROM 'slot_unavailable' THEN
    RAISE EXCEPTION 'Manual Recovery offered a time at the wrong branch: %', result;
  END IF;
  DELETE FROM public.location_business_hours WHERE location_id = branch_a;

  -- MR-1: staff, manager, other-tenant owner denied; nothing changes.
  PERFORM set_config('request.jwt.claim.sub', staff_user_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', staff_user_a, 'session_id', staff_user_a)::text, true);
  result := public.offer_released_slot_to_waitlist_for_operator(
    booking_1, entry_1, '88000000-0000-0000-0000-0000000000a1');
  IF (result->>'offered')::boolean OR result->>'reason' <> 'not_available' THEN
    RAISE EXCEPTION 'MR-1 staff offer not denied: %', result;
  END IF;
  PERFORM set_config('request.jwt.claim.sub', manager_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', manager_a, 'session_id', manager_a)::text, true);
  result := public.offer_released_slot_to_waitlist_for_operator(
    booking_1, entry_1, '88000000-0000-0000-0000-0000000000a2');
  IF (result->>'offered')::boolean OR result->>'reason' <> 'not_available' THEN
    RAISE EXCEPTION 'MR-1 manager offer not denied: %', result;
  END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_b::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', owner_b, 'session_id', owner_b)::text, true);
  result := public.offer_released_slot_to_waitlist_for_operator(
    booking_1, entry_1, '88000000-0000-0000-0000-0000000000a3');
  IF (result->>'offered')::boolean OR result->>'reason' <> 'not_available' THEN
    RAISE EXCEPTION 'MR-1 other-tenant offer not denied: %', result;
  END IF;
  IF (SELECT status FROM public.waitlist WHERE id = entry_1) <> 'waiting'
     OR EXISTS (SELECT 1 FROM public.recovery_action_events WHERE company_id = company_a)
     OR EXISTS (SELECT 1 FROM public.reminders WHERE booking_id = booking_1 AND wave_key = 'waitlist_offer')
  THEN
    RAISE EXCEPTION 'MR-1 denied offer changed state';
  END IF;

  -- MR-2: owner offer succeeds with derived everything.
  PERFORM set_config('request.jwt.claim.sub', owner_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', owner_a, 'session_id', owner_a)::text, true);
  result := public.offer_released_slot_to_waitlist_for_operator(booking_1, entry_1, op_offer);
  IF NOT (result->>'offered')::boolean
     OR result->>'notification_status' <> 'pending'
     OR result->>'channel' <> 'email'
  THEN
    RAISE EXCEPTION 'MR-2 owner offer failed: %', result;
  END IF;
  expiry := (result->>'offer_expires_at')::timestamptz;
  IF expiry < now() + interval '14 minutes' OR expiry > now() + interval '16 minutes' THEN
    RAISE EXCEPTION 'MR-2 expiry is not the 15-minute hold: %', expiry;
  END IF;
  IF result::text LIKE '%walt-one@example.invalid%'
     OR result::text LIKE '%12125550141%'
     OR result::text LIKE '%notify_token%'
  THEN
    RAISE EXCEPTION 'MR-2 outcome leaks contact/token: %', result;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.waitlist
    WHERE id = entry_1 AND status = 'notified' AND offered_booking_id = booking_1
      AND offer_expires_at = expiry AND notify_token IS NOT NULL AND btrim(notify_token) <> ''
  ) THEN
    RAISE EXCEPTION 'MR-2 entry not notified with minted token';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.reminders
    WHERE booking_id = booking_1 AND wave_key = 'waitlist_offer' AND status = 'pending'
      AND channel = 'email' AND recipient_email = 'walt-one@example.invalid'
      AND payload->>'waitlist_entry_id' = entry_1::text
      AND payload->>'manual' = 'true'
      AND NOT (payload ? 'accept_url')
      AND payload::text NOT LIKE '%walt-one@example.invalid%'
      AND payload::text NOT LIKE '%12125550141%'
  ) THEN
    RAISE EXCEPTION 'MR-2 reminder row wrong (queued/derived/no-token)';
  END IF;
  IF (SELECT status FROM public.released_slots WHERE booking_id = booking_1) <> 'offered' THEN
    RAISE EXCEPTION 'MR-2 released slot not offered';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.recovery_action_events
    WHERE operation_id = op_offer AND actor_id = owner_a
      AND action = 'waitlist_offer_sent' AND waitlist_entry_id = entry_1
      AND detail::text NOT LIKE '%walt-one@example.invalid%'
      AND detail::text NOT LIKE '%12125550141%'
  ) THEN
    RAISE EXCEPTION 'MR-2 audit row missing or carries PII';
  END IF;

  -- MR-3: replay + conflict + second offer refused.
  result := public.offer_released_slot_to_waitlist_for_operator(booking_1, entry_1, op_offer);
  IF NOT (result->>'offered')::boolean OR NOT (result->>'replayed')::boolean THEN
    RAISE EXCEPTION 'MR-3 replay failed: %', result;
  END IF;
  IF (SELECT count(*) FROM public.reminders
      WHERE booking_id = booking_1 AND wave_key = 'waitlist_offer') <> 1
     OR (SELECT count(*) FROM public.recovery_action_events WHERE operation_id = op_offer) <> 1
  THEN
    RAISE EXCEPTION 'MR-3 replay duplicated reminder/audit';
  END IF;
  result := public.offer_released_slot_to_waitlist_for_operator(booking_2, entry_2, op_offer);
  IF (result->>'offered')::boolean OR result->>'reason' <> 'operation_conflict' THEN
    RAISE EXCEPTION 'MR-3 operation reuse not conflicted: %', result;
  END IF;
  result := public.offer_released_slot_to_waitlist_for_operator(
    booking_1, entry_2, '88000000-0000-0000-0000-0000000000a4');
  IF (result->>'offered')::boolean THEN
    RAISE EXCEPTION 'MR-3 second offer for same slot succeeded: %', result;
  END IF;

  -- MR-4: entry-only offer derives the oldest matching open slot (slot2).
  result := public.offer_waitlist_entry_to_next_slot_for_operator(
    entry_2, '88000000-0000-0000-0000-0000000000a5');
  IF NOT (result->>'offered')::boolean OR (result->>'booking_id')::uuid <> booking_2 THEN
    RAISE EXCEPTION 'MR-4 entry-only offer did not derive slot2: %', result;
  END IF;

  -- MR-5: sweep-style expiry requeue, custom 30-minute hold, re-offer.
  UPDATE public.companies SET waitlist_hold_minutes = 30 WHERE id = company_a;
  UPDATE public.waitlist
  SET status = 'waiting', offer_expires_at = NULL, offered_booking_id = NULL
  WHERE id = entry_2;
  UPDATE public.released_slots
  SET status = 'open', offered_waitlist_entry_id = NULL, offered_at = NULL
  WHERE booking_id = booking_2;
  result := public.offer_released_slot_to_waitlist_for_operator(
    booking_2, entry_2, '88000000-0000-0000-0000-0000000000a6');
  IF NOT (result->>'offered')::boolean THEN
    RAISE EXCEPTION 'MR-5 re-offer after expiry failed: %', result;
  END IF;
  expiry := (result->>'offer_expires_at')::timestamptz;
  IF expiry < now() + interval '29 minutes' OR expiry > now() + interval '31 minutes' THEN
    RAISE EXCEPTION 'MR-5 expiry is not the custom 30-minute hold: %', expiry;
  END IF;
  IF (SELECT count(*) FROM public.reminders
      WHERE booking_id = booking_2 AND wave_key = 'waitlist_offer') <> 2 THEN
    RAISE EXCEPTION 'MR-5 re-offer did not get its own reminder row';
  END IF;

  -- MR-6: task transitions.
  PERFORM set_config('request.jwt.claim.sub', staff_user_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', staff_user_a, 'session_id', staff_user_a)::text, true);
  result := public.transition_recovery_task_for_operator(
    task_1, 'complete', '88000000-0000-0000-0000-0000000000b1');
  IF (result->>'ok')::boolean OR result->>'reason' <> 'not_available' THEN
    RAISE EXCEPTION 'MR-6 staff task transition not denied: %', result;
  END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', owner_a, 'session_id', owner_a)::text, true);
  result := public.transition_recovery_task_for_operator(
    task_1, 'start', '88000000-0000-0000-0000-0000000000b2');
  IF NOT (result->>'ok')::boolean OR result->>'status' <> 'in_progress' THEN
    RAISE EXCEPTION 'MR-6 start failed: %', result;
  END IF;
  result := public.transition_recovery_task_for_operator(
    task_1, 'complete', '88000000-0000-0000-0000-0000000000b3');
  IF NOT (result->>'ok')::boolean OR result->>'status' <> 'closed'
     OR (SELECT closed_at FROM public.followup_tasks WHERE id = task_1) IS NULL
  THEN
    RAISE EXCEPTION 'MR-6 complete failed: %', result;
  END IF;
  result := public.transition_recovery_task_for_operator(
    task_1, 'complete', '88000000-0000-0000-0000-0000000000b3');
  IF NOT (result->>'ok')::boolean OR NOT (result->>'replayed')::boolean THEN
    RAISE EXCEPTION 'MR-6 task replay failed: %', result;
  END IF;
  result := public.transition_recovery_task_for_operator(
    task_2, 'dismiss', '88000000-0000-0000-0000-0000000000b4');
  IF NOT (result->>'ok')::boolean OR result->>'status' <> 'cancelled' THEN
    RAISE EXCEPTION 'MR-6 dismiss failed: %', result;
  END IF;
  result := public.transition_recovery_task_for_operator(
    task_2, 'complete', '88000000-0000-0000-0000-0000000000b5');
  IF (result->>'ok')::boolean OR result->>'reason' <> 'invalid_transition' THEN
    RAISE EXCEPTION 'MR-6 invalid transition not refused: %', result;
  END IF;
  IF (SELECT count(*) FROM public.recovery_action_events
      WHERE company_id = company_a AND action LIKE 'recovery_task_%') <> 3 THEN
    RAISE EXCEPTION 'MR-6 task audit rows wrong';
  END IF;

  -- MR-7: board read owner-scoped, recorded notification state.
  IF NOT EXISTS (
    SELECT 1 FROM public.list_released_slots_for_recovery()
    WHERE booking_id = booking_1 AND status = 'offered'
      AND notification_status = 'pending' AND notification_channel = 'email'
      AND offered_customer_name = 'Walt One'
  ) THEN
    RAISE EXCEPTION 'MR-7 owner board missing offered slot/pending state';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', staff_user_a::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', staff_user_a, 'session_id', staff_user_a)::text, true);
  IF EXISTS (SELECT 1 FROM public.list_released_slots_for_recovery()) THEN
    RAISE EXCEPTION 'MR-7 staff board not empty';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_b::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated', 'sub', owner_b, 'session_id', owner_b)::text, true);
  IF EXISTS (
    SELECT 1 FROM public.list_released_slots_for_recovery() WHERE company_id = company_a
  ) THEN
    RAISE EXCEPTION 'MR-7 other-tenant board leaks tenant A slots';
  END IF;

  -- MR-8: audit ledger is append-only even for the table owner path.
  BEGIN
    UPDATE public.recovery_action_events SET action = 'waitlist_offer_sent'
    WHERE operation_id = op_offer;
    RAISE EXCEPTION 'MR-8 audit UPDATE was allowed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%append-only%' THEN RAISE; END IF;
  END;
  BEGIN
    DELETE FROM public.recovery_action_events WHERE operation_id = op_offer;
    RAISE EXCEPTION 'MR-8 audit DELETE was allowed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%append-only%' THEN RAISE; END IF;
  END;

  RAISE NOTICE 'MR-1..MR-8 manual recovery proof PASS';
END $$;

ROLLBACK;

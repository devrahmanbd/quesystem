\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '20s';
INSERT INTO auth.users (id,email)
SELECT ('be810000-0000-4000-8000-00000000000'||n)::uuid, 'core-staff-'||n||'@example.invalid'
FROM generate_series(1,4) n;
INSERT INTO public.companies (id,owner_id,slug,name,timezone)
VALUES ('be820000-0000-4000-8000-000000000001','be810000-0000-4000-8000-000000000001','core-staff-a','Core staff A','UTC'),
       ('be820000-0000-4000-8000-000000000002','be810000-0000-4000-8000-000000000002','core-staff-b','Core staff B','UTC');
INSERT INTO public.company_members (company_id,user_id,role)
VALUES ('be820000-0000-4000-8000-000000000001','be810000-0000-4000-8000-000000000003','staff');
INSERT INTO public.user_roles (user_id,role)
VALUES ('be810000-0000-4000-8000-000000000003','staff') ON CONFLICT DO NOTHING;
INSERT INTO public.staff_members (id,company_id,user_id,display_name)
VALUES ('be830000-0000-4000-8000-000000000003','be820000-0000-4000-8000-000000000001','be810000-0000-4000-8000-000000000003','Actor'),
       ('be830000-0000-4000-8000-000000000004','be820000-0000-4000-8000-000000000001','be810000-0000-4000-8000-000000000004','Other staff');
INSERT INTO public.staff_availability (staff_id,weekday,start_time,end_time)
SELECT 'be830000-0000-4000-8000-000000000003', n,'09:00','17:00' FROM generate_series(0,6) n;
INSERT INTO public.services (id,company_id,name,duration_minutes,min_notice_minutes)
VALUES ('be870000-0000-4000-8000-000000000001','be820000-0000-4000-8000-000000000001','Staff reschedule fixture',30,0);
UPDATE public.companies SET is_published=true WHERE id='be820000-0000-4000-8000-000000000001';

INSERT INTO public.bookings (id,company_id,staff_id,assigned_staff_ids,service_id,customer_name,scheduled_at,status)
SELECT ('be840000-0000-4000-8000-00000000000'||n)::uuid,
  CASE WHEN n=4 THEN 'be820000-0000-4000-8000-000000000002'::uuid ELSE 'be820000-0000-4000-8000-000000000001'::uuid END,
  CASE n WHEN 1 THEN 'be830000-0000-4000-8000-000000000003'::uuid WHEN 2 THEN 'be830000-0000-4000-8000-000000000004'::uuid END,
  CASE WHEN n=2 THEN ARRAY['be830000-0000-4000-8000-000000000003'::uuid] ELSE '{}'::uuid[] END,
  CASE WHEN n<4 THEN 'be870000-0000-4000-8000-000000000001'::uuid END,
  'Company-local contract fixture', now()+interval '3 days', 'pending'::public.booking_status
FROM generate_series(1,4) n;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','be810000-0000-4000-8000-000000000003',true);
DO $$
DECLARE
  booking uuid;
  result record;
  target timestamptz;
BEGIN
  IF has_function_privilege(current_user,
    'public.operator_booking_scope(uuid,uuid,uuid[],text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Caller can execute the private scope helper';
  END IF;
  FOR n IN 1..4 LOOP
    booking := ('be840000-0000-4000-8000-00000000000'||n)::uuid;
    IF EXISTS (SELECT 1 FROM public.bookings WHERE id=booking) IS DISTINCT FROM (n IN (1,2)) THEN
      RAISE EXCEPTION 'Incorrect raw staff privacy for fixture %', n;
    END IF;
    IF n IN (1,2) THEN
      SELECT * INTO result FROM public.transition_booking_for_operator(booking,1,'confirmed',gen_random_uuid());
      IF result.operation_version IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Assigned transition failed'; END IF;
    ELSE
      BEGIN
        PERFORM public.transition_booking_for_operator(booking,1,'confirmed',gen_random_uuid());
        RAISE EXCEPTION 'Unassigned transition succeeded';
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN
        PERFORM public.cancel_booking_for_authorized_operator(booking,1,gen_random_uuid(),'Closed');
        RAISE EXCEPTION 'Unassigned cancellation succeeded';
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      IF public.get_reschedule_offered_slots_for_operator(booking,current_date+3) IS NOT NULL THEN
        RAISE EXCEPTION 'Unassigned slot information disclosed';
      END IF;
      BEGIN
        PERFORM public.reschedule_booking_for_operator(booking,1,now()+interval '3 days',gen_random_uuid());
        RAISE EXCEPTION 'Unassigned reschedule succeeded';
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END IF;
  END LOOP;
  booking := 'be840000-0000-4000-8000-000000000001';
  target := (public.get_reschedule_offered_slots_for_operator(booking,current_date+5)
    #>> '{slots,0}')::timestamptz;
  IF target IS NULL THEN RAISE EXCEPTION 'Assigned Staff saw no protected offers'; END IF;
  SELECT * INTO result FROM public.reschedule_booking_for_operator(booking,2,target,gen_random_uuid());
  IF (result.status,result.operation_version,result.scheduled_at)
      IS DISTINCT FROM ('pending'::public.booking_status,3,target) THEN
    RAISE EXCEPTION 'Assigned Staff reschedule did not persist';
  END IF;
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(booking,3,gen_random_uuid(),'Closed');
    RAISE EXCEPTION 'Staff without the cancellation grant cancelled an assigned booking';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

INSERT INTO public.custom_roles (id,company_id,name)
VALUES ('be850000-0000-4000-8000-000000000001','be820000-0000-4000-8000-000000000001','Lifecycle delegate');
INSERT INTO public.custom_role_permissions (custom_role_id,permission_key)
VALUES ('be850000-0000-4000-8000-000000000001','bookings.edit'),
       ('be850000-0000-4000-8000-000000000001','bookings.cancel');
INSERT INTO public.user_custom_roles (custom_role_id,user_id)
VALUES ('be850000-0000-4000-8000-000000000001','be810000-0000-4000-8000-000000000003');
SET LOCAL ROLE authenticated;
SELECT * FROM public.transition_booking_for_operator('be840000-0000-4000-8000-000000000003',1,'confirmed',
  'be860000-0000-4000-8000-000000000001');
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.cancel_booking_for_authorized_operator(
    'be840000-0000-4000-8000-000000000001',3,gen_random_uuid(),'Closed')
    WHERE operation_version=4 AND cancellation_work_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Explicitly delegated Staff cancellation did not create durable work';
  END IF;
END $$;
RESET ROLE;
DELETE FROM public.user_custom_roles WHERE custom_role_id='be850000-0000-4000-8000-000000000001';

-- Same subject and claims after grant removal. Authorization must precede replay.
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.transition_booking_for_operator('be840000-0000-4000-8000-000000000003',
      1,'confirmed','be860000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Revoked delegate replayed a former grant';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.transition_booking_for_operator('be840000-0000-4000-8000-000000000003',
      2,'completed',gen_random_uuid());
    RAISE EXCEPTION 'Revoked delegate made a new write';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.bookings WHERE id='be840000-0000-4000-8000-000000000003'
      AND status='confirmed' AND operation_version=2
  ) OR (
    SELECT count(*) FROM public.booking_lifecycle_events
    WHERE booking_id='be840000-0000-4000-8000-000000000003'
      AND actor_id='be810000-0000-4000-8000-000000000003'
  ) <> 1 THEN RAISE EXCEPTION 'Delegated transition or audit readback incorrect'; END IF;
END $$;
ROLLBACK;

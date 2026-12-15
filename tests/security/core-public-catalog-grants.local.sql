\set ON_ERROR_STOP on
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL statement_timeout = '15s';
DO $$
DECLARE
  target regclass;
  privilege text;
BEGIN
  IF has_schema_privilege('anon', 'public', 'CREATE') THEN
    RAISE EXCEPTION 'Anonymous users can create objects in the catalog schema';
  END IF;
  FOREACH target IN ARRAY ARRAY[
    'public.companies'::regclass, 'public.locations'::regclass, 'public.services'::regclass,
    'public.staff_members'::regclass, 'public.staff_time_off'::regclass
  ] LOOP
    IF NOT has_column_privilege('anon', target, 'id', 'SELECT')
       OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = target) THEN
      RAISE EXCEPTION 'Public read contract or RLS missing for %', target;
    END IF;
    IF pg_has_role('anon', (SELECT relowner FROM pg_class WHERE oid = target), 'USAGE') THEN
      RAISE EXCEPTION 'Anonymous users inherit ownership (DDL) for %', target;
    END IF;
    FOREACH privilege IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] LOOP
      IF has_table_privilege('anon', target, privilege) THEN
        RAISE EXCEPTION 'Anonymous % remains on %', privilege, target;
      END IF;
    END LOOP;
    FOREACH privilege IN ARRAY ARRAY['INSERT','UPDATE','REFERENCES'] LOOP
      IF has_any_column_privilege('anon', target, privilege) THEN
        RAISE EXCEPTION 'Anonymous column % remains on %', privilege, target;
      END IF;
    END LOOP;
    IF NOT has_table_privilege('authenticated', target, 'SELECT') THEN
      RAISE EXCEPTION 'Authenticated or service compatibility missing for %', target;
    END IF;
    FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
      IF NOT has_table_privilege('service_role', target, privilege) THEN
        RAISE EXCEPTION 'Service grant % missing for %', privilege, target;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

INSERT INTO auth.users (id,email) VALUES
  ('ca010000-0000-4000-8000-000000000001','catalog-read@example.invalid');
INSERT INTO public.companies (id,owner_id,slug,name,timezone,is_published) VALUES
  ('ca020000-0000-4000-8000-000000000001','ca010000-0000-4000-8000-000000000001',
   'catalog-anon-proof','Public catalog proof','UTC',true);
INSERT INTO public.locations (id,company_id,name) VALUES
  ('ca030000-0000-4000-8000-000000000001','ca020000-0000-4000-8000-000000000001','Public branch');
INSERT INTO public.staff_members (id,company_id,display_name) VALUES
  ('ca040000-0000-4000-8000-000000000001','ca020000-0000-4000-8000-000000000001','Public Staff');
INSERT INTO public.services (id,company_id,name,min_notice_minutes) VALUES
  ('ca050000-0000-4000-8000-000000000001','ca020000-0000-4000-8000-000000000001','Public service',0);
INSERT INTO public.staff_availability (staff_id,weekday,start_time,end_time)
SELECT 'ca040000-0000-4000-8000-000000000001', n, '09:00','17:00' FROM generate_series(0,6) n;

INSERT INTO public.staff_time_off (staff_id,starts_at,ends_at)
VALUES ('ca040000-0000-4000-8000-000000000001', current_date + 3 + time '09:00', current_date + 3 + time '10:00');

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF NOT EXISTS (SELECT id FROM public.companies WHERE slug = 'catalog-anon-proof')
     OR NOT EXISTS (SELECT id FROM public.locations WHERE id = 'ca030000-0000-4000-8000-000000000001')
     OR NOT EXISTS (SELECT id FROM public.services WHERE id = 'ca050000-0000-4000-8000-000000000001')
     OR NOT EXISTS (SELECT id FROM public.staff_members WHERE id = 'ca040000-0000-4000-8000-000000000001')
     OR NOT EXISTS (
       SELECT 1 FROM public.availability_slots_authoritative(
        'ca020000-0000-4000-8000-000000000001','ca050000-0000-4000-8000-000000000001',
        'ca040000-0000-4000-8000-000000000001', current_date + 3, 1)
     ) THEN RAISE EXCEPTION 'Public booking discovery failed'; END IF;
  -- The public RPC respects the block without requiring direct reads of staff time-off rows.
  IF EXISTS (
    SELECT 1 FROM public.availability_slots_authoritative(
      'ca020000-0000-4000-8000-000000000001','ca050000-0000-4000-8000-000000000001',
      'ca040000-0000-4000-8000-000000000001', current_date + 3, 1)
    WHERE start_at < current_date + 3 + time '10:00'
  ) THEN RAISE EXCEPTION 'Public booking ignored staff time off'; END IF;
END;
$$;
ROLLBACK;

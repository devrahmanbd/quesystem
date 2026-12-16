-- Restore the anonymous catalog boundary without rewriting RLS or SELECT grants.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON public.companies, public.locations, public.services, public.staff_members, public.staff_time_off
  FROM anon;

-- Table revokes do not remove independent column grants.
DO $$
DECLARE
  relation regclass;
  columns text;
BEGIN
  FOREACH relation IN ARRAY ARRAY[
    'public.companies'::regclass, 'public.locations'::regclass, 'public.services'::regclass,
    'public.staff_members'::regclass, 'public.staff_time_off'::regclass
  ] LOOP
    SELECT string_agg(format('%I', a.attname), ', ') INTO columns
      FROM pg_attribute a WHERE a.attrelid = relation AND a.attnum > 0 AND NOT a.attisdropped;
    EXECUTE format('REVOKE INSERT (%1$s), UPDATE (%1$s), REFERENCES (%1$s) ON %2$s FROM anon',
      columns, relation);
  END LOOP;
END;
$$;

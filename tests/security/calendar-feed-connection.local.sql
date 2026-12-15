\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  col text;
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
    FOREACH col IN ARRAY ARRAY['url','caldav_home','username','password','connection_ciphertext','last_sync_error'] LOOP
      IF has_column_privilege(role_name, 'public.external_calendar_feeds', col, 'SELECT')
         OR has_column_privilege(role_name, 'public.external_calendar_feeds', col, 'INSERT')
         OR has_column_privilege(role_name, 'public.external_calendar_feeds', col, 'UPDATE') THEN
        RAISE EXCEPTION 'Client access to calendar connection material % / %', role_name, col;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT has_column_privilege('authenticated', 'public.external_calendar_feeds', 'id', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.external_calendar_feeds', 'connection_ciphertext', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.external_calendar_feeds', 'connection_ciphertext', 'INSERT') THEN
    RAISE EXCEPTION 'Calendar metadata or trusted storage grant missing';
  END IF;

  BEGIN
    INSERT INTO public.external_calendar_feeds (company_id, staff_id, label, url, password)
    VALUES (gen_random_uuid(),gen_random_uuid(),'Synthetic','https://example.invalid/feed','synthetic');
    RAISE EXCEPTION 'Plaintext insert succeeded';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'calendar_feed_connection_requires_envelope' THEN RAISE; END IF;
  END;
END;
$$;
ROLLBACK;

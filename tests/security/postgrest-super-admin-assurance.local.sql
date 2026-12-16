\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  actor uuid;
  session_id uuid := gen_random_uuid();
  assurance text;
BEGIN
  IF (SELECT count(*) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname IN ('has_role','current_session_active')) <> 2
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
       AND proname IN ('has_role','current_session_active') AND (proretset OR prorettype <> 'boolean'::regtype)) THEN
    RAISE EXCEPTION 'A pre-step-up RPC was overloaded or no longer returns only a boolean';
  END IF;
  SELECT u.id INTO STRICT actor FROM auth.users u JOIN public.user_roles r ON r.user_id = u.id
  WHERE u.email = 'admin@test.local' AND r.role = 'super_admin';
  INSERT INTO auth.sessions (id, user_id) VALUES (session_id, actor);
  PERFORM set_config('request.jwt.claim.sub', actor::text, true);
  PERFORM set_config('request.path', '/platform_settings', true);
  PERFORM set_config('request.headers', '{"x-original-uri":"/rpc/has_role"}', true);
  FOREACH assurance IN ARRAY ARRAY['aal1', 'invented', NULL]::text[] LOOP
    PERFORM set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
      'role','authenticated','sub',actor,'session_id',session_id,'aal',assurance
    ))::text, true);
    BEGIN
      PERFORM public.enforce_active_session();
      RAISE EXCEPTION 'Admin assurance % allowed a direct Data API request', assurance USING ERRCODE = 'XX000';
    EXCEPTION WHEN insufficient_privilege THEN
      IF SQLERRM <> 'super-admin Data API access requires AAL2' THEN RAISE; END IF;
    END;
  END LOOP;

  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role','authenticated','sub',actor,'session_id',session_id,'aal','aal2'
  )::text, true);
  PERFORM public.enforce_active_session();
  DELETE FROM auth.sessions WHERE id = session_id;
  PERFORM set_config('request.path', '/rpc/current_session_active', true);
  BEGIN
    PERFORM public.enforce_active_session();
    RAISE EXCEPTION 'Revoked session passed the pre-step-up probe' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'session is no longer active' THEN RAISE; END IF;
  END;
END;
$$;
ROLLBACK;

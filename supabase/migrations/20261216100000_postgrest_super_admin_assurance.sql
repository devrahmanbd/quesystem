-- Extend the installed request hook. Checking the database role assignment
-- covers RLS, views and RPCs uniformly, including functions that query
-- user_roles directly. The two exact RPC paths return only booleans and
-- support the application’s pre-MFA session and role discovery.
CREATE OR REPLACE FUNCTION public.enforce_active_session()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  claims jsonb := auth.jwt();
  request_path text := current_setting('request.path', true);
BEGIN
  IF (claims->>'role' = 'authenticated' OR claims ? 'session_id')
    AND NOT public.current_session_active() THEN
    RAISE EXCEPTION 'session is no longer active' USING ERRCODE = '42501';
  END IF;

  IF claims->>'role' = 'authenticated'
    AND claims->>'aal' IS DISTINCT FROM 'aal2'
    AND request_path IS DISTINCT FROM '/rpc/current_session_active'
    AND request_path IS DISTINCT FROM '/rpc/has_role'
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'super_admin'
    ) THEN
    RAISE EXCEPTION 'super-admin Data API access requires AAL2' USING ERRCODE = '42501';
  END IF;
END;
$$;

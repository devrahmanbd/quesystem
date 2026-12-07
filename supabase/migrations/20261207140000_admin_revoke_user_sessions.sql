-- Per-user admin logout (post-beta fix, item 3).
--
-- No per-user admin-logout endpoint existed before this migration:
-- the only session-revocation paths were self-service
-- (public.revoke_account_auth_sessions, migration 20261204160000,
-- which requires _actor = the session owner and always keeps the
-- caller's current session) and SCIM deactivation (a ban, not a
-- logout; src/lib/scim-admin.server.ts). GoTrue itself exposes no
-- admin sign-out-by-user-id: auth-js 2.116.0 GoTrueAdminApi.signOut
-- (jwt, scope) POSTs /logout with a JWT, i.e. it signs out the owner
-- of a token the admin does not have.
--
-- This RPC is the missing boundary, reusing the exact mechanism the
-- proven self-service path uses: delete the target's rows from
-- auth.sessions. public.current_session_active() (migration
-- 20261204160000) then returns false for the target's tokens, so
-- the PostgREST pre-request hook (public.enforce_active_session) and
-- the server-function guard (requireActiveSession) both reject
-- replays with 403, while other users' sessions are untouched.
-- Refresh tokens die with their sessions (GoTrue cascades
-- auth.refresh_tokens off auth.sessions), so a revoked user cannot
-- mint a new access token.
--
-- Authorization lives inside this one SECURITY DEFINER boundary:
-- the caller must be a super_admin (public.has_role) and may not
-- target themselves (self-logout is the global sign-out path).
-- EXECUTE is service_role only, like revoke_account_auth_sessions;
-- the app reaches it through the admin server function, never
-- directly. Per the WS12 standing rule, no EXECUTE grant goes to
-- authenticated/anon/PUBLIC on a definer helper that takes an
-- arbitrary target user.
CREATE OR REPLACE FUNCTION public.revoke_user_auth_sessions(_admin uuid, _target uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  affected integer;
BEGIN
  IF _admin IS NULL OR _target IS NULL OR _admin = _target THEN
    RAISE EXCEPTION 'Admin session revocation is unavailable.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_role(_admin, 'super_admin') THEN
    RAISE EXCEPTION 'Admin session revocation is unavailable.' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM auth.users WHERE id = _target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admin session revocation is unavailable.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:admin-revoke-sessions:' || _target::text, 0));
  DELETE FROM auth.sessions s WHERE s.user_id = _target;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_user_auth_sessions(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_auth_sessions(uuid, uuid) TO service_role;

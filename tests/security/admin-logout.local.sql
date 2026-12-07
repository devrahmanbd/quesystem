\set ON_ERROR_STOP on

-- Per-user admin logout proof (post-beta fix, item 3):
-- public.revoke_user_auth_sessions (migration 20261207140000).
--
-- Cases (all fixtures inside this transaction; the runner rolls back):
--   L-1  baseline: target A and other B both have live sessions
--        (current_session_active() true for each).
--   L-2  negative: revoke as a non-admin -> 42501, nothing deleted.
--   L-3  negative: admin revoking themselves -> 42501, nothing deleted.
--   L-4  negative: admin revoking a nonexistent user -> 42501.
--   L-5  revoke A as the super_admin -> returns 2, A's session rows
--        are gone, B's session row is untouched.
--   L-6  enforcement: A's token now fails current_session_active()
--        AND the PostgREST pre-request hook
--        (public.enforce_active_session, 42501); B's token still
--        passes both. (The hook is what turns a deleted session row
--        into the 403 replay the beta proved for global logout.)
--   L-7  idempotence: revoking A again returns 0.
--
-- The live-HTTP companion (scripts/run-admin-logout-disposable.sh)
-- repeats L-5/L-6 with real GoTrue-issued JWTs through PostgREST.
BEGIN;
SET LOCAL statement_timeout = '30s';

-- auth.sessions is created by GoTrue in the full-stack runner; if it
-- is absent (mock-only run), create the minimal shape here. The runner
-- executes this file as supabase_admin, which can CREATE in the auth
-- schema (postgres cannot: the image revoked CREATE on auth).
CREATE TABLE IF NOT EXISTS auth.sessions (
  id uuid primary key,
  user_id uuid not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  not_after timestamptz
);

-- ── Fixtures ─────────────────────────────────────────────────────────
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('a1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'admin@test.local', '{}', '{}', now(), now()),
  ('a1000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'logout-target-a@example.invalid', '{}', '{}', now(), now()),
  ('a1000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'logout-other-b@example.invalid', '{}', '{}', now(), now())
ON CONFLICT DO NOTHING;

-- The chain already seeds admin@test.local (random id) with
-- super_admin; reuse that row (the insert above is a no-op when the
-- seed exists) and resolve the id by email in every call below.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin' FROM auth.users WHERE email = 'admin@test.local'
ON CONFLICT DO NOTHING;

INSERT INTO auth.sessions (id, user_id, not_after)
VALUES
  ('a2000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', now() + interval '1 hour'),
  ('a2000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002', now() + interval '1 hour'),
  ('a2000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000003', now() + interval '1 hour');

-- ── Helpers ──────────────────────────────────────────────────────────
-- Bind the mock auth context to one (user, session) pair.
CREATE OR REPLACE FUNCTION pg_temp.set_claims(_user uuid, _session uuid)
RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', _user::text, true);
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', _user::text, 'role', 'authenticated', 'session_id', _session::text)::text, true);
$$;

-- ── L-1: baseline — both users live ──────────────────────────────────
SELECT pg_temp.set_claims('a1000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001');
DO $$ BEGIN
  IF NOT public.current_session_active() THEN
    RAISE EXCEPTION 'L-1 FAILED: target A baseline session not active';
  END IF;
  PERFORM public.enforce_active_session();
  RAISE NOTICE 'L-1 OK: target A baseline session active, hook passes';
END $$;

SELECT pg_temp.set_claims('a1000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000003');
DO $$ BEGIN
  IF NOT public.current_session_active() THEN
    RAISE EXCEPTION 'L-1 FAILED: other B baseline session not active';
  END IF;
  PERFORM public.enforce_active_session();
  RAISE NOTICE 'L-1 OK: other B baseline session active, hook passes';
END $$;

-- ── L-2: non-admin may not revoke ────────────────────────────────────
DO $$ BEGIN
  PERFORM public.revoke_user_auth_sessions(
    'a1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000002');
  RAISE EXCEPTION 'L-2 FAILED: non-admin revoke did not raise';
EXCEPTION WHEN sqlstate '42501' THEN
  RAISE NOTICE 'L-2 OK: non-admin revoke raised 42501';
END $$;
DO $$ BEGIN
  IF (SELECT count(*) FROM auth.sessions WHERE user_id = 'a1000000-0000-0000-0000-000000000002') <> 2 THEN
    RAISE EXCEPTION 'L-2 FAILED: sessions changed after refused revoke';
  END IF;
END $$;

-- ── L-3: admin may not revoke themselves ─────────────────────────────
DO $$ BEGIN
  PERFORM public.revoke_user_auth_sessions(
    (SELECT id FROM auth.users WHERE email = 'admin@test.local'), (SELECT id FROM auth.users WHERE email = 'admin@test.local'));
  RAISE EXCEPTION 'L-3 FAILED: self revoke did not raise';
EXCEPTION WHEN sqlstate '42501' THEN
  RAISE NOTICE 'L-3 OK: self revoke raised 42501';
END $$;

-- ── L-4: nonexistent target ──────────────────────────────────────────
DO $$ BEGIN
  PERFORM public.revoke_user_auth_sessions(
    (SELECT id FROM auth.users WHERE email = 'admin@test.local'), 'a1000000-0000-0000-0000-000000000099');
  RAISE EXCEPTION 'L-4 FAILED: nonexistent-target revoke did not raise';
EXCEPTION WHEN sqlstate '42501' THEN
  RAISE NOTICE 'L-4 OK: nonexistent-target revoke raised 42501';
END $$;

-- ── L-5: admin revokes target A ──────────────────────────────────────
DO $$ DECLARE
  n integer;
BEGIN
  SELECT public.revoke_user_auth_sessions(
    (SELECT id FROM auth.users WHERE email = 'admin@test.local'), 'a1000000-0000-0000-0000-000000000002') INTO n;
  IF n <> 2 THEN
    RAISE EXCEPTION 'L-5 FAILED: revoke returned %, expected 2', n;
  END IF;
  IF (SELECT count(*) FROM auth.sessions WHERE user_id = 'a1000000-0000-0000-0000-000000000002') <> 0 THEN
    RAISE EXCEPTION 'L-5 FAILED: target A still has session rows';
  END IF;
  IF (SELECT count(*) FROM auth.sessions WHERE user_id = 'a1000000-0000-0000-0000-000000000003') <> 1 THEN
    RAISE EXCEPTION 'L-5 FAILED: other B lost a session row';
  END IF;
  RAISE NOTICE 'L-5 OK: revoked 2 sessions for A, B untouched';
END $$;

-- ── L-6: enforcement — A rejected, B still passes ───────────────────
SELECT pg_temp.set_claims('a1000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001');
DO $$ BEGIN
  IF public.current_session_active() THEN
    RAISE EXCEPTION 'L-6 FAILED: revoked target A session still active';
  END IF;
  BEGIN
    PERFORM public.enforce_active_session();
    RAISE EXCEPTION 'L-6 FAILED: hook passed a revoked session';
  EXCEPTION WHEN sqlstate '42501' THEN
    RAISE NOTICE 'L-6 OK: revoked target A rejected by hook (42501)';
  END;
END $$;

SELECT pg_temp.set_claims('a1000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000003');
DO $$ BEGIN
  IF NOT public.current_session_active() THEN
    RAISE EXCEPTION 'L-6 FAILED: other B session inactive after A revoke';
  END IF;
  PERFORM public.enforce_active_session();
  RAISE NOTICE 'L-6 OK: other B session still active, hook passes';
END $$;

-- ── L-7: idempotence ─────────────────────────────────────────────────
DO $$ DECLARE
  n integer;
BEGIN
  SELECT public.revoke_user_auth_sessions(
    (SELECT id FROM auth.users WHERE email = 'admin@test.local'), 'a1000000-0000-0000-0000-000000000002') INTO n;
  IF n <> 0 THEN
    RAISE EXCEPTION 'L-7 FAILED: second revoke returned %, expected 0', n;
  END IF;
  RAISE NOTICE 'L-7 OK: second revoke returns 0';
END $$;

ROLLBACK;
\echo ADMIN_LOGOUT_LOCAL_SQL_OK

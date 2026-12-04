-- 20261204140000 — Session revocation enforcement (auth & session round).
--
-- Problem: access tokens are stateless. PostgREST and the server-function
-- auth middleware validate signature + expiry only, so a token whose session
-- was revoked (logout, admin sign-out, session deletion) — or whose user was
-- banned after issuance — kept working until expiry (staging GOTRUE_JWT_EXP
-- is 3600s).
--
-- This migration adds the database-layer half of the fix:
--   * public.current_session_active() — no-argument SECURITY DEFINER probe
--     that answers ONLY about the caller's own session (session id + user id
--     are derived from the caller's verified JWT claims inside the definer
--     boundary; it cannot be used to probe anyone else's session).
--   * public.enforce_active_session() — a PostgREST db_pre_request hook that
--     rejects any request whose JWT carries a session_id for a session that
--     is no longer active. Requests without a session_id claim (anon key,
--     service_role key) are not session-bound and pass untouched.
--
-- A session counts as inactive when its auth.sessions row is gone (logout /
-- admin sign-out / deletion) or the user is currently banned.
--
-- Wiring (staging, recorded in the round handoff): the staging PostgREST
-- service gets PGRST_DB_PRE_REQUEST=public.enforce_active_session. The
-- server-function layer calls current_session_active() via the
-- requireActiveSession middleware (src/lib/session-guard.server.ts).
-- PRODUCTION-PENDING: not applied to production; production PostgREST wiring
-- requires separate owner authorization.

create or replace function public.current_session_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select true
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = (auth.jwt() ->> 'session_id')::uuid
      and u.id = (auth.jwt() ->> 'sub')::uuid
      and (u.banned_until is null or u.banned_until <= now())
    limit 1
  ), false);
$$;

revoke all on function public.current_session_active() from public;
grant execute on function public.current_session_active() to authenticated, service_role;

create or replace function public.enforce_active_session()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
begin
  if claims ? 'session_id' and not public.current_session_active() then
    raise exception 'session is no longer active'
      using errcode = '42501',
            detail = 'The session bound to this token has been revoked or the account is banned.',
            hint = 'Sign in again.';
  end if;
end;
$$;

revoke all on function public.enforce_active_session() from public;
grant execute on function public.enforce_active_session() to anon, authenticated, service_role;

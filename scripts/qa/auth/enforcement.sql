-- Session revocation enforcement at the database layer.
-- Shipped as migration 20261204140000_session_revocation_enforcement.sql;
-- this file is the lab copy (byte-identical function bodies).

-- current_session_active(): answers ONLY about the caller's own session.
-- No parameters: the session id and user id are derived from the caller's
-- verified JWT claims inside the definer boundary, so the function cannot be
-- used to probe anyone else's session. A session counts as inactive when its
-- row is gone (logout / admin sign-out / session deletion) or when the user
-- is currently banned.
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

-- enforce_active_session(): PostgREST db_pre_request hook. Rejects any
-- request whose JWT carries a session_id for a session that is no longer
-- active. Requests without a session_id claim (anon key, service_role key,
-- API keys) are not session-bound and pass untouched.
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

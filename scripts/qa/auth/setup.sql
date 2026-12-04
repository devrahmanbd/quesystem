-- Lab-only fixtures for the auth adversarial proofs. Applied to the
-- DISPOSABLE lab database only (see docker-compose.lab.yml). The
-- enforcement functions here are byte-identical to the shipped migration
-- 20261204140000_session_revocation_enforcement.sql.

-- A trivial RLS table owned by the caller, to prove Data API read/write
-- behaviour for live vs revoked sessions.
create table if not exists public.lab_notes (
  id bigint generated always as identity primary key,
  owner uuid not null default auth.uid(),
  body text not null
);
alter table public.lab_notes enable row level security;
drop policy if exists lab_notes_own on public.lab_notes;
create policy lab_notes_own on public.lab_notes
  for all to authenticated
  using (owner = auth.uid())
  with check (owner = auth.uid());
grant select, insert, update, delete on public.lab_notes to authenticated;

-- AAL2 probe: stands in for an AAL2-gated backend surface at the DB layer.
-- Raises unless the caller's verified JWT carries aal = 'aal2'.
create or replace function public.lab_aal2_probe()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'AAL2 required' using errcode = '42501';
  end if;
  return 'aal2-ok';
end;
$$;
revoke all on function public.lab_aal2_probe() from public;
grant execute on function public.lab_aal2_probe() to authenticated;

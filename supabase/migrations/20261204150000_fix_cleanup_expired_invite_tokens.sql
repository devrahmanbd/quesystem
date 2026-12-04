-- 20261204150000 — Fix cleanup_expired_invite_tokens() (auth & session round).
--
-- The Phase 17 original (20260818000003) deletes WHERE expired_at < now(),
-- but the invite_tokens column is named expires_at — the function would
-- error at runtime on every call. Recreated with the correct column.
-- Grants unchanged (service_role only). Staging-applied; production-pending.

create or replace function public.cleanup_expired_invite_tokens()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  delete from public.invite_tokens
  where expires_at < now();
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke all on function public.cleanup_expired_invite_tokens() from public;
grant execute on function public.cleanup_expired_invite_tokens() to service_role;

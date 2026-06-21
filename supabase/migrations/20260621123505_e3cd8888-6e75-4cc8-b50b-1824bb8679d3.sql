
alter function public.slugify(text) set search_path = public;
alter function public.touch_updated_at() set search_path = public;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_company_member(uuid, uuid) from public, anon;
-- authenticated still needs has_role / is_company_member for RLS policy evaluation? No — policies run as security definer evaluator; safe to keep granted to authenticated for use in policies via SECURITY DEFINER. RLS calls bypass EXECUTE checks anyway.
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.is_company_member(uuid, uuid) to authenticated;

-- Allow anon to execute has_role so RLS policies referencing it don't fail for public reads
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon;
GRANT EXECUTE ON FUNCTION public.is_company_member(uuid, uuid) TO anon;
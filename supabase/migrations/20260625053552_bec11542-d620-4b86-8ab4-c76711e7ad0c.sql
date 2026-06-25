
ALTER VIEW public.published_pages SET (security_invoker = true);

REVOKE EXECUTE ON FUNCTION public.promote_scheduled_pages() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.promote_scheduled_pages() FROM anon;
REVOKE EXECUTE ON FUNCTION public.promote_scheduled_pages() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.promote_scheduled_pages() TO service_role;

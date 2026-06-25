
ALTER TABLE public.platform_observability ADD COLUMN IF NOT EXISTS gtm_container_id text;

CREATE OR REPLACE FUNCTION public.get_gtm_id()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT gtm_container_id FROM public.platform_observability ORDER BY updated_at DESC NULLS LAST LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_gtm_id() TO anon, authenticated;

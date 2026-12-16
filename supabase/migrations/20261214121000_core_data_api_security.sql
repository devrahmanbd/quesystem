-- Supabase projects can grant new tables to API roles by default. Rate
-- counters are an internal service-role surface, regardless of table RLS.
REVOKE ALL ON TABLE public.rate_limits FROM PUBLIC, anon, authenticated;

-- The canonical account session predicate already exists. Install it for
-- direct PostgREST requests as well as server-function middleware.
DO $$
BEGIN
  EXECUTE format(
    'ALTER ROLE authenticator IN DATABASE %I SET pgrst.db_pre_request = %L',
    current_database(), 'public.enforce_active_session'
  );
END;
$$;
NOTIFY pgrst, 'reload config';

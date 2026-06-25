
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket text NOT NULL,
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits int NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, key, window_start)
);
GRANT ALL ON public.rate_limits TO service_role;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- no policies: service_role only (RLS bypassed for that role)

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _bucket text, _key text, _limit int, _window_seconds int
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ws timestamptz := date_trunc('second', now()) - (extract(epoch from now())::int % _window_seconds) * interval '1 second';
  current_hits int;
BEGIN
  INSERT INTO public.rate_limits(bucket, key, window_start, hits)
  VALUES (_bucket, _key, ws, 1)
  ON CONFLICT (bucket, key, window_start)
  DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO current_hits;
  DELETE FROM public.rate_limits WHERE window_start < now() - interval '1 day';
  RETURN current_hits <= _limit;
END $$;
REVOKE EXECUTE ON FUNCTION public.check_rate_limit(text,text,int,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text,text,int,int) TO service_role;

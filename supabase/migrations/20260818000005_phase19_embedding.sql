-- ============================================================================
-- Phase 19: Embedding Product — Origin Allowlist + Analytics
-- ============================================================================

-- Embed allowlist: per-company permitted embedder origins
CREATE TABLE IF NOT EXISTS public.embed_allowlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  -- NULL = allow any origin (legacy/default); non-null = specific allowed origin
  allowed_origin text,
  -- If specific booking link (slug) is NULL, applies to all booking links
  booking_slug text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, allowed_origin, booking_slug)
);

CREATE INDEX IF NOT EXISTS embed_allowlist_company_idx ON public.embed_allowlist(company_id);
CREATE INDEX IF NOT EXISTS embed_allowlist_slug_idx ON public.embed_allowlist(company_id, booking_slug);

-- RLS: only company members can read their allowlist; only service_role can write
ALTER TABLE public.embed_allowlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY embed_allowlist_read_members
  ON public.embed_allowlist
  FOR SELECT
  USING (public.is_company_member(company_id, auth.uid()));

CREATE POLICY embed_allowlist_write_service
  ON public.embed_allowlist
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- Embed analytics: view/start/completion per embedder origin per booking link
CREATE TABLE IF NOT EXISTS public.embed_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_slug text NOT NULL,
  embedder_origin text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('view', 'start', 'complete')),
  visitor_utm_source text,
  visitor_utm_medium text,
  visitor_utm_campaign text,
  visitor_referrer text,
  visitor_user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS embed_analytics_company_slug_idx ON public.embed_analytics(company_id, booking_slug);
CREATE INDEX IF NOT EXISTS embed_analytics_origin_idx ON public.embed_analytics(company_id, booking_slug, embedder_origin);
CREATE INDEX IF NOT EXISTS embed_analytics_event_idx ON public.embed_analytics(company_id, booking_slug, event_type);
CREATE INDEX IF NOT EXISTS embed_analytics_created_idx ON public.embed_analytics(created_at DESC);

-- RLS: members can read analytics; anon can insert (from embed script); service_role full access
ALTER TABLE public.embed_analytics ENABLE ROW LEVEL SECURITY;

CREATE POLICY embed_analytics_read_members
  ON public.embed_analytics
  FOR SELECT
  USING (public.is_company_member(company_id, auth.uid()));

CREATE POLICY embed_analytics_insert_anon
  ON public.embed_analytics
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY embed_analytics_write_service
  ON public.embed_analytics
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- RPC: check if an embedder origin is allowed for a booking slug
CREATE OR REPLACE FUNCTION public.check_embed_allowed(
  _company_slug text,
  _embedder_origin text,
  _booking_slug text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_company_id uuid;
  v_global_allow boolean;
  v_slug_allow boolean;
BEGIN
  -- Find company by slug
  SELECT id INTO v_company_id FROM public.companies WHERE slug = _company_slug LIMIT 1;
  IF v_company_id IS NULL THEN
    RETURN false;
  END IF;

  -- Check global allowlist (booking_slug IS NULL)
  SELECT bool_or(
    allowed_origin IS NULL OR
    allowed_origin = _embedder_origin OR
    allowed_origin = '*'
  ) INTO v_global_allow
  FROM public.embed_allowlist
  WHERE company_id = v_company_id
    AND booking_slug IS NULL
    AND is_active = true;

  -- Check slug-specific allowlist
  SELECT bool_or(
    allowed_origin IS NULL OR
    allowed_origin = _embedder_origin OR
    allowed_origin = '*'
  ) INTO v_slug_allow
  FROM public.embed_allowlist
  WHERE company_id = v_company_id
    AND (booking_slug = _booking_slug OR booking_slug IS NULL)
    AND is_active = true;

  -- If no entries exist at all, default to allowing all origins (legacy behavior)
  IF v_global_allow IS NULL AND v_slug_allow IS NULL THEN
    RETURN true;
  END IF;

  -- If any entry exists, must match
  RETURN COALESCE(v_slug_allow, v_global_allow, false);
END;
$$;

-- RPC: record embed analytics event (anon-accessible for the embed script)
CREATE OR REPLACE FUNCTION public.record_embed_event(
  _company_slug text,
  _booking_slug text,
  _embedder_origin text,
  _event_type text,
  _utm_source text DEFAULT NULL,
  _utm_medium text DEFAULT NULL,
  _utm_campaign text DEFAULT NULL,
  _referrer text DEFAULT NULL,
  _user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  SELECT id INTO v_company_id FROM public.companies WHERE slug = _company_slug LIMIT 1;
  IF v_company_id IS NULL THEN
    RETURN;
  END IF;

  IF _event_type NOT IN ('view', 'start', 'complete') THEN
    RETURN;
  END IF;

  INSERT INTO public.embed_analytics (
    company_id, booking_slug, embedder_origin, event_type,
    visitor_utm_source, visitor_utm_medium, visitor_utm_campaign,
    visitor_referrer, visitor_user_agent
  ) VALUES (
    v_company_id, _booking_slug, _embedder_origin, _event_type,
    left(COALESCE(_utm_source, ''), 255),
    left(COALESCE(_utm_medium, ''), 255),
    left(COALESCE(_utm_campaign, ''), 255),
    left(COALESCE(_referrer, ''), 2048),
    left(COALESCE(_user_agent, ''), 512)
  );
END;
$$;

-- Grant anon access to the RPCs (needed for embed script to record analytics)
GRANT EXECUTE ON FUNCTION public.check_embed_allowed(text, text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.record_embed_event(text, text, text, text, text, text, text, text, text) TO anon;

-- Insert analytics rows without auth (service_role only for writes, but the RPC is SECURITY DEFINER)
GRANT INSERT ON public.embed_analytics TO authenticated;
GRANT SELECT ON public.embed_allowlist TO authenticated;

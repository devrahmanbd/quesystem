-- Phase 22: Developer Abuse Pipeline
-- api_key_abuse_log: tracks review/suspension/ban lifecycle for API keys

CREATE TABLE IF NOT EXISTS public.api_key_abuse_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID NOT NULL REFERENCES public.api_keys(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('review', 'suspended', 'banned')),
  reason TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_api_key_abuse_api_key ON public.api_key_abuse_log (api_key_id);
CREATE INDEX IF NOT EXISTS idx_api_key_abuse_company ON public.api_key_abuse_log (company_id);
CREATE INDEX IF NOT EXISTS idx_api_key_abuse_action ON public.api_key_abuse_log (action);

-- RLS
ALTER TABLE public.api_key_abuse_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "api_key_abuse_log: company members can read"
  ON public.api_key_abuse_log
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = api_key_abuse_log.company_id
        AND company_members.user_id = auth.uid()
    )
  );

CREATE POLICY "api_key_abuse_log: only service role can insert"
  ON public.api_key_abuse_log
  FOR INSERT
  WITH CHECK (false); -- Service role only

-- company_ai_settings: per-company AI routing for the LiteLLM gateway.
-- One row per company. The gateway virtual key is stored AES-256-GCM
-- encrypted by the app layer (secret-encryption helper); only a display
-- prefix is kept in plaintext. Tenant bring-your-own provider keys are
-- NEVER stored here: they live only in the LiteLLM gateway, as the
-- api_key of the per-company deployment (byo-<company_id>-<provider>).
-- chat_model / embedding_model override the platform defaults
-- (AI_DEFAULT_CHAT_MODEL / AI_DEFAULT_EMBEDDING_MODEL) when set.
CREATE TABLE IF NOT EXISTS public.company_ai_settings (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  gateway_key_encrypted text,
  gateway_key_prefix text,
  chat_model text,
  embedding_model text,
  byo_provider text CHECK (byo_provider IS NULL OR byo_provider IN ('openrouter', 'openai', 'anthropic', 'custom')),
  byo_base_url text,
  credit_budget numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_ai_settings TO authenticated;
GRANT ALL ON public.company_ai_settings TO service_role;

ALTER TABLE public.company_ai_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read company ai settings" ON public.company_ai_settings
  FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "members write company ai settings" ON public.company_ai_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "members update company ai settings" ON public.company_ai_settings
  FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "members delete company ai settings" ON public.company_ai_settings
  FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER company_ai_settings_touch BEFORE UPDATE ON public.company_ai_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

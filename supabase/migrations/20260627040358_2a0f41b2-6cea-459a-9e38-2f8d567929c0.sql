
CREATE TABLE IF NOT EXISTS public.domain_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  domain text,
  outcome text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.domain_audit_log TO authenticated;
GRANT ALL ON public.domain_audit_log TO service_role;
ALTER TABLE public.domain_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read domain audit"
  ON public.domain_audit_log FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "members write domain audit"
  ON public.domain_audit_log FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'::app_role));
CREATE INDEX IF NOT EXISTS domain_audit_log_company_idx ON public.domain_audit_log(company_id, created_at DESC);

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS custom_domain_last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS custom_domain_check_attempts integer NOT NULL DEFAULT 0;

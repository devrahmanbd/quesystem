
-- extensions
CREATE EXTENSION IF NOT EXISTS citext;

-- enums
DO $$ BEGIN
  CREATE TYPE public.tenant_domain_status AS ENUM
    ('pending','verifying','verified','active','failed','removed','revoked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.tenant_domain_cert_status AS ENUM
    ('none','pending','issued','renew_failed','revoked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.tenant_domain_verify_method AS ENUM ('txt','http','cname');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- table
CREATE TABLE IF NOT EXISTS public.tenant_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  hostname citext NOT NULL UNIQUE,
  is_primary boolean NOT NULL DEFAULT false,
  verification_method public.tenant_domain_verify_method NOT NULL DEFAULT 'txt',
  verification_token text NOT NULL,
  status public.tenant_domain_status NOT NULL DEFAULT 'pending',
  last_checked_at timestamptz,
  check_attempts integer NOT NULL DEFAULT 0,
  cert_status public.tenant_domain_cert_status NOT NULL DEFAULT 'none',
  cert_last_issued_at timestamptz,
  cert_renews_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenant_domains_company_idx
  ON public.tenant_domains(company_id);
CREATE INDEX IF NOT EXISTS tenant_domains_status_idx
  ON public.tenant_domains(status);
CREATE UNIQUE INDEX IF NOT EXISTS tenant_domains_one_primary_per_company
  ON public.tenant_domains(company_id)
  WHERE is_primary;

-- grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_domains TO authenticated;
GRANT SELECT ON public.tenant_domains TO anon;   -- for edge_check RPC (returns only mapping)
GRANT ALL ON public.tenant_domains TO service_role;

-- RLS
ALTER TABLE public.tenant_domains ENABLE ROW LEVEL SECURITY;

-- Tenants can read their company's domains.
CREATE POLICY "tenant_domains_select_member"
  ON public.tenant_domains FOR SELECT
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

-- Tenants can insert domains for their company.
CREATE POLICY "tenant_domains_insert_member"
  ON public.tenant_domains FOR INSERT
  TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

-- Tenants can update domains for their company.
CREATE POLICY "tenant_domains_update_member"
  ON public.tenant_domains FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

-- Tenants can remove domains for their company.
CREATE POLICY "tenant_domains_delete_member"
  ON public.tenant_domains FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

-- Super-admins can do anything.
CREATE POLICY "tenant_domains_super_admin_all"
  ON public.tenant_domains FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- updated_at trigger
DROP TRIGGER IF EXISTS tenant_domains_touch ON public.tenant_domains;
CREATE TRIGGER tenant_domains_touch
  BEFORE UPDATE ON public.tenant_domains
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Edge lookup: returns { allowed, company_id, slug } for a hostname.
-- Callable by anon (edge) — exposes only the mapping, never tokens.
CREATE OR REPLACE FUNCTION public.tenant_domain_edge_check(_hostname text)
RETURNS TABLE (allowed boolean, company_id uuid, slug text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (td.status IN ('verified','active')) AS allowed,
    td.company_id,
    c.slug
  FROM public.tenant_domains td
  JOIN public.companies c ON c.id = td.company_id
  WHERE td.hostname = lower(_hostname)
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.tenant_domain_edge_check(text) TO anon, authenticated, service_role;

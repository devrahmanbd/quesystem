
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS custom_domain_verify_token text,
  ADD COLUMN IF NOT EXISTS custom_domain_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS custom_domain_status text NOT NULL DEFAULT 'unconfigured';

CREATE UNIQUE INDEX IF NOT EXISTS companies_custom_domain_lower_idx
  ON public.companies (lower(custom_domain))
  WHERE custom_domain IS NOT NULL;

-- Public anon read of (slug, custom_domain) for host resolution already covered
-- by existing select policies on companies. No new policies needed.

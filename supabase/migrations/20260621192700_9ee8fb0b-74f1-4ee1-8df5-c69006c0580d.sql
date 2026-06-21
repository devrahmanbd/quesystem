ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS secondary_color text,
  ADD COLUMN IF NOT EXISTS font_heading text,
  ADD COLUMN IF NOT EXISTS font_body text,
  ADD COLUMN IF NOT EXISTS custom_css text,
  ADD COLUMN IF NOT EXISTS custom_domain text,
  ADD COLUMN IF NOT EXISTS template_key text NOT NULL DEFAULT 'editorial';

CREATE UNIQUE INDEX IF NOT EXISTS companies_custom_domain_unique
  ON public.companies (lower(custom_domain))
  WHERE custom_domain IS NOT NULL;

-- Allow public read of the custom_domain → slug mapping for tenant routing.
DROP POLICY IF EXISTS "Public can resolve published companies by domain" ON public.companies;
CREATE POLICY "Public can resolve published companies by domain"
  ON public.companies FOR SELECT
  TO anon
  USING (is_published = true);
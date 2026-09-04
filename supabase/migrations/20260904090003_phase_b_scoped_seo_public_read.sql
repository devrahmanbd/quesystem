-- Phase B (TODO.md step 17) — scope public read of SEO rows to published companies.
--
-- Found by the cross-tenant RLS suite: seo_meta / seo_settings / seo_redirects
-- carried blanket public-read policies (`USING (true)`), so any visitor could
-- read unpublished tenants' SEO configuration. Published tenants must stay
-- publicly readable (the public site renders meta through the anon path), so
-- the navigation-policy pattern applies: public read requires the owning
-- company to be published and not suspended. Platform rows (company_id NULL)
-- remain publicly readable — they describe QUE itself.
--
-- Tenant/super-admin manage policies are untouched.

DROP POLICY IF EXISTS "seo_meta public read" ON public.seo_meta;
CREATE POLICY "seo_meta public read" ON public.seo_meta FOR SELECT USING (
  company_id IS NULL
  OR EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = seo_meta.company_id AND c.is_published AND NOT c.is_suspended
  )
);

DROP POLICY IF EXISTS "seo_redirects public read" ON public.seo_redirects;
CREATE POLICY "seo_redirects public read" ON public.seo_redirects FOR SELECT USING (
  company_id IS NULL
  OR EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = seo_redirects.company_id AND c.is_published AND NOT c.is_suspended
  )
);

DROP POLICY IF EXISTS "seo_settings public read" ON public.seo_settings;
CREATE POLICY "seo_settings public read" ON public.seo_settings FOR SELECT USING (
  company_id IS NULL
  OR EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = seo_settings.company_id AND c.is_published AND NOT c.is_suspended
  )
);

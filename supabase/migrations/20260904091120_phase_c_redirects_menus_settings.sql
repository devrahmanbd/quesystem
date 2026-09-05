-- Phase C (TODO.md steps 36–38) — redirects + 404 monitor, navigation menus, content settings.
--
-- 36. seo_redirects gains the active flag and authorship (table + scoped
--     public-read policy already exist from 20260904090003); not_found_log
--     records 404 traffic per company for the one-click "create redirect"
--     flow (§U6.8).
-- 37. nav_menus + nav_menu_items: named, ordered, nestable menus replacing
--     the single flat `navigation` table for new work. Write authority:
--     menus.manage. Public read: published tenants only (navigation policy
--     pattern).
-- 38. content_settings: the per-company site settings carrier the schema
--     dictionary identified as missing — homepage/blog-index pointers,
--     permalink structure, identity, social. One row per company.

-- ============ 36. redirects + 404 monitor ============
ALTER TABLE public.seo_redirects
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS seo_redirects_active_idx
  ON public.seo_redirects (company_id, from_path) WHERE active;

-- Authority split (step 18): redirects are global SEO configuration, so the
-- legacy membership-based manage policy is replaced with the seo.manage
-- capability — content editors keep per-object meta, not redirect authority.
DROP POLICY IF EXISTS "seo_redirects tenants manage" ON public.seo_redirects;
CREATE POLICY "seo_redirects seo manage" ON public.seo_redirects FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'seo.manage', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'seo.manage', company_id));

CREATE TABLE IF NOT EXISTS public.not_found_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  path text NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, path)
);
CREATE INDEX IF NOT EXISTS not_found_log_hits_idx
  ON public.not_found_log (company_id, hits DESC);

GRANT SELECT, INSERT, UPDATE ON public.not_found_log TO service_role;
GRANT SELECT ON public.not_found_log TO authenticated;
ALTER TABLE public.not_found_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "not_found_log tenants read" ON public.not_found_log FOR SELECT TO authenticated USING (
  public.has_permission(auth.uid(), 'seo.manage', company_id)
);

-- Upsert helper for the 404 logger (edge/anon-safe via service role only).
CREATE OR REPLACE FUNCTION public.record_not_found(_company_id uuid, _path text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.not_found_log (company_id, path) VALUES (_company_id, _path)
  ON CONFLICT (company_id, path)
  DO UPDATE SET hits = not_found_log.hits + 1, last_seen = now();
$$;
REVOKE ALL ON FUNCTION public.record_not_found(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_not_found(uuid, text) TO service_role;

-- ============ 37. navigation menus ============
CREATE TABLE IF NOT EXISTS public.nav_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);

CREATE TABLE IF NOT EXISTS public.nav_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.nav_menus(id) ON DELETE CASCADE,
  label text NOT NULL,
  target_type text NOT NULL DEFAULT 'custom' CHECK (target_type IN ('page', 'post', 'custom')),
  target_id uuid,
  href text,
  parent_id uuid REFERENCES public.nav_menu_items(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nav_menu_items_menu_idx
  ON public.nav_menu_items (menu_id, position);

GRANT SELECT ON public.nav_menus, public.nav_menu_items TO authenticated;
-- Write grants so the menus.manage RLS policies decide authority.
GRANT INSERT, UPDATE, DELETE ON public.nav_menus, public.nav_menu_items TO authenticated;
GRANT ALL ON public.nav_menus, public.nav_menu_items TO service_role;
ALTER TABLE public.nav_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nav_menu_items ENABLE ROW LEVEL SECURITY;

-- Public read: published tenants only (the navigation-policy pattern).
CREATE POLICY "nav_menus public read" ON public.nav_menus FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.companies c
          WHERE c.id = company_id AND c.is_published AND NOT c.is_suspended)
);
CREATE POLICY "nav_menus members manage" ON public.nav_menus FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'menus.manage', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'menus.manage', company_id));
CREATE POLICY "nav_menu_items public read" ON public.nav_menu_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.nav_menus m JOIN public.companies c ON c.id = m.company_id
          WHERE m.id = menu_id AND c.is_published AND NOT c.is_suspended)
);
CREATE POLICY "nav_menu_items members manage" ON public.nav_menu_items FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'menus.manage',
           (SELECT company_id FROM public.nav_menus WHERE id = menu_id)))
  WITH CHECK (public.has_permission(auth.uid(), 'menus.manage',
           (SELECT company_id FROM public.nav_menus WHERE id = menu_id)));

-- ============ 38. content settings ============
CREATE TABLE IF NOT EXISTS public.content_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  site_title text,
  tagline text,
  logo_media_id uuid REFERENCES public.media_assets(id) ON DELETE SET NULL,
  favicon_media_id uuid REFERENCES public.media_assets(id) ON DELETE SET NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  permalink_structure text NOT NULL DEFAULT 'post_name'
    CHECK (permalink_structure IN ('post_name', 'post_id')),
  home_page_id uuid REFERENCES public.pages(id) ON DELETE SET NULL,
  blog_index_id uuid REFERENCES public.pages(id) ON DELETE SET NULL,
  social jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.content_settings TO authenticated, anon;
GRANT ALL ON public.content_settings TO service_role;
ALTER TABLE public.content_settings ENABLE ROW LEVEL SECURITY;

-- Public read for published tenants (the public renderer needs site identity);
-- members read via workspace; writes: owner or super_admin.
CREATE POLICY "content_settings public read" ON public.content_settings FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.companies c
          WHERE c.id = company_id AND c.is_published AND NOT c.is_suspended)
);
CREATE POLICY "content_settings members read" ON public.content_settings FOR SELECT TO authenticated USING (
  public.is_company_member(company_id, auth.uid())
);
CREATE POLICY "content_settings owner write" ON public.content_settings FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin')
  );

CREATE TRIGGER content_settings_touch BEFORE UPDATE ON public.content_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Write grants for content_settings (declared here, AFTER the CREATE TABLE —
-- a grant naming a not-yet-created table dies on fresh applies; lesson from
-- the step-46 rehearsal: grants must follow their DDL).
GRANT INSERT, UPDATE, DELETE ON public.content_settings TO authenticated;

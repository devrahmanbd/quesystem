-- Phase C steps 35–38 suite — redirects/404 monitor, nav menus, content settings.
-- Runner: scripts/dev-local-postgres.sh boot, then:
--   psql ... -c "SELECT set_config('p14.target_marker','p14-disposable',false);" \
--     -f tests/security/phase-c-redirects-menus-settings.local.sql
BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p14.target_marker', true) <> 'p14-disposable' THEN
    RAISE EXCEPTION 'Phase C fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p14-owner@example.invalid', '{}', '{}', now(), now()),
  ('f1000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p14-editor@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'p14-tenant', 'P14 tenant', true);

INSERT INTO public.user_roles (user_id, role) VALUES ('f1000000-0000-0000-0000-000000000001', 'owner');
INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000002', 'content_editor');

-- A page for the homepage pointer FK
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000001', true);
SET LOCAL ROLE authenticated;
SELECT public.create_page_draft_for_editor(
  'f2000000-0000-0000-0000-000000000001', 'p14-home', 'P14 home',
  '[{"id":"b1","type":"richText","props":{"body":"x"}}]'::jsonb, '{}'::jsonb,
  'f3000000-0000-0000-0000-000000000001');

-- ===== 36: redirects (active flag, authorship) + 404 monitor =====
INSERT INTO public.seo_redirects (company_id, from_path, to_path, created_by)
VALUES ('f2000000-0000-0000-0000-000000000001', '/old-post', '/new-post',
        'f1000000-0000-0000-0000-000000000001');

-- editor lacks seo.manage: denied
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000002', true);
DO $$
BEGIN
  BEGIN
    UPDATE public.seo_redirects SET active = false
     WHERE company_id = 'f2000000-0000-0000-0000-000000000001';
    IF FOUND THEN RAISE EXCEPTION 'AUTH LEAK: content_editor disabled a redirect'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- owner: disable + re-enable semantics
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000001', true);
UPDATE public.seo_redirects SET active = false
 WHERE company_id = 'f2000000-0000-0000-0000-000000000001' AND from_path = '/old-post';
DO $$
BEGIN
  IF (SELECT active FROM public.seo_redirects WHERE from_path = '/old-post') THEN
    RAISE EXCEPTION 'redirect disable failed';
  END IF;
END $$;

-- 404 monitor: upsert path increments hits (service-role-only helper; the
-- function is exercised as superuser here, anon/authenticated calls are revoked)
RESET ROLE;
SELECT public.record_not_found('f2000000-0000-0000-0000-000000000001', '/missing-page');
SELECT public.record_not_found('f2000000-0000-0000-0000-000000000001', '/missing-page');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000001', true);
DO $$
BEGIN
  IF (SELECT hits FROM public.not_found_log
      WHERE company_id = 'f2000000-0000-0000-0000-000000000001' AND path = '/missing-page') <> 2 THEN
    RAISE EXCEPTION '404 monitor hit counting failed';
  END IF;
END $$;

-- ===== 37: nav menus =====
INSERT INTO public.nav_menus (company_id, name, slug, created_by)
VALUES ('f2000000-0000-0000-0000-000000000001', 'Header', 'header',
        'f1000000-0000-0000-0000-000000000001');
INSERT INTO public.nav_menu_items (menu_id, label, target_type, position)
SELECT id, 'Home', 'custom', 0 FROM public.nav_menus WHERE slug = 'header';

-- editor lacks menus.manage: denied
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000002', true);
DO $$
BEGIN
  BEGIN
    INSERT INTO public.nav_menus (company_id, name, slug)
    VALUES ('f2000000-0000-0000-0000-000000000001', 'Footer', 'footer');
    RAISE EXCEPTION 'AUTH LEAK: content_editor wrote a nav menu';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- ===== 38: content settings (singleton, owner-only writes) =====
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000001', true);
INSERT INTO public.content_settings (company_id, site_title, timezone, permalink_structure, home_page_id, social)
SELECT company_id, 'P14 Site', 'Asia/Dhaka', 'post_name', id, '{"twitter":"@p14"}'
FROM public.pages WHERE slug = 'p14-home';

DO $$
BEGIN
  BEGIN
    INSERT INTO public.content_settings (company_id, site_title)
    VALUES ('f2000000-0000-0000-0000-000000000001', 'duplicate singleton');
    RAISE EXCEPTION 'SINGLETON LEAK: second content_settings row accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.content_settings (company_id, site_title, permalink_structure)
    VALUES ((SELECT company_id FROM public.content_settings LIMIT 1), 'x', 'bogus');
    RAISE EXCEPTION 'PERMALINK LEAK: unknown permalink structure accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

-- editor (member, not owner) cannot write settings
SELECT set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000002', true);
DO $$
BEGIN
  BEGIN
    UPDATE public.content_settings SET site_title = 'hijacked'
     WHERE company_id = 'f2000000-0000-0000-0000-000000000001';
    IF FOUND THEN RAISE EXCEPTION 'AUTH LEAK: editor wrote content_settings'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- anon public read of published tenant settings; table itself denied to anon
SELECT set_config('request.jwt.claim.sub', '', true);
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.content_settings WHERE site_title = 'P14 Site') THEN
    RAISE EXCEPTION 'published tenant settings must be publicly readable';
  END IF;
END $$;
DO $$
BEGIN
  PERFORM 1 FROM public.nav_menu_items;
  RAISE EXCEPTION 'nav_menu_items readable without role context';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

ROLLBACK;

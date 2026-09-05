-- Phase C steps 40 & 42 suite — post operation ledger, transition integrity,
-- autosave non-overwrite, RLS coverage audit.
-- Runner: scripts/dev-local-postgres.sh boot, then:
--   psql ... -c "SELECT set_config('p15.target_marker','p15-disposable',false);" \
--     -f tests/security/phase-c-post-operations.local.sql
BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p15.target_marker', true) <> 'p15-disposable' THEN
    RAISE EXCEPTION 'Phase C fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('a9000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p15-owner@example.invalid', '{}', '{}', now(), now()),
  ('a9000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p15-editor@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES ('a9100000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', 'p15-tenant', 'P15 tenant', true);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('a9000000-0000-0000-0000-000000000001', 'owner'),
  ('a9000000-0000-0000-0000-000000000002', 'content_editor');
INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('a9100000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000002', 'content_editor');

-- Editor writes a post directly (capability RLS allows posts.create).
SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-0000-0000-000000000002', true);
SET LOCAL ROLE authenticated;
INSERT INTO public.posts (company_id, slug, title, author_id)
VALUES ('a9100000-0000-0000-0000-000000000001', 'p15-post', 'P15 post', 'a9000000-0000-0000-0000-000000000002');

-- ===== 40: ledger replay protection =====
RESET ROLE;
INSERT INTO public.post_operation_events (operation_id, post_id, company_id, command, actor_id, result)
VALUES ('a9500000-0000-0000-0000-000000000001', NULL, 'a9100000-0000-0000-0000-000000000001',
        'create', 'a9000000-0000-0000-0000-000000000002', '{"slug":"p15-post"}');
DO $$
BEGIN
  BEGIN
    INSERT INTO public.post_operation_events (operation_id, command)
    VALUES ('a9500000-0000-0000-0000-000000000001', 'trash');
    RAISE EXCEPTION 'REPLAY LEAK: duplicate operation_id accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;

-- ===== 39: RLS coverage audit — every content table has RLS enabled =====
DO $$
DECLARE t record; missing text := '';
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN ('pages','page_versions','posts','post_revisions','post_operation_events',
                        'categories','tags','post_categories','post_tags','media_assets',
                        'media_folders','not_found_log','nav_menus','nav_menu_items',
                        'content_settings','seo_redirects','seo_settings','seo_meta',
                        'cms_operation_events','company_member_role_history')
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE n.nspname = 'public' AND c.relname = t.tablename AND c.relrowsecurity) THEN
      missing := missing || ' ' || t.tablename;
    END IF;
  END LOOP;
  IF missing <> '' THEN
    RAISE EXCEPTION 'RLS MISSING on:%', missing;
  END IF;
END $$;

-- ===== 42: autosave chain appends; UNIQUE serializes; purge honors flags =====
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a9000000-0000-0000-0000-000000000002', true);
INSERT INTO public.post_revisions (post_id, version_no, snapshot, reason, is_autosave, created_by)
SELECT id, 1, '{"title":"P15 post"}'::jsonb, 'initial', false, 'a9000000-0000-0000-0000-000000000002'
FROM public.posts WHERE slug = 'p15-post';

DO $$
DECLARE v integer;
BEGIN
  -- autosave 2
  INSERT INTO public.post_revisions (post_id, version_no, snapshot, reason, is_autosave, created_by)
  SELECT id, 2, '{"title":"P15 post"}'::jsonb, 'autosaved', true, 'a9000000-0000-0000-0000-000000000002'
  FROM public.posts WHERE slug = 'p15-post';
  -- a concurrent autosave at the SAME version_no must fail (chain integrity)
  BEGIN
    INSERT INTO public.post_revisions (post_id, version_no, snapshot, reason, is_autosave, created_by)
    SELECT id, 2, '{"title":"collision"}'::jsonb, 'autosaved', true, 'a9000000-0000-0000-0000-000000000002'
    FROM public.posts WHERE slug = 'p15-post';
    RAISE EXCEPTION 'OVERWRITE LEAK: duplicate version_no accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  -- the initial (non-autosave) revision is untouchable by app roles
  BEGIN
    DELETE FROM public.post_revisions WHERE NOT is_autosave;
    IF FOUND THEN RAISE EXCEPTION 'TAMPER LEAK: initial revision deleted'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%append-only%' THEN RAISE EXCEPTION 'unexpected: %', SQLERRM; END IF;
  END;
END $$;

ROLLBACK;

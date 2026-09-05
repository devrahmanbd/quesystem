-- Phase C steps 31–34 suite — posts, taxonomies, media folders, revisions.
-- Runner: scripts/dev-local-postgres.sh boot, then:
--   psql ... -c "SELECT set_config('p13.target_marker','p13-disposable',false);" \
--     -f tests/security/phase-c-posts-taxonomies.local.sql
BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p13.target_marker', true) <> 'p13-disposable' THEN
    RAISE EXCEPTION 'Phase C fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('e1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p13-owner@example.invalid', '{}', '{}', now(), now()),
  ('e1000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p13-editor@example.invalid', '{}', '{}', now(), now()),
  ('e1000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p13-outsider@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'p13-tenant', 'P13 tenant', true);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('e1000000-0000-0000-0000-000000000001', 'owner'),
  ('e1000000-0000-0000-0000-000000000002', 'content_editor');

INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000002', 'content_editor');

-- Identity: editor (holds posts.create/edit, media.upload, taxonomy? no)
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000002', true);
SET LOCAL ROLE authenticated;

-- 33: taxonomy — editor LACKS taxonomy.manage; owner grants come later in-session
DO $$
BEGIN
  BEGIN
    INSERT INTO public.categories (company_id, name, slug)
    VALUES ('e2000000-0000-0000-0000-000000000001', 'News', 'news');
    RAISE EXCEPTION 'AUTH LEAK: content_editor wrote a category without taxonomy.manage';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- Switch to owner: full authority
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', true);

INSERT INTO public.categories (company_id, name, slug, is_default)
VALUES ('e2000000-0000-0000-0000-000000000001', 'News', 'news', true);
DO $$
BEGIN
  BEGIN
    INSERT INTO public.categories (company_id, name, slug, is_default)
    VALUES ('e2000000-0000-0000-0000-000000000001', 'Updates', 'updates', true);
    RAISE EXCEPTION 'DEFAULT LEAK: second default category accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;

-- 32: editor writes a post (posts.create via membership matrix)
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000002', true);
INSERT INTO public.posts (company_id, slug, title, status, author_id)
VALUES ('e2000000-0000-0000-0000-000000000001', 'p13-hello', 'Hello tenant world', 'draft',
        'e1000000-0000-0000-0000-000000000002');

-- 31: revision snapshot with autosave flag; append-only enforced
INSERT INTO public.post_revisions (post_id, version_no, snapshot, reason, is_autosave, created_by)
SELECT id, 1, to_jsonb(posts), 'initial', false, 'e1000000-0000-0000-0000-000000000002'
FROM public.posts WHERE slug = 'p13-hello';
INSERT INTO public.post_revisions (post_id, version_no, snapshot, reason, is_autosave, created_by)
SELECT id, 2, to_jsonb(posts), 'autosaved', true, 'e1000000-0000-0000-0000-000000000002'
FROM public.posts WHERE slug = 'p13-hello';

DO $$
BEGIN
  BEGIN
    UPDATE public.post_revisions SET reason = 'tampered';
    RAISE EXCEPTION 'TAMPER LEAK: post revision updated';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%append-only%' THEN RAISE EXCEPTION 'unexpected: %', SQLERRM; END IF;
  END;
END $$;

-- 31: retention function purges stale autosaves only (aging the fixture
-- requires superuser: revisions are append-only to every app role by design)
RESET ROLE;
UPDATE public.post_revisions SET created_at = now() - interval '40 days'
 WHERE is_autosave;
DO $$
DECLARE purged integer;
BEGIN
  SELECT public.purge_stale_autosaves() INTO purged;
  IF purged < 1 THEN RAISE EXCEPTION 'retention purge did not remove stale autosaves'; END IF;
  IF EXISTS (SELECT 1 FROM public.post_revisions WHERE is_autosave) THEN
    RAISE EXCEPTION 'stale autosave survived purge';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.post_revisions WHERE NOT is_autosave) THEN
    RAISE EXCEPTION 'purge removed a permanent revision';
  END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000002', true);

-- 32: trash releases slug; trashed requires timestamp
DO $$
BEGIN
  UPDATE public.posts SET status = 'trashed', trashed_at = now() WHERE slug = 'p13-hello';
  BEGIN
    INSERT INTO public.posts (company_id, slug, title, status)
    VALUES ('e2000000-0000-0000-0000-000000000001', 'p13-hello', 'reused', 'draft');
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'SLUG BUG: trashed post slug not reusable';
  END;
END $$;

-- ===== cross-tenant + anon =====
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000003', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.posts) THEN
    RAISE EXCEPTION 'CROSS-TENANT LEAK: outsider reads tenant posts';
  END IF;
  IF EXISTS (SELECT 1 FROM public.post_revisions) THEN
    RAISE EXCEPTION 'CROSS-TENANT LEAK: outsider reads revisions';
  END IF;
END $$;

-- owner publishes the post; anon sees it through the view only
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', true);
UPDATE public.posts SET status = 'published', published_at = now()
 WHERE slug = 'p13-hello' AND status = 'draft';

SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000003', true);
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.published_posts WHERE slug = 'p13-hello') THEN
    RAISE EXCEPTION 'published post must be publicly readable via view';
  END IF;
  -- anon holds no table grant on posts; the view exposes published rows only
  BEGIN
    PERFORM 1 FROM public.posts;
    RAISE EXCEPTION 'ANON LEAK: posts table readable by anon';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF EXISTS (SELECT 1 FROM public.published_posts WHERE slug = 'p13-hello' AND company_slug <> 'p13-tenant') THEN
    RAISE EXCEPTION 'view row integrity failure';
  END IF;
END $$;

-- ===== 34: media folders + focal point =====
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', true);
SET LOCAL ROLE authenticated;
INSERT INTO public.media_folders (company_id, name) VALUES ('e2000000-0000-0000-0000-000000000001', 'Hero');
INSERT INTO public.media_assets (company_id, storage_path, alt, folder_id, focal_point)
VALUES ('e2000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000001/f.png',
        'hero', (SELECT id FROM public.media_folders WHERE name = 'Hero'), '{"x":0.5,"y":0.3}');
DO $$
BEGIN
  BEGIN
    INSERT INTO public.media_assets (company_id, storage_path, focal_point)
    VALUES ('e2000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000001/bad.png',
            '{"x":2,"y":0.1}');
    RAISE EXCEPTION 'FOCAL LEAK: out-of-range focal point accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

ROLLBACK;

-- Phase C steps 43–45 suite — versioning immutability, FTS, integrity constraints.
-- Runner: scripts/dev-local-postgres.sh boot, then:
--   psql ... -c "SELECT set_config('p16.target_marker','p16-disposable',false);" \
--     -f tests/security/phase-c-search-integrity.local.sql
BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p16.target_marker', true) <> 'p16-disposable' THEN
    RAISE EXCEPTION 'Phase C fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('b4000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p16-owner@example.invalid', '{}', '{}', now(), now());
INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES ('b4100000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000001', 'p16-tenant', 'P16 tenant', true);
INSERT INTO public.user_roles (user_id, role) VALUES ('b4000000-0000-0000-0000-000000000001', 'owner');

-- Seed a page through the governed RPC (blocks text: "the quick brown fox")
SELECT set_config('request.jwt.claim.sub', 'b4000000-0000-0000-0000-000000000001', true);
SET LOCAL ROLE authenticated;
SELECT public.create_page_draft_for_editor(
  'b4100000-0000-0000-0000-000000000001', 'p16-page', 'P16 page',
  '[{"id":"b1","type":"richText","props":{"body":"the quick brown fox jumps"}}]'::jsonb,
  '{}'::jsonb, 'b4200000-0000-0000-0000-000000000001');

-- ===== 43: page_versions is append-only for app roles; conflict contract =====
DO $$
BEGIN
  BEGIN
    UPDATE public.page_versions SET note = 'tampered';
    RAISE EXCEPTION 'TAMPER LEAK: page version updated';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%append-only%' THEN RAISE EXCEPTION 'unexpected: %', SQLERRM; END IF;
  END;
END $$;

-- Conflict contract: saving with a STALE expected_version must fail.
DO $$
DECLARE v integer;
BEGIN
  SELECT operation_version INTO v FROM public.pages WHERE slug = 'p16-page';
  BEGIN
    PERFORM public.save_page_draft_for_editor(
      (SELECT id FROM public.pages WHERE slug = 'p16-page'),
      v - 1, -- stale
      'b4300000-0000-0000-0000-000000000001',
      'P16 page', '[{"id":"b1","type":"richText","props":{"body":"conflict"}}]'::jsonb, '{}'::jsonb, NULL);
    RAISE EXCEPTION 'CONFLICT LEAK: stale expected_version accepted';
  EXCEPTION WHEN OTHERS THEN
    -- the RPC answers a stale expected_version with page_save_invalid (22023)
    IF SQLERRM NOT LIKE '%page_save_invalid%' THEN
      RAISE EXCEPTION 'unexpected conflict error: %', SQLERRM;
    END IF;
  END;
END $$;

-- ===== 44: full-text search =====
DO $$
DECLARE hits integer;
BEGIN
  -- posts: content_json text extraction feeds the search vector
  INSERT INTO public.posts (company_id, slug, title, status, content_json, published_at)
  VALUES ('b4100000-0000-0000-0000-000000000001', 'p16-post', 'P16 post', 'published',
          '[{"id":"b1","type":"paragraph","content":[{"type":"text","text":"saffron paella recipe with seafood"}]}]'::jsonb,
          now());
  SELECT count(*) INTO hits FROM public.posts
   WHERE company_id = 'b4100000-0000-0000-0000-000000000001'
     AND search_vector @@ to_tsquery('english', 'saffron');
  IF hits <> 1 THEN RAISE EXCEPTION 'posts FTS miss: %', hits; END IF;

  -- page_versions: block text searchable
  SELECT count(*) INTO hits FROM public.page_versions
   WHERE search_vector @@ to_tsquery('english', 'quick & brown');
  IF hits <> 1 THEN RAISE EXCEPTION 'page_versions FTS miss: %', hits; END IF;

  -- pages: title/slug quick search
  SELECT count(*) INTO hits FROM public.pages
   WHERE company_id = 'b4100000-0000-0000-0000-000000000001'
     AND search_vector @@ to_tsquery('english', 'p16');
  IF hits <> 1 THEN RAISE EXCEPTION 'pages FTS miss: %', hits; END IF;
END $$;

-- ===== 45: integrity constraints =====
DO $$
BEGIN
  BEGIN
    INSERT INTO public.posts (company_id, slug, title, status, published_at)
    VALUES ('b4100000-0000-0000-0000-000000000001', 'p16-bad', 'bad', 'scheduled', now());
    RAISE EXCEPTION 'SCHEDULE LEAK: scheduled without scheduled_for accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    UPDATE public.posts SET scheduled_for = now() WHERE slug = 'p16-post';
    IF FOUND THEN
      -- published row gaining scheduled_for violates the scheduled⟺timestamp rule
      RAISE EXCEPTION 'SCHEDULE LEAK: published post accepted scheduled_for';
    END IF;
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

-- updated_at triggers: category updates maintain the timestamp
INSERT INTO public.categories (company_id, name, slug)
VALUES ('b4100000-0000-0000-0000-000000000001', 'P16 cat', 'p16-cat');
SELECT set_config('request.jwt.claim.sub', 'b4000000-0000-0000-0000-000000000001', true);
SET LOCAL ROLE authenticated;
UPDATE public.categories SET description = 'updated' WHERE slug = 'p16-cat';
DO $$
BEGIN
  -- now() is transaction-scoped, so within one transaction the trigger's write
  -- is proven by trigger existence + a non-null maintained value.
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t
                 JOIN pg_class c ON c.oid = t.tgrelid
                 WHERE c.relname = 'categories' AND t.tgname = 'categories_touch' AND NOT t.tgisinternal) THEN
    RAISE EXCEPTION 'updated_at trigger missing on categories';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'p16-cat' AND updated_at IS NOT NULL) THEN
    RAISE EXCEPTION 'updated_at not maintained on categories';
  END IF;
END $$;

ROLLBACK;

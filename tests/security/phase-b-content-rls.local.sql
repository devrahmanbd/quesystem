-- Phase B cross-tenant RLS suite (TODO.md step 17).
-- Runner: scripts/run-p11-content-rls-local.sh (disposable loopback target only).
-- Identity switching happens at TOP LEVEL (SET LOCAL ROLE + jwt claim) — plpgsql
-- DO blocks cannot switch roles, so each scenario is its own flat section.

BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p11.target_marker', true) <> 'p11-disposable' THEN
    RAISE EXCEPTION 'Phase B RLS fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('c1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p11-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('c1000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p11-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('c1000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p11-editor-a@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'p11-tenant-a', 'P11 tenant A', true),
  ('c2000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'p11-tenant-b', 'P11 tenant B', false);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('c1000000-0000-0000-0000-000000000001', 'owner'),
  ('c1000000-0000-0000-0000-000000000002', 'owner'),
  ('c1000000-0000-0000-0000-000000000003', 'content_editor')
ON CONFLICT DO NOTHING;

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', 'content_editor');

-- Seed company A content through the owner's governed RPC path.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-000000000001', true);
SELECT public.create_page_draft_for_editor(
  'c2000000-0000-0000-0000-000000000001', 'p11-draft-a', 'Tenant A draft',
  '[{"id":"b1","type":"richText","props":{"body":"hello"}}]'::jsonb, '{}'::jsonb,
  'c3000000-0000-0000-0000-000000000001');
RESET ROLE;

INSERT INTO public.media_assets (company_id, storage_path, mime_type, alt)
VALUES ('c2000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001/p11.png', 'image/png', 'secret alt');
INSERT INTO public.forms (company_id, name, slug) VALUES ('c2000000-0000-0000-0000-000000000001', 'P11 form', 'p11-form');
INSERT INTO public.form_submissions (company_id, form_id, name, email)
SELECT company_id, id, 'Leady', 'leady@example.invalid' FROM public.forms WHERE slug = 'p11-form';
INSERT INTO public.navigation (company_id, label, href) VALUES ('c2000000-0000-0000-0000-000000000001', 'Tenant A nav', '/internal');
INSERT INTO public.seo_settings (company_id, site_name) VALUES
  ('c2000000-0000-0000-0000-000000000001', 'A site'),
  ('c2000000-0000-0000-0000-000000000002', 'B draft site');

-- ============================================================
-- Scenario 1: company B's owner (global 'owner' role) vs company A.
-- This is the leak class the scoped has_permission migration fixed.
-- ============================================================
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-000000000002', true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.pages WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'CROSS-TENANT LEAK: owner B can select company A pages';
  END IF;
  IF EXISTS (SELECT 1 FROM public.page_versions pv JOIN public.pages p ON p.id = pv.page_id
             WHERE p.company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'CROSS-TENANT LEAK: owner B can select company A page_versions';
  END IF;
  IF EXISTS (SELECT 1 FROM public.media_assets WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'CROSS-TENANT LEAK: owner B can select company A media';
  END IF;
  IF EXISTS (SELECT 1 FROM public.form_submissions) THEN
    RAISE EXCEPTION 'CROSS-TENANT LEAK: owner B can read submissions of another tenant';
  END IF;
  -- published-company SEO rows are public by design; assert B's own unpublished
  -- tenant rows stay visible to him (anon denial is covered in scenario 2).
  IF NOT EXISTS (SELECT 1 FROM public.seo_settings WHERE company_id = 'c2000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'owner B lost access to own seo_settings';
  END IF;
END $$;

DO $$
BEGIN
  UPDATE public.media_assets SET alt = 'tampered'
   WHERE company_id = 'c2000000-0000-0000-0000-000000000001';
  IF FOUND THEN RAISE EXCEPTION 'CROSS-TENANT LEAK: owner B updated company A media'; END IF;
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  INSERT INTO public.navigation (company_id, label, href)
  VALUES ('c2000000-0000-0000-0000-000000000001', 'Injected', '/x');
  RAISE EXCEPTION 'CROSS-TENANT LEAK: owner B wrote company A navigation';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- ============================================================
-- Scenario 2: anonymous.
-- ============================================================
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);

DO $$
BEGIN
  -- anon has NO table grant on pages/page_versions (governed migration revoked it);
  -- public reads go through the published_pages view, which holds drafts back.
  IF EXISTS (SELECT 1 FROM public.published_pages WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'ANON LEAK: draft page visible through published_pages';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.forms WHERE slug = 'p11-form') THEN
    RAISE EXCEPTION 'active forms must stay publicly readable';
  END IF;
  -- anon holds no SELECT grant on form_submissions: denial is at the grant layer
  BEGIN
    PERFORM 1 FROM public.form_submissions;
    RAISE EXCEPTION 'ANON LEAK: form submissions readable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF NOT EXISTS (SELECT 1 FROM public.navigation WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'published tenant navigation must be publicly readable';
  END IF;
  IF EXISTS (SELECT 1 FROM public.navigation WHERE company_id = 'c2000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'ANON LEAK: unpublished tenant navigation readable';
  END IF;
  IF EXISTS (SELECT 1 FROM public.seo_settings WHERE company_id = 'c2000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'ANON LEAK: unpublished tenant seo_settings readable';
  END IF;
  IF EXISTS (SELECT 1 FROM public.seo_meta WHERE company_id = 'c2000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'ANON LEAK: unpublished tenant seo_meta readable';
  END IF;
END $$;

-- ============================================================
-- Scenario 3: company A members keep legitimate access.
-- ============================================================
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-000000000001', true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pages WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'owner A lost access to own draft page';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.media_assets WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'owner A lost access to own media';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.seo_settings WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'owner A lost access to own seo_settings';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-000000000003', true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pages WHERE company_id = 'c2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'content_editor A lost access to own company draft';
  END IF;
END $$;

ROLLBACK;

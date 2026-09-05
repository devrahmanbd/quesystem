-- Phase C pages-canonical suite (TODO.md steps 29–30).
-- Runner: scripts/dev-local-postgres.sh boot, then:
--   psql ... -c "SELECT set_config('p12.target_marker','p12-disposable',false);" -f tests/security/phase-c-pages-canonical.local.sql
BEGIN;
SET LOCAL statement_timeout = '15s';
DO $$
BEGIN
  IF current_setting('p12.target_marker', true) <> 'p12-disposable' THEN
    RAISE EXCEPTION 'Phase C fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('d1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p12-owner@example.invalid', '{}', '{}', now(), now());
INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'p12-tenant', 'P12 tenant', false);
INSERT INTO public.user_roles (user_id, role) VALUES ('d1000000-0000-0000-0000-000000000001', 'owner');

SELECT set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000001', true);
SET LOCAL ROLE authenticated;
SELECT public.create_page_draft_for_editor(
  'd2000000-0000-0000-0000-000000000001', 'p12-home', 'P12 home',
  '[{"id":"b1","type":"richText","props":{"body":"x"}}]'::jsonb, '{}'::jsonb,
  'd3000000-0000-0000-0000-000000000001');
RESET ROLE;
DO $$
BEGIN
  IF (SELECT count(*) FROM information_schema.columns
      WHERE table_name='pages' AND column_name IN ('parent_id','menu_order','template','trashed_at','slug_history','created_by','updated_by')) <> 7 THEN
    RAISE EXCEPTION 'canonical columns missing';
  END IF;
  BEGIN
    INSERT INTO public.pages (company_id, slug, title, status)
    VALUES ('d2000000-0000-0000-0000-000000000001', 'p12-home', 'dup', 'draft');
    RAISE EXCEPTION 'SLUG LEAK: duplicate active slug accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  UPDATE public.pages SET status = 'trashed', trashed_at = now()
   WHERE company_id = 'd2000000-0000-0000-0000-000000000001' AND slug = 'p12-home';
  BEGIN
    INSERT INTO public.pages (company_id, slug, title, status)
    VALUES ('d2000000-0000-0000-0000-000000000001', 'p12-home', 'reused', 'draft');
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'SLUG BUG: trashed slug not reusable';
  END;

  BEGIN
    INSERT INTO public.pages (company_id, slug, title, status, template)
    VALUES ('d2000000-0000-0000-0000-000000000001', 'p12-x', 'x', 'draft', 'arbitrary');
    RAISE EXCEPTION 'TEMPLATE LEAK: unknown template accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.pages (company_id, slug, title, status)
    VALUES ('d2000000-0000-0000-0000-000000000001', 'p12-t', 't', 'trashed');
    RAISE EXCEPTION 'TRASH LEAK: trashed without trashed_at accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;

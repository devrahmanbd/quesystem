-- Phase B content-roles authority suite (TODO.md steps 13–14).
-- Runner: scripts/run-p10-content-roles-local.sh (disposable loopback target only).
-- Pattern: tests/security/governed-page-publishing-authority.local.sql —
-- transactional fixture, seeded users, ROLLBACK at the end.

BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p10.target_marker', true) <> 'p10-disposable' THEN
    RAISE EXCEPTION 'Phase B authority fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('b1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p10-owner@example.invalid',   '{}', '{}', now(), now()),
  ('b1000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p10-wadmin@example.invalid', '{}', '{}', now(), now()),
  ('b1000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p10-editor@example.invalid', '{}', '{}', now(), now()),
  ('b1000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'p10-marketing@example.invalid', '{}', '{}', now(), now()),
  ('b1000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'p10-staff@example.invalid',  '{}', '{}', now(), now()),
  ('b1000000-0000-0000-0000-000000000006', 'authenticated', 'authenticated', 'p10-super@example.invalid',  '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'p10-tenant-a', 'P10 tenant A', false),
  ('b2000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000006', 'p10-tenant-b', 'P10 tenant B', false);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'workspace_admin'),
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'content_editor'),
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000004', 'marketing_manager'),
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000005', 'staff');

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('b1000000-0000-0000-0000-000000000001', 'owner'),
  ('b1000000-0000-0000-0000-000000000002', 'workspace_admin'),
  ('b1000000-0000-0000-0000-000000000003', 'content_editor'),
  ('b1000000-0000-0000-0000-000000000004', 'marketing_manager'),
  ('b1000000-0000-0000-0000-000000000005', 'staff'),
  ('b1000000-0000-0000-0000-000000000006', 'super_admin')
ON CONFLICT DO NOTHING;

DO $$
BEGIN
  -- 1. Owner: full content authority including publish and delete.
  IF NOT public.has_permission('b1000000-0000-0000-0000-000000000001', 'pages.publish', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000001', 'posts.delete', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000001', 'seo.manage', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'owner must hold full content authority';
  END IF;

  -- 2. content_editor: drafts yes, publish/delete/global-seo no.
  IF NOT public.has_permission('b1000000-0000-0000-0000-000000000003', 'pages.edit', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000003', 'pages.create', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000003', 'media.upload', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'content_editor must hold the draft vocabulary';
  END IF;
  IF public.has_permission('b1000000-0000-0000-0000-000000000003', 'pages.publish', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000003', 'posts.publish', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000003', 'pages.delete', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000003', 'media.delete', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000003', 'seo.manage', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'content_editor must NOT hold publish/delete/global-seo authority';
  END IF;

  -- 3. marketing_manager: growth vocabulary without pages.
  IF NOT public.has_permission('b1000000-0000-0000-0000-000000000004', 'posts.create', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000004', 'seo.manage', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000004', 'taxonomy.manage', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'marketing_manager must hold posts/seo/taxonomy authority';
  END IF;
  IF public.has_permission('b1000000-0000-0000-0000-000000000004', 'pages.edit', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000004', 'posts.publish', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'marketing_manager must NOT hold pages or publish authority';
  END IF;

  -- 4. workspace_admin: operational configuration incl. menus/themes, no publish.
  IF NOT public.has_permission('b1000000-0000-0000-0000-000000000002', 'menus.manage', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000002', 'themes.manage', 'b2000000-0000-0000-0000-000000000001')
     OR NOT public.has_permission('b1000000-0000-0000-0000-000000000002', 'media.delete', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'workspace_admin must hold operational content authority';
  END IF;
  IF public.has_permission('b1000000-0000-0000-0000-000000000002', 'pages.publish', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'workspace_admin must NOT hold publish authority';
  END IF;

  -- 5. staff: nothing new.
  IF public.has_permission('b1000000-0000-0000-0000-000000000005', 'pages.read', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000005', 'posts.read', 'b2000000-0000-0000-0000-000000000001')
     OR public.has_permission('b1000000-0000-0000-0000-000000000005', 'media.upload', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'staff must not gain content authority';
  END IF;

  -- 6. super_admin short-circuit.
  IF NOT public.has_permission('b1000000-0000-0000-0000-000000000006', 'themes.manage', 'b2000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'super_admin must short-circuit every permission';
  END IF;

  -- 7. Membership lifecycle history: granted rows for all four members.
  IF (SELECT count(*) FROM public.company_member_role_history
      WHERE company_id = 'b2000000-0000-0000-0000-000000000001' AND action = 'granted') <> 4 THEN
    RAISE EXCEPTION 'membership history must record all four grants';
  END IF;

  -- 8. Role change is recorded as 'changed' with previous role.
  UPDATE public.company_members SET role = 'workspace_admin'
   WHERE company_id = 'b2000000-0000-0000-0000-000000000001'
     AND user_id = 'b1000000-0000-0000-0000-000000000005';
  IF NOT EXISTS (SELECT 1 FROM public.company_member_role_history
    WHERE user_id = 'b1000000-0000-0000-0000-000000000005' AND action = 'changed'
      AND previous_role = 'staff' AND role = 'workspace_admin') THEN
    RAISE EXCEPTION 'role change must record changed row with previous role';
  END IF;

  -- 9. Revocation is recorded on delete.
  DELETE FROM public.company_members
   WHERE company_id = 'b2000000-0000-0000-0000-000000000001'
     AND user_id = 'b1000000-0000-0000-0000-000000000005';
  IF NOT EXISTS (SELECT 1 FROM public.company_member_role_history
    WHERE user_id = 'b1000000-0000-0000-0000-000000000005' AND action = 'revoked') THEN
    RAISE EXCEPTION 'member removal must record revoked row';
  END IF;

  -- 10. History is append-only at the storage layer.
  BEGIN
    UPDATE public.company_member_role_history SET reason = 'tampered'
     WHERE user_id = 'b1000000-0000-0000-0000-000000000005' AND action = 'revoked';
    RAISE EXCEPTION 'history rows must not be updatable';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%append-only%' THEN RAISE EXCEPTION 'unexpected history update error: %', SQLERRM; END IF;
  END;
END $$;

ROLLBACK;

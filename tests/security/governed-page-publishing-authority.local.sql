BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
BEGIN
  IF current_setting('p5_target_marker', true) <> 'p5-disposable' THEN
    RAISE EXCEPTION 'Phase 5 authority fixture requires the runner-only disposable target marker';
  END IF;
END $$;

-- All rows below are seed material for this transaction only. The runner accepts
-- an explicitly loopback-only target and ends with ROLLBACK.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('61000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p5-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('61000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p5-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('61000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p5-editor@example.invalid', '{}', '{}', now(), now()),
  ('61000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'p5-publisher@example.invalid', '{}', '{}', now(), now()),
  ('61000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'p5-staff@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', 'p5-governed-a', 'P5 governed tenant A', false),
  ('62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000002', 'p5-governed-b', 'P5 governed tenant B', false);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000003', 'staff'),
  ('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000004', 'staff'),
  ('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000005', 'staff');

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('61000000-0000-0000-0000-000000000001', 'owner'),
  ('61000000-0000-0000-0000-000000000002', 'owner'),
  ('61000000-0000-0000-0000-000000000003', 'staff'),
  ('61000000-0000-0000-0000-000000000004', 'staff'),
  ('61000000-0000-0000-0000-000000000005', 'staff')
ON CONFLICT DO NOTHING;

INSERT INTO public.custom_roles (id, company_id, name, description, created_by)
VALUES
  ('63000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001', 'P5 editor', 'Disposable editor capability', '61000000-0000-0000-0000-000000000001'),
  ('63000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000001', 'P5 publisher', 'Disposable publisher capability', '61000000-0000-0000-0000-000000000001');
INSERT INTO public.custom_role_permissions (custom_role_id, permission_key)
VALUES
  ('63000000-0000-0000-0000-000000000001', 'pages.edit'),
  ('63000000-0000-0000-0000-000000000002', 'pages.publish');
INSERT INTO public.user_custom_roles (user_id, custom_role_id)
VALUES
  ('61000000-0000-0000-0000-000000000003', '63000000-0000-0000-0000-000000000001'),
  ('61000000-0000-0000-0000-000000000004', '63000000-0000-0000-0000-000000000002');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000003', true);

-- A custom editor may create and save only its tenant’s typed draft.
DO $$
DECLARE page_row record;
BEGIN
  SELECT * INTO page_row FROM public.create_page_draft_for_editor(
    '62000000-0000-0000-0000-000000000001', 'p5-page', 'P5 published page',
    '[{"id":"p5-hero","type":"hero","props":{"title":"Private draft"}}]'::jsonb, '{}'::jsonb,
    '64000000-0000-0000-0000-000000000001'
  );
  IF page_row.status <> 'draft' OR page_row.operation_version <> 1 OR page_row.latest_version_no <> 1 THEN
    RAISE EXCEPTION 'custom editor did not create the expected governed draft';
  END IF;
  IF (SELECT count(*) FROM public.page_lifecycle_events WHERE page_id = page_row.id) <> 1 THEN
    RAISE EXCEPTION 'draft creation did not write exactly one immutable lifecycle event';
  END IF;
END $$;

-- A repeated create must replay, not duplicate the page/event.
DO $$
DECLARE page_row record;
BEGIN
  SELECT * INTO page_row FROM public.create_page_draft_for_editor(
    '62000000-0000-0000-0000-000000000001', 'p5-page', 'P5 published page',
    '[{"id":"p5-hero","type":"hero","props":{"title":"Private draft"}}]'::jsonb, '{}'::jsonb,
    '64000000-0000-0000-0000-000000000001'
  );
  IF page_row.operation_version <> 1
    OR (SELECT count(*) FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page') <> 1
    OR (SELECT count(*) FROM public.page_lifecycle_events WHERE page_id = page_row.id) <> 1 THEN
    RAISE EXCEPTION 'same page creation operation was not safely idempotent';
  END IF;
END $$;

DO $$
DECLARE page_row record;
BEGIN
  SELECT * INTO page_row FROM public.save_page_draft_for_editor(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    1, '64000000-0000-0000-0000-000000000002', 'P5 reviewed page',
    '[{"id":"p5-hero","type":"hero","props":{"title":"Ready for review"}}]'::jsonb, '{}'::jsonb, 'Ready for the publisher'
  );
  IF page_row.status <> 'draft' OR page_row.operation_version <> 2 OR page_row.latest_version_no <> 2 THEN
    RAISE EXCEPTION 'custom editor did not save a versioned draft';
  END IF;
END $$;

-- A stale edit cannot overwrite the newer immutable version.
DO $$
BEGIN
  PERFORM public.save_page_draft_for_editor(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    1, '64000000-0000-0000-0000-000000000003', 'stale',
    '[{"id":"p5-hero","type":"hero","props":{"title":"stale"}}]'::jsonb, '{}'::jsonb, NULL
  );
  RAISE EXCEPTION 'stale page version unexpectedly succeeded';
EXCEPTION WHEN serialization_failure THEN NULL;
END $$;

-- The database independently rejects deferred/executable block classes.
DO $$
BEGIN
  PERFORM public.create_page_draft_for_editor(
    '62000000-0000-0000-0000-000000000001', 'p5-form', 'Unsafe form',
    '[{"id":"p5-form","type":"form","props":{}}]'::jsonb, '{}'::jsonb,
    '64000000-0000-0000-0000-000000000004'
  );
  RAISE EXCEPTION 'deferred form block unexpectedly passed the governed RPC';
EXCEPTION WHEN invalid_parameter_value THEN NULL;
END $$;

-- A custom editor may submit but cannot publish; direct table writes are denied.
DO $$
DECLARE page_row record;
BEGIN
  SELECT * INTO page_row FROM public.transition_page_for_governed_publication(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    2, '64000000-0000-0000-0000-000000000005', 'submit_for_review', NULL
  );
  IF page_row.status <> 'in_review' OR page_row.operation_version <> 3 THEN
    RAISE EXCEPTION 'custom editor did not submit the draft for review';
  END IF;
END $$;

DO $$
BEGIN
  UPDATE public.pages
  SET title = 'direct write'
  WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page';
  RAISE EXCEPTION 'direct governed page update unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM public.transition_page_for_governed_publication(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    3, '64000000-0000-0000-0000-000000000006', 'publish_reviewed', NULL
  );
  RAISE EXCEPTION 'editor without pages.publish unexpectedly published a page';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- The publisher can publish the reviewed version but cannot alter its content.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000004', true);
DO $$
DECLARE page_row record;
BEGIN
  SELECT * INTO page_row FROM public.transition_page_for_governed_publication(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    3, '64000000-0000-0000-0000-000000000007', 'publish_reviewed', NULL
  );
  IF page_row.status <> 'published' OR page_row.operation_version <> 4 OR page_row.published_version_id IS NULL THEN
    RAISE EXCEPTION 'custom publisher did not publish the reviewed page';
  END IF;
END $$;

DO $$
BEGIN
  PERFORM public.save_page_draft_for_editor(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    4, '64000000-0000-0000-0000-000000000008', 'publisher edit',
    '[{"id":"p5-hero","type":"hero","props":{"title":"publisher"}}]'::jsonb, '{}'::jsonb, NULL
  );
  RAISE EXCEPTION 'publisher without pages.edit unexpectedly changed page content';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Built-in staff remains denied even as a company member.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000005', true);
DO $$
BEGIN
  PERFORM public.create_page_draft_for_editor(
    '62000000-0000-0000-0000-000000000001', 'p5-staff', 'Staff page',
    '[{"id":"p5-hero","type":"hero","props":{"title":"No authority"}}]'::jsonb, '{}'::jsonb,
    '64000000-0000-0000-0000-000000000009'
  );
  RAISE EXCEPTION 'built-in staff unexpectedly created a governed page';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- A cross-tenant owner cannot view tenant A’s events or reuse tenant A’s operation UUID.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000002', true);
DO $$
BEGIN
  PERFORM public.create_page_draft_for_editor(
    '62000000-0000-0000-0000-000000000002', 'p5-page-b', 'P5 tenant B',
    '[{"id":"p5-hero","type":"hero","props":{"title":"Tenant B"}}]'::jsonb, '{}'::jsonb,
    '64000000-0000-0000-0000-000000000001'
  );
  RAISE EXCEPTION 'foreign page operation identifier unexpectedly succeeded';
EXCEPTION WHEN unique_violation THEN NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.page_lifecycle_events
    WHERE company_id = '62000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'tenant B can read tenant A page lifecycle events';
  END IF;
END $$;

-- A new private draft does not change the public reader’s retained published version.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000003', true);
DO $$
DECLARE page_row record;
BEGIN
  SELECT * INTO page_row FROM public.save_page_draft_for_editor(
    (SELECT id FROM public.pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page'),
    4, '64000000-0000-0000-0000-000000000010', 'P5 private revision',
    '[{"id":"p5-hero","type":"hero","props":{"title":"Private revision"}}]'::jsonb, '{}'::jsonb, 'Post-publication draft'
  );
  IF page_row.status <> 'draft' OR page_row.operation_version <> 5 OR page_row.published_version_id IS NULL THEN
    RAISE EXCEPTION 'editing after publication did not retain the last public version';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.published_pages WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page') <> 1 THEN
    RAISE EXCEPTION 'public reader lost the retained published version during private drafting';
  END IF;
  PERFORM 1 FROM public.pages
  WHERE company_id = '62000000-0000-0000-0000-000000000001' AND slug = 'p5-page';
  RAISE EXCEPTION 'anonymous reader unexpectedly read raw private page metadata';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P5_LOCAL_GOVERNED_PAGE_PUBLISHING_AUTHORITY_OK' AS result;

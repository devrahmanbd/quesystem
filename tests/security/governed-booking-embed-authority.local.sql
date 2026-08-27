BEGIN;
BEGIN;
SET LOCAL statement_timeout = '15s';
SELECT set_config('app.security_test_target', :'p6_target_marker', true);

DO $$
BEGIN
  IF current_setting('app.security_test_target', true) IS DISTINCT FROM 'p6-disposable' THEN
    RAISE EXCEPTION 'Phase 6 authority fixture requires the runner-only disposable target marker';
  END IF;
END $$;

-- Every seed row is transaction-local. The guarded runner accepts only a named
-- loopback target and this file always reaches ROLLBACK after its assertions.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('71000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p6-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('71000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p6-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('71000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p6-embed-manager@example.invalid', '{}', '{}', now(), now()),
  ('71000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'p6-staff@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000001', 'p6-governed-a', 'P6 governed tenant A', true),
  ('72000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000002', 'p6-governed-b', 'P6 governed tenant B', true);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000003', 'staff'),
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000004', 'staff');

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('71000000-0000-0000-0000-000000000001', 'owner'),
  ('71000000-0000-0000-0000-000000000002', 'owner'),
  ('71000000-0000-0000-0000-000000000003', 'staff'),
  ('71000000-0000-0000-0000-000000000004', 'staff')
ON CONFLICT DO NOTHING;

INSERT INTO public.custom_roles (id, company_id, name, description, created_by)
VALUES ('73000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001', 'P6 embed manager', 'Disposable governed embed capability', '71000000-0000-0000-0000-000000000001');
INSERT INTO public.custom_role_permissions (custom_role_id, permission_key)
VALUES ('73000000-0000-0000-0000-000000000001', 'embeds.manage');
INSERT INTO public.user_custom_roles (user_id, custom_role_id)
VALUES ('71000000-0000-0000-0000-000000000003', '73000000-0000-0000-0000-000000000001');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '71000000-0000-0000-0000-000000000003', true);

-- The delegated tenant manager can publish exactly one explicit HTTPS origin.
DO $$
DECLARE publication_row record;
BEGIN
  SELECT * INTO publication_row FROM public.create_booking_embed_publication(
    '72000000-0000-0000-0000-000000000001', 'p6-governed-a', 'https://book.example.test',
    '74000000-0000-0000-0000-000000000001'
  );
  IF publication_row.status <> 'active' OR publication_row.operation_version <> 1
    OR publication_row.primary_origin <> 'https://book.example.test'
    OR (SELECT count(*) FROM public.booking_embed_lifecycle_events WHERE publication_id = publication_row.publication_id) <> 1 THEN
    RAISE EXCEPTION 'delegated manager did not create the expected governed publication';
  END IF;
END $$;

-- A retry with the same operation UUID replays without a duplicate publication or event.
DO $$
DECLARE publication_row record;
BEGIN
  SELECT * INTO publication_row FROM public.create_booking_embed_publication(
    '72000000-0000-0000-0000-000000000001', 'p6-governed-a', 'https://book.example.test',
    '74000000-0000-0000-0000-000000000001'
  );
  IF publication_row.operation_version <> 1
    OR (SELECT count(*) FROM public.booking_embed_publications WHERE company_id = '72000000-0000-0000-0000-000000000001') <> 1
    OR (SELECT count(*) FROM public.booking_embed_lifecycle_events WHERE publication_id = publication_row.publication_id) <> 1 THEN
    RAISE EXCEPTION 'creation replay created a duplicate governed publication side effect';
  END IF;
END $$;

DO $$
BEGIN
  PERFORM public.create_booking_embed_publication(
    '72000000-0000-0000-0000-000000000001', 'p6-governed-a', 'http://insecure.example.test',
    '74000000-0000-0000-0000-000000000002'
  );
  RAISE EXCEPTION 'non-HTTPS origin unexpectedly passed governed validation';
EXCEPTION WHEN invalid_parameter_value THEN NULL;
END $$;

DO $$
DECLARE publication_row record;
BEGIN
  SELECT * INTO publication_row FROM public.change_booking_embed_origin(
    (SELECT id FROM public.booking_embed_publications WHERE company_id = '72000000-0000-0000-0000-000000000001'),
    1, '74000000-0000-0000-0000-000000000003', 'add', 'https://secondary.example.test'
  );
  IF publication_row.operation_version <> 2 THEN
    RAISE EXCEPTION 'authorized exact-origin addition was not versioned';
  END IF;
END $$;

-- Direct table paths and audit rewriting are denied even to the delegated manager.
DO $$
BEGIN
  UPDATE public.booking_embed_publications SET status = 'revoked'
  WHERE company_id = '72000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'direct governed publication mutation unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  UPDATE public.booking_embed_lifecycle_events SET action = 'revoked'
  WHERE company_id = '72000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'immutable lifecycle ledger update unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- A member without the tenant capability cannot create a publication.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '71000000-0000-0000-0000-000000000004', true);
DO $$
BEGIN
  PERFORM public.create_booking_embed_publication(
    '72000000-0000-0000-0000-000000000001', 'p6-governed-a', 'https://denied.example.test',
    '74000000-0000-0000-0000-000000000004'
  );
  RAISE EXCEPTION 'staff without embeds.manage unexpectedly created a publication';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- A different tenant cannot repurpose tenant A’s operation UUID or read its events.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '71000000-0000-0000-0000-000000000002', true);
DO $$
BEGIN
  PERFORM public.create_booking_embed_publication(
    '72000000-0000-0000-0000-000000000002', 'p6-governed-b', 'https://book.other.example.test',
    '74000000-0000-0000-0000-000000000001'
  );
  RAISE EXCEPTION 'cross-tenant operation UUID collision unexpectedly succeeded';
EXCEPTION WHEN unique_violation THEN NULL;
END $$;

-- The tenant owner has the same command authority without needing a membership-row grant.
DO $$
DECLARE publication_row record;
BEGIN
  SELECT * INTO publication_row FROM public.create_booking_embed_publication(
    '72000000-0000-0000-0000-000000000002', 'p6-governed-b', 'https://book.other.example.test',
    '74000000-0000-0000-0000-000000000006'
  );
  IF publication_row.status <> 'active' OR publication_row.operation_version <> 1 THEN
    RAISE EXCEPTION 'tenant owner did not receive governed publication command authority';
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.booking_embed_lifecycle_events WHERE company_id = '72000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'tenant B can read tenant A lifecycle events';
  END IF;
END $$;

-- The public resolver returns exact framing policy only for the active, published tenant.
RESET ROLE;
SET LOCAL ROLE anon;
DO $$
DECLARE policy_value text;
BEGIN
  SELECT frame_ancestors INTO policy_value FROM public.resolve_booking_embed_frame_policy(
    'p6-governed-a', (SELECT id FROM public.booking_embed_publications WHERE company_id = '72000000-0000-0000-0000-000000000001')
  );
  IF policy_value <> 'frame-ancestors https://book.example.test https://secondary.example.test' THEN
    RAISE EXCEPTION 'active publication did not resolve exact frame ancestors';
  END IF;
  IF EXISTS (SELECT 1 FROM public.resolve_booking_embed_frame_policy('p6-governed-a', '00000000-0000-0000-0000-000000000000')) THEN
    RAISE EXCEPTION 'unknown opaque publication returned a public policy';
  END IF;
END $$;

RESET ROLE;
UPDATE public.companies SET is_published = false WHERE id = '72000000-0000-0000-0000-000000000002';
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.resolve_booking_embed_frame_policy(
      'p6-governed-b', (SELECT id FROM public.booking_embed_publications WHERE company_id = '72000000-0000-0000-0000-000000000002')
    )
  ) THEN
    RAISE EXCEPTION 'unpublished tenant unexpectedly returned a public frame policy';
  END IF;
END $$;

-- Legacy analytics stays unavailable to anonymous callers.
DO $$
BEGIN
  PERFORM public.record_embed_event('p6-governed-a', 'embed', 'https://book.example.test', 'view', NULL, NULL, NULL, NULL, NULL);
  RAISE EXCEPTION 'legacy anonymous analytics write unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Revocation changes the version and removes the public frame policy without reactivating any legacy surface.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '71000000-0000-0000-0000-000000000003', true);
DO $$
DECLARE publication_row record;
BEGIN
  SELECT * INTO publication_row FROM public.revoke_booking_embed_publication(
    (SELECT id FROM public.booking_embed_publications WHERE company_id = '72000000-0000-0000-0000-000000000001'),
    2, '74000000-0000-0000-0000-000000000005', 'Disposable origin revocation proof'
  );
  IF publication_row.status <> 'revoked' OR publication_row.operation_version <> 3 OR publication_row.revoked_at IS NULL THEN
    RAISE EXCEPTION 'governed publication revocation was not durable and versioned';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.resolve_booking_embed_frame_policy(
      'p6-governed-a', (SELECT id FROM public.booking_embed_publications WHERE company_id = '72000000-0000-0000-0000-000000000001')
    )
  ) THEN
    RAISE EXCEPTION 'revoked publication still returned a public frame policy';
  END IF;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P6_LOCAL_GOVERNED_BOOKING_EMBED_AUTHORITY_OK' AS result;

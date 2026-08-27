-- Disposable-only Phase 8 authority evidence. The guarded runner accepts only
-- a named loopback target, seeds transaction-local fixtures, and ends in
-- ROLLBACK. Never use this against production, a shared environment, or users.
BEGIN;
SET LOCAL statement_timeout = '15s';
SELECT set_config('app.security_test_target', :'p8_target_marker', true);

DO $$
BEGIN
  IF current_setting('app.security_test_target', true) IS DISTINCT FROM 'p8-disposable' THEN
    RAISE EXCEPTION 'Phase 8 authority fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('91000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p8-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('91000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p8-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('91000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p8-developer-key-manager@example.invalid', '{}', '{}', now(), now()),
  ('91000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'p8-staff@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000001', 'p8-developer-keys-a', 'P8 developer keys tenant A', false),
  ('92000000-0000-0000-0000-000000000002', '91000000-0000-0000-0000-000000000002', 'p8-developer-keys-b', 'P8 developer keys tenant B', false);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000003', 'staff'),
  ('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000004', 'staff');

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('91000000-0000-0000-0000-000000000001', 'owner'),
  ('91000000-0000-0000-0000-000000000002', 'owner'),
  ('91000000-0000-0000-0000-000000000003', 'staff'),
  ('91000000-0000-0000-0000-000000000004', 'staff')
ON CONFLICT DO NOTHING;

INSERT INTO public.custom_roles (id, company_id, name, description, created_by)
VALUES ('93000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', 'P8 developer key manager', 'Disposable governed developer-key capability', '91000000-0000-0000-0000-000000000001');
INSERT INTO public.custom_role_permissions (custom_role_id, permission_key)
VALUES ('93000000-0000-0000-0000-000000000001', 'developer_keys.manage');
INSERT INTO public.user_custom_roles (user_id, custom_role_id)
VALUES ('91000000-0000-0000-0000-000000000003', '93000000-0000-0000-0000-000000000001');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000001', true);

-- Direct owner issuance creates only a disabled, test-only row and one immutable
-- lifecycle event. No returned field or stored record contains a raw credential.
DO $$
DECLARE issued record;
BEGIN
  SELECT * INTO issued FROM public.issue_governed_developer_key(
    '92000000-0000-0000-0000-000000000001', 'Disposable local integration', repeat('a', 64)
  );
  IF issued.status <> 'issuance_disabled' OR issued.reason_code <> 'public_api_not_enabled'
    OR issued.environment <> 'test' OR issued.operation_version <> 1 OR issued.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'governed developer-key issue did not remain persistently disabled';
  END IF;
  IF (SELECT count(*) FROM public.list_governed_developer_keys('92000000-0000-0000-0000-000000000001')) <> 1 THEN
    RAISE EXCEPTION 'direct tenant owner cannot read its redacted governed developer-key record';
  END IF;
END $$;

-- Application roles get no direct table read or write path, preventing digest
-- disclosure and forcing all lifecycle changes through the governed functions.
DO $$
BEGIN
  PERFORM * FROM public.governed_developer_keys;
  RAISE EXCEPTION 'authenticated caller unexpectedly read governed key table directly';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  INSERT INTO public.governed_developer_keys (company_id, label, key_digest, created_by)
  VALUES ('92000000-0000-0000-0000-000000000001', 'Unauthorized direct row', repeat('b', 64), auth.uid());
  RAISE EXCEPTION 'authenticated caller unexpectedly inserted governed key table directly';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Replay-safe optimistic concurrency permits exactly one revocation transition.
DO $$
DECLARE revoked record;
BEGIN
  SELECT * INTO revoked FROM public.revoke_governed_developer_key(
    '92000000-0000-0000-0000-000000000001',
    (SELECT id FROM public.list_governed_developer_keys('92000000-0000-0000-0000-000000000001') LIMIT 1),
    1
  );
  IF revoked.status <> 'revoked' OR revoked.reason_code <> 'operator_revoked'
    OR revoked.operation_version <> 2 OR revoked.revoked_at IS NULL THEN
    RAISE EXCEPTION 'governed developer-key revocation did not reach its only allowed terminal state';
  END IF;
END $$;

DO $$
BEGIN
  PERFORM * FROM public.revoke_governed_developer_key(
    '92000000-0000-0000-0000-000000000001',
    (SELECT id FROM public.list_governed_developer_keys('92000000-0000-0000-0000-000000000001') LIMIT 1),
    1
  );
  RAISE EXCEPTION 'stale governed developer-key revocation unexpectedly succeeded';
EXCEPTION WHEN serialization_failure THEN NULL;
END $$;

RESET ROLE;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.governed_developer_key_events
      WHERE company_id = '92000000-0000-0000-0000-000000000001'
        AND action IN ('issued', 'revoked')) <> 2 THEN
    RAISE EXCEPTION 'governed developer-key lifecycle events were not created exactly once per allowed transition';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000003', true);

-- A tenant member with only the dedicated capability may create and list a
-- redacted disabled key record, but cannot reach another tenant.
DO $$
DECLARE issued record;
BEGIN
  SELECT * INTO issued FROM public.issue_governed_developer_key(
    '92000000-0000-0000-0000-000000000001', 'Delegated local review', repeat('c', 64)
  );
  IF issued.status <> 'issuance_disabled'
    OR (SELECT count(*) FROM public.list_governed_developer_keys('92000000-0000-0000-0000-000000000001')) <> 2 THEN
    RAISE EXCEPTION 'delegated developer-key manager cannot issue or list its tenant governed records';
  END IF;
  PERFORM * FROM public.list_governed_developer_keys('92000000-0000-0000-0000-000000000002');
  RAISE EXCEPTION 'delegated developer-key manager unexpectedly listed another tenant records';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000004', true);

-- Membership alone never becomes developer-key authority.
DO $$
BEGIN
  PERFORM * FROM public.list_governed_developer_keys('92000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'staff without developer_keys.manage unexpectedly listed governed key records';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Legacy key and usage tables remain inaccessible to the authenticated role.
DO $$
BEGIN
  IF has_table_privilege(current_user, 'public.api_keys', 'SELECT')
    OR has_table_privilege(current_user, 'public.api_keys', 'INSERT')
    OR has_table_privilege(current_user, 'public.api_key_usage', 'SELECT')
    OR has_table_privilege(current_user, 'public.api_key_usage', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated application role retains legacy API-key or usage-table privilege';
  END IF;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P8_LOCAL_GOVERNED_DEVELOPER_KEY_AUTHORITY_OK' AS result;

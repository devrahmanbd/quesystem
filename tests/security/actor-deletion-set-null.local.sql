-- D5 actor-deletion proof (disposable DB only, never applied live).
-- 1. Every one of the 11 actor FKs is ON DELETE SET NULL after the chain.
-- 2. Deleting a user NULLs the actor columns instead of failing, including
--    the two paired-CHECK cases (revoked publication, retired origin is
--    covered by the same CHECK relaxation; the publication case is the
--    exercised one). 3. The history rows themselves survive.
-- Runs inside one transaction; a raised exception rolls everything back.

BEGIN;

DO $$
DECLARE
  v_missing text;
BEGIN
  SELECT string_agg(tbl || '.' || col, ', ') INTO v_missing
  FROM (VALUES
    ('booking_lifecycle_events', 'actor_id'),
    ('booking_cancellation_work', 'requested_by'),
    ('page_lifecycle_events', 'actor_id'),
    ('booking_embed_publications', 'created_by'),
    ('booking_embed_publications', 'revoked_by'),
    ('booking_embed_publication_origins', 'created_by'),
    ('booking_embed_publication_origins', 'retired_by'),
    ('booking_embed_lifecycle_events', 'actor_id'),
    ('system_updates', 'requested_by'),
    ('platform_observability', 'updated_by'),
    ('platform_settings', 'updated_by')
  ) AS t(tbl, col)
  WHERE to_regclass('public.' || tbl) IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.conrelid = ('public.' || tbl)::regclass
        AND c.contype = 'f' AND c.confrelid = 'auth.users'::regclass
        AND a.attname = col
        AND pg_get_constraintdef(c.oid) LIKE '%ON DELETE SET NULL%'
    );
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'D5: FK not SET NULL: %', v_missing;
  END IF;
  RAISE NOTICE 'D5: all present actor FKs are ON DELETE SET NULL';
END $$;

DO $$
DECLARE
  v_def text;
BEGIN
  -- The relaxed CHECKs must no longer demand the actor when the timestamp stands.
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
  WHERE c.conrelid = 'public.booking_embed_publications'::regclass
    AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%revoked_by%';
  IF v_def LIKE '%revoked_by IS NOT NULL%' THEN
    RAISE EXCEPTION 'D5: publications CHECK still requires revoked_by: %', v_def;
  END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
  WHERE c.conrelid = 'public.booking_embed_publication_origins'::regclass
    AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%retired_by%';
  IF v_def LIKE '%retired_by IS NOT NULL%' THEN
    RAISE EXCEPTION 'D5: origins CHECK still requires retired_by: %', v_def;
  END IF;
  RAISE NOTICE 'D5: paired CHECKs relaxed';
END $$;

-- Functional: delete a user; actor columns NULL, rows survive.
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'd5-owner@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'd5-actor@example.test')
ON CONFLICT (id) DO NOTHING;

-- Nullable-column case + platform-settings case.
INSERT INTO public.system_updates (target_tag, requested_by)
VALUES ('d5-probe', '22222222-2222-2222-2222-222222222222');
INSERT INTO public.platform_settings (key, value, updated_by)
VALUES ('D5_PROBE', '1', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (key) DO UPDATE SET updated_by = EXCLUDED.updated_by;

-- Paired-CHECK case: a revoked publication. The company is owned by the
-- owner user (CASCADE on owner_id) so deleting the *revoker* cannot
-- cascade-delete the publication itself.
INSERT INTO public.companies (id, owner_id, slug, name)
VALUES ('33333333-3333-3333-3333-333333333333',
        '11111111-1111-1111-1111-111111111111',
        'd5-probe-co', 'D5 Probe Co')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.booking_embed_publications
  (company_id, booking_slug, status, created_by, revoked_at, revoked_by, revoke_reason)
VALUES ('33333333-3333-3333-3333-333333333333', 'd5-probe', 'revoked',
        '11111111-1111-1111-1111-111111111111', now(),
        '22222222-2222-2222-2222-222222222222', 'd5 probe revoke');

DELETE FROM auth.users WHERE id = '22222222-2222-2222-2222-222222222222';

DO $$
DECLARE
  v_system text; v_settings text; v_pub text;
BEGIN
  SELECT requested_by::text INTO v_system FROM public.system_updates WHERE target_tag = 'd5-probe';
  IF v_system IS NOT NULL THEN RAISE EXCEPTION 'D5: system_updates.requested_by not nulled: %', v_system; END IF;
  SELECT updated_by::text INTO v_settings FROM public.platform_settings WHERE key = 'D5_PROBE';
  IF v_settings IS NOT NULL THEN RAISE EXCEPTION 'D5: platform_settings.updated_by not nulled: %', v_settings; END IF;
  SELECT revoked_by::text INTO v_pub FROM public.booking_embed_publications WHERE booking_slug = 'd5-probe';
  IF v_pub IS NOT NULL THEN RAISE EXCEPTION 'D5: publications.revoked_by not nulled: %', v_pub; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.booking_embed_publications WHERE booking_slug = 'd5-probe' AND status = 'revoked' AND revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'D5: revoked publication row did not survive the delete';
  END IF;
  RAISE NOTICE 'D5: user deleted, actor columns NULL, history rows survived';
END $$;

ROLLBACK;

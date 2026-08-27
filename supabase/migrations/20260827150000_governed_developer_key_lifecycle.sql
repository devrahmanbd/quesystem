-- Phase 8.1: governed developer-key lifecycle.
-- This migration creates credentials that are persistently issuance-disabled. It
-- neither exposes an API nor permits a key to authenticate an endpoint, webhook,
-- SDK, MCP server, queue, worker, cron job, or any external side effect.

INSERT INTO public.permissions (key, category, description)
VALUES ('developer_keys.manage', 'settings', 'Issue and revoke disabled developer credentials')
ON CONFLICT (key) DO UPDATE
SET category = EXCLUDED.category,
    description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES ('owner'::public.app_role, 'developer_keys.manage')
ON CONFLICT DO NOTHING;

DELETE FROM public.role_permissions
WHERE role = 'staff'::public.app_role
  AND permission_key = 'developer_keys.manage';

-- Legacy API keys were coupled to a broad, unapproved public API and webhooks.
-- Preserve rows for operator-reviewed migration evidence but make every old key
-- unusable before the legacy API routes are retired in source.
UPDATE public.api_keys
SET status = 'revoked'
WHERE status IS DISTINCT FROM 'revoked';

CREATE TABLE IF NOT EXISTS public.governed_developer_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (
    char_length(label) BETWEEN 3 AND 80
    AND label ~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]*[A-Za-z0-9]$'
  ),
  key_prefix text NOT NULL DEFAULT 'que_dev_' CHECK (key_prefix = 'que_dev_'),
  key_digest text NOT NULL UNIQUE CHECK (key_digest ~ '^[a-f0-9]{64}$'),
  environment text NOT NULL DEFAULT 'test' CHECK (environment = 'test'),
  status text NOT NULL DEFAULT 'issuance_disabled'
    CHECK (status IN ('issuance_disabled', 'revoked')),
  reason_code text NOT NULL DEFAULT 'public_api_not_enabled'
    CHECK (reason_code IN ('public_api_not_enabled', 'operator_revoked')),
  operation_version integer NOT NULL DEFAULT 1 CHECK (operation_version >= 1),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  CHECK (
    (status = 'issuance_disabled'
      AND reason_code = 'public_api_not_enabled'
      AND revoked_at IS NULL
      AND revoked_by IS NULL)
    OR (status = 'revoked'
      AND reason_code = 'operator_revoked'
      AND revoked_at IS NOT NULL
      AND revoked_by IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS governed_developer_keys_company_created_idx
  ON public.governed_developer_keys (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS governed_developer_keys_company_status_idx
  ON public.governed_developer_keys (company_id, status, created_at DESC);

-- The digest is never returned in a user-readable event, and raw credentials are
-- never stored. Events are append-only evidence of lifecycle changes only.
CREATE TABLE IF NOT EXISTS public.governed_developer_key_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_key_id uuid NOT NULL REFERENCES public.governed_developer_keys(id) ON DELETE RESTRICT,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('issued', 'revoked')),
  previous_status text,
  next_status text NOT NULL CHECK (next_status IN ('issuance_disabled', 'revoked')),
  source_operation_version integer NOT NULL CHECK (source_operation_version >= 1),
  actor_id uuid NOT NULL,
  provenance text NOT NULL CHECK (provenance = 'governed_developer_key_command'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (action = 'issued'
      AND previous_status IS NULL
      AND next_status = 'issuance_disabled'
      AND source_operation_version = 1)
    OR (action = 'revoked'
      AND previous_status = 'issuance_disabled'
      AND next_status = 'revoked'
      AND source_operation_version >= 2)
  ),
  UNIQUE (developer_key_id, action, source_operation_version)
);

CREATE INDEX IF NOT EXISTS governed_developer_key_events_company_created_idx
  ON public.governed_developer_key_events (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS governed_developer_key_events_key_created_idx
  ON public.governed_developer_key_events (developer_key_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.assert_governed_developer_key_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'governed_developer_keys_immutable' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'issuance_disabled'
      OR NEW.reason_code <> 'public_api_not_enabled'
      OR NEW.environment <> 'test'
      OR NEW.key_prefix <> 'que_dev_'
      OR NEW.operation_version <> 1
      OR NEW.revoked_at IS NOT NULL
      OR NEW.revoked_by IS NOT NULL THEN
      RAISE EXCEPTION 'governed_developer_key_insert_integrity' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.company_id IS DISTINCT FROM NEW.company_id
    OR OLD.label IS DISTINCT FROM NEW.label
    OR OLD.key_prefix IS DISTINCT FROM NEW.key_prefix
    OR OLD.key_digest IS DISTINCT FROM NEW.key_digest
    OR OLD.environment IS DISTINCT FROM NEW.environment
    OR OLD.created_by IS DISTINCT FROM NEW.created_by
    OR OLD.created_at IS DISTINCT FROM NEW.created_at
    OR OLD.status <> 'issuance_disabled'
    OR NEW.status <> 'revoked'
    OR OLD.reason_code <> 'public_api_not_enabled'
    OR NEW.reason_code <> 'operator_revoked'
    OR NEW.operation_version <> OLD.operation_version + 1
    OR NEW.revoked_at IS NULL
    OR NEW.revoked_by IS NULL THEN
    RAISE EXCEPTION 'governed_developer_key_revoke_integrity' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS governed_developer_keys_integrity ON public.governed_developer_keys;
CREATE TRIGGER governed_developer_keys_integrity
BEFORE INSERT OR UPDATE OR DELETE ON public.governed_developer_keys
FOR EACH ROW EXECUTE FUNCTION public.assert_governed_developer_key_integrity();

CREATE OR REPLACE FUNCTION public.assert_governed_developer_key_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  key_row public.governed_developer_keys%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'governed_developer_key_events_immutable' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO key_row
  FROM public.governed_developer_keys
  WHERE id = NEW.developer_key_id;

  IF NOT FOUND
    OR key_row.company_id <> NEW.company_id
    OR NEW.provenance <> 'governed_developer_key_command'
    OR NEW.actor_id IS NULL
    OR NEW.next_status <> key_row.status
    OR NEW.source_operation_version <> key_row.operation_version
    OR (NEW.action = 'issued' AND key_row.operation_version <> 1)
    OR (NEW.action = 'revoked' AND key_row.operation_version < 2) THEN
    RAISE EXCEPTION 'governed_developer_key_event_integrity' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS governed_developer_key_events_integrity ON public.governed_developer_key_events;
CREATE TRIGGER governed_developer_key_events_integrity
BEFORE INSERT OR UPDATE OR DELETE ON public.governed_developer_key_events
FOR EACH ROW EXECUTE FUNCTION public.assert_governed_developer_key_event_integrity();

CREATE OR REPLACE FUNCTION public.assert_governed_developer_key_manager(_company_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'governed_developer_key_unauthenticated' USING ERRCODE = '42501';
  END IF;

  IF public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = _company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(_company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'developer_keys.manage', _company_id)
    ) THEN
    RETURN;
  END IF;

  RAISE EXCEPTION 'governed_developer_key_forbidden' USING ERRCODE = '42501';
END;
$$;

CREATE OR REPLACE FUNCTION public.issue_governed_developer_key(
  _company_id uuid,
  _label text,
  _key_digest text
)
RETURNS TABLE (
  id uuid,
  company_id uuid,
  label text,
  key_prefix text,
  environment text,
  status text,
  reason_code text,
  operation_version integer,
  created_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  created_key public.governed_developer_keys%ROWTYPE;
BEGIN
  PERFORM public.assert_governed_developer_key_manager(_company_id);

  IF _label IS NULL
    OR btrim(_label) !~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]*[A-Za-z0-9]$'
    OR char_length(btrim(_label)) NOT BETWEEN 3 AND 80
    OR _key_digest IS NULL
    OR _key_digest !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'governed_developer_key_invalid_input' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.governed_developer_keys (
    company_id, label, key_prefix, key_digest, environment, status, reason_code,
    operation_version, created_by
  ) VALUES (
    _company_id, btrim(_label), 'que_dev_', _key_digest, 'test', 'issuance_disabled',
    'public_api_not_enabled', 1, auth.uid()
  )
  RETURNING * INTO created_key;

  INSERT INTO public.governed_developer_key_events (
    developer_key_id, company_id, action, previous_status, next_status,
    source_operation_version, actor_id, provenance
  ) VALUES (
    created_key.id, created_key.company_id, 'issued', NULL, 'issuance_disabled', 1,
    auth.uid(), 'governed_developer_key_command'
  );

  RETURN QUERY
  SELECT created_key.id, created_key.company_id, created_key.label,
    created_key.key_prefix, created_key.environment, created_key.status,
    created_key.reason_code, created_key.operation_version, created_key.created_at,
    created_key.revoked_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_governed_developer_key(
  _company_id uuid,
  _developer_key_id uuid,
  _expected_version integer
)
RETURNS TABLE (
  id uuid,
  company_id uuid,
  label text,
  key_prefix text,
  environment text,
  status text,
  reason_code text,
  operation_version integer,
  created_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  key_row public.governed_developer_keys%ROWTYPE;
BEGIN
  PERFORM public.assert_governed_developer_key_manager(_company_id);

  SELECT * INTO key_row
  FROM public.governed_developer_keys
  WHERE id = _developer_key_id
    AND company_id = _company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'governed_developer_key_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF _expected_version IS NULL OR _expected_version <> key_row.operation_version THEN
    RAISE EXCEPTION 'governed_developer_key_stale_revoke' USING ERRCODE = '40001';
  END IF;

  IF key_row.status <> 'issuance_disabled' THEN
    RAISE EXCEPTION 'governed_developer_key_invalid_revoke' USING ERRCODE = '23514';
  END IF;

  UPDATE public.governed_developer_keys
  SET status = 'revoked',
      reason_code = 'operator_revoked',
      operation_version = key_row.operation_version + 1,
      revoked_at = now(),
      revoked_by = auth.uid()
  WHERE id = key_row.id
  RETURNING * INTO key_row;

  INSERT INTO public.governed_developer_key_events (
    developer_key_id, company_id, action, previous_status, next_status,
    source_operation_version, actor_id, provenance
  ) VALUES (
    key_row.id, key_row.company_id, 'revoked', 'issuance_disabled', 'revoked',
    key_row.operation_version, auth.uid(), 'governed_developer_key_command'
  );

  RETURN QUERY
  SELECT key_row.id, key_row.company_id, key_row.label, key_row.key_prefix,
    key_row.environment, key_row.status, key_row.reason_code,
    key_row.operation_version, key_row.created_at, key_row.revoked_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_governed_developer_keys(_company_id uuid)
RETURNS TABLE (
  id uuid,
  company_id uuid,
  label text,
  key_prefix text,
  environment text,
  status text,
  reason_code text,
  operation_version integer,
  created_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_governed_developer_key_manager(_company_id);

  RETURN QUERY
  SELECT key_row.id, key_row.company_id, key_row.label, key_row.key_prefix,
    key_row.environment, key_row.status, key_row.reason_code,
    key_row.operation_version, key_row.created_at, key_row.revoked_at
  FROM public.governed_developer_keys key_row
  WHERE key_row.company_id = _company_id
  ORDER BY key_row.created_at DESC
  LIMIT 100;
END;
$$;

ALTER TABLE public.governed_developer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.governed_developer_key_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.governed_developer_keys
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.governed_developer_key_events
  FROM PUBLIC, anon, authenticated, service_role;

-- The old tables are retained only for a controlled, data-preserving migration
-- rehearsal. The application no longer has a table path to create, resolve,
-- use, modify, or report legacy API-key usage.
REVOKE ALL ON public.api_keys FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.api_key_usage FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.assert_governed_developer_key_integrity()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.assert_governed_developer_key_event_integrity()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.assert_governed_developer_key_manager(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.issue_governed_developer_key(uuid, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.revoke_governed_developer_key(uuid, uuid, integer)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_governed_developer_keys(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_governed_developer_key(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_governed_developer_key(uuid, uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_governed_developer_keys(uuid) TO authenticated;

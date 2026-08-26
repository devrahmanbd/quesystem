-- Fail-closed WAL archive evidence requires one deterministic state record.
-- The legacy UUID primary key cannot safely support the string "singleton"
-- upsert key used by the archiver. This migration keeps existing rows, gives
-- the operational record a stable key, and lets the service-role archiver
-- update only that canonical observation. Rollback is application-first: keep
-- this additive column/index in place, revert the archiver deployment, and use
-- the retained legacy rows for forensic recovery rather than deleting state.

BEGIN;

ALTER TABLE public.wal_archive_state
  ADD COLUMN IF NOT EXISTS singleton_key text;

-- A historical/manual deployment may contain multiple rows. Preserve them all:
-- the newest current observation wins; every other row receives a unique,
-- non-operational archival key before the uniqueness constraint is introduced.
WITH ranked_state AS (
  SELECT
    id,
    row_number() OVER (
      ORDER BY is_current DESC, updated_at DESC, last_archived_at DESC, id DESC
    ) AS row_rank
  FROM public.wal_archive_state
)
UPDATE public.wal_archive_state AS state
SET singleton_key = CASE
  WHEN ranked_state.row_rank = 1 THEN 'primary'
  ELSE 'legacy:' || state.id::text
END
FROM ranked_state
WHERE state.id = ranked_state.id;

ALTER TABLE public.wal_archive_state
  ALTER COLUMN singleton_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS wal_archive_state_singleton_key_unique
  ON public.wal_archive_state (singleton_key);

COMMENT ON COLUMN public.wal_archive_state.singleton_key IS
  'Stable canonical key for the single WAL archive observation. The archiver upserts primary; missing or unreadable evidence must fail closed.';

COMMIT;

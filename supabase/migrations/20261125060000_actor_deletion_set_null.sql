-- Core deferral D5 — actor deletion policy (2026-11-25, docs/core-deferrals.md).
--
-- DECISION: ON DELETE SET NULL for every actor-attribution foreign key to
-- auth.users. A deleted user's history rows survive (what happened, when, to
-- which booking/publication) but lose *who* acted (actor_id -> NULL).
--
-- Why SET NULL instead of keeping ON DELETE RESTRICT:
--  * The only user-deletion path is SCIM (deleteScimAuthUser). It deletes
--    company_members + user_custom_roles FIRST and only then calls
--    auth.admin.deleteUser. Under RESTRICT that call fails with a raw FK
--    violation for any operator with history, leaving the user member-less
--    but still existing (half-deprovisioned) and the SCIM caller with a DB
--    error instead of an outcome.
--  * It matches in-repo precedent: Phase-B tables already use
--    ON DELETE SET NULL for actor columns (company_member_role_history,
--    cms_operation_events, post_operation_events), and most newer
--    created_by/updated_by columns do the same.
--  * Readers already tolerate NULL: getBookingHistory maps a NULL actor_id
--    to actorKind "other" / label "System" (today-schedule.functions.ts).
--  * Bounded weakening, recorded: the idempotency replay guards that
--    compare `event_row.actor_id <> auth.uid()` evaluate to NULL (not true)
--    when the stored actor is NULL, so that check is skipped for events
--    whose actor was deleted. Tenant/permission checks still run first, and
--    a replay only re-returns the same booking row; it changes no state.
--
-- Audit corrections (the deferrals audit §5 named three of these tables
-- wrongly; the names below are verified against the migration files and
-- live staging pg_constraint):
--  * "page_publication_events" is actually page_lifecycle_events.
--  * "booking_embed_publication_versions" is actually
--    booking_embed_publication_origins.
--  * "booking_embed_publication_events" is actually
--    booking_embed_lifecycle_events.
-- The audit said "7 FKs" but listed 8; there are 8 RESTRICT actor FKs.
-- Three further FKs to auth.users use NO ACTION (the default, which also
-- blocks deletion) on nullable platform-admin audit columns; they are
-- converted here too, otherwise the decision would not actually deliver
-- deletability: system_updates.requested_by,
-- platform_observability.updated_by, platform_settings.updated_by.
-- Total converted: 11.
--
-- Paired-CHECK relaxation (required, not optional): two CHECKs demand the
-- actor column be NOT NULL whenever the action timestamp is set, so a
-- plain SET NULL conversion would make user deletion fail with a CHECK
-- violation instead of an FK violation:
--  * booking_embed_publications: revoked status requires revoked_by NOT NULL.
--  * booking_embed_publication_origins: retired_at set requires retired_by
--    NOT NULL.
-- Both CHECKs are relaxed below to allow the actor to be NULL while the
-- timestamp stands ("revoked/retired by a deleted user"). The revocation/
-- retirement functions still set the actor at write time; only the
-- post-deletion state is newly permitted.
--
-- Live staging counts (2026-11-25, direct read-only psql to
-- que-staging-supabase-db; PostgREST was degraded, so this bypassed it):
-- booking_lifecycle_events 27 rows / 3 distinct actors (all 3 still exist
-- in auth.users); booking_cancellation_work 12 rows / 1 requested_by;
-- booking_embed_publications 0 rows; booking_embed_lifecycle_events 0 rows;
-- page_lifecycle_events rows not counted (table exists on staging; its
-- actor rows are covered by the same conversion); system_updates 0 rows;
-- platform_settings 27 rows; platform_observability 1 row. The migration
-- therefore changes zero live rows today; it changes what a future delete
-- is allowed to do.
--
-- FILES ONLY: this migration is not applied to any live database.
-- Timestamp 20261125060000 is fresh: 20261125050000 is used by FOUR
-- different migrations on four parallel branches and must never be reused.
-- Each conversion is guarded by to_regclass so the migration applies on
-- databases whose chain lacks a table (staging lacks none of these 11, but
-- the guard keeps the file robust across branches).

DO $$
DECLARE
  r record;
  v_conname text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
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
  ) AS t(tbl, col) LOOP
    IF to_regclass('public.' || r.tbl) IS NULL THEN
      RAISE NOTICE 'D5: table % absent, skipping', r.tbl;
      CONTINUE;
    END IF;
    -- SET NULL requires a nullable column; no-op when already nullable.
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', r.tbl, r.col);
    -- Drop whichever FK currently links this column to auth.users
    -- (RESTRICT, NO ACTION, or a previous SET NULL on re-run).
    SELECT c.conname INTO v_conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = ('public.' || r.tbl)::regclass
      AND c.contype = 'f'
      AND c.confrelid = 'auth.users'::regclass
      AND a.attname = r.col;
    IF v_conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.tbl, v_conname);
    END IF;
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES auth.users(id) ON DELETE SET NULL',
      r.tbl, r.tbl || '_' || r.col || '_fkey', r.col
    );
  END LOOP;
END $$;

-- Relax the two paired CHECKs (see header). Each drops the CHECK whose
-- definition mentions the actor column and re-adds it without the
-- actor-NOT-NULL requirement. Re-running drops the relaxed CHECK and
-- re-adds it identically, so the block is idempotent.
DO $$
DECLARE
  v_conname text;
BEGIN
  IF to_regclass('public.booking_embed_publications') IS NOT NULL THEN
    SELECT c.conname INTO v_conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.booking_embed_publications'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%revoked_by%';
    IF v_conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.booking_embed_publications DROP CONSTRAINT %I', v_conname);
    END IF;
    ALTER TABLE public.booking_embed_publications
      ADD CONSTRAINT booking_embed_publications_check CHECK (
        (status = 'active' AND revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL)
        OR (
          status = 'revoked'
          AND revoked_at IS NOT NULL
          AND char_length(btrim(revoke_reason)) BETWEEN 1 AND 500
        )
      );
  END IF;

  IF to_regclass('public.booking_embed_publication_origins') IS NOT NULL THEN
    SELECT c.conname INTO v_conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.booking_embed_publication_origins'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%retired_by%';
    IF v_conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.booking_embed_publication_origins DROP CONSTRAINT %I', v_conname);
    END IF;
    ALTER TABLE public.booking_embed_publication_origins
      ADD CONSTRAINT booking_embed_publication_origins_check CHECK (
        (retired_at IS NULL AND retired_by IS NULL)
        OR (retired_at IS NOT NULL)
      );
  END IF;
END $$;

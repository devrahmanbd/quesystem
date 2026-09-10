-- ==============================================================================
-- Expand-and-Contract Database Migration Framework (Phase 13.3)
-- PHASE 4: CONTRACT TEMPLATE
-- ==============================================================================
-- Pre-flight verification checklist:
-- [x] Phase 1 (Expand) applied: New columns/tables created with sync triggers.
-- [x] Phase 2 (Dual-Write) verified: Application writing to both legacy and new structures.
-- [x] Backfill complete: 100% of historical rows synchronized with zero data discrepancies.
-- [x] Phase 3 (Switch Read) deployed: 0% active queries reading legacy column (verified via pg_stat_statements).
-- [x] Blue & Green fleets both running software versions >= minimum dual-read version.
-- ==============================================================================

BEGIN;

-- 1. Remove obsolete synchronization triggers from Phase 1/2
DROP TRIGGER IF EXISTS sync_legacy_column_trigger ON target_table;
DROP FUNCTION IF EXISTS sync_legacy_column_fn();

-- 2. Drop deprecated view abstractions if any
DROP VIEW IF EXISTS target_table_compat_v1;

-- 3. Contract: Safely drop obsolete columns now that all readers are on new column
ALTER TABLE target_table DROP COLUMN IF EXISTS legacy_column_name;

-- 4. Audit logging of migration contraction event
INSERT INTO security_events (
    category,
    event,
    tenant,
    severity,
    metadata
) VALUES (
    'SCHEMA_CONTRACT_APPLIED',
    'migration.phase4_contract',
    'platform',
    'INFO',
    jsonb_build_object(
        'table', 'target_table',
        'dropped_column', 'legacy_column_name',
        'timestamp', now()
    )
);

COMMIT;

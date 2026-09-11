# Full review: codebase vs. database.backup

Goal: a written report that says exactly what the database snapshot contains, what the app expects, and which pieces are missing or mismatched.

## What I already confirmed

- `database.backup` in the project root is a PostgreSQL custom-format dump (v17.6 source, ~1.2 MB, 180 data sections).
- It covers the app schema (145 app tables) plus the auth, storage, cron and vault system schemas.
- The migration chain (138 migration files, 146 tables) lines up with the snapshot almost exactly. Only gaps found so far:
  - `api_key_usage_2026_08` — a monthly partition present in migrations, absent from the snapshot.
  - `media` and `published_pages` — used in app code but not present as tables in the snapshot (`published_pages` is likely a view; `media` needs confirming).

So the shape is broadly right. The "missing pieces" are most likely at the level of data, functions, policies and constraints rather than tables — which is exactly what the review will pin down.

## Review steps

1. **Restore the snapshot into a disposable local database** in the sandbox (throwaway cluster, mock auth schema, nothing touching any live database) so it can be inspected as a real database rather than guessed at from the file.
2. **Inventory what actually restored**: per-table row counts, views, functions/RPCs, triggers, enums, indexes, foreign keys, extensions, RLS status and policy counts. Record every restore error or skipped object.
3. **Compare against the migration chain**: replay-order check, objects migrations create that the snapshot lacks, objects the snapshot has that no migration creates (drift), and enum values or columns that differ.
4. **Compare against the app code**: every table, view and RPC the app calls, checked against what exists in the restored database — including the RPCs relied on by booking, availability, blocklist, permission and webhook paths, and the tables with zero rows that the app treats as required (plans, permissions, role/permission mappings, feature flags, settings).
5. **Check tenancy and access safety**: tables carrying tenant data with RLS disabled or no policy, missing Data API grants, and public-read policies that expose more than intended.
6. **Write the report** to `docs/DATABASE-BACKUP-ANALYSIS.md`, ordered by severity, each finding naming the table/function, what the app expects, what the snapshot has, and the concrete fix (migration, seed, or code change).

Step 6 is the deliverable. No application code, migrations or live data are changed in this pass — the report proposes the fixes, and a follow-up pass can apply the ones you approve.

## Technical notes

- Restore target: local throwaway cluster in `/tmp`, following the pattern already in `scripts/dev-local-postgres.sh` (mock `auth` schema, `authenticated`/`anon`/`service_role` roles) so RLS policies and `auth.uid()`-based functions restore cleanly.
- The snapshot's `auth.users`, `storage.objects` and `vault.secrets` sections are restored for structural comparison only; no credential values are printed, logged, or included in the report.
- Migration replay check uses the existing `supabase/migrations` order; findings reference migration filenames.
- Row counts and drift tables are included as summary tables in the report, not raw dumps of data.

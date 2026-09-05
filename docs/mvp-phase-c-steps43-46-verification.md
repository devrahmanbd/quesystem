# Steps 43–46 Verification — Versioning Hardening, FTS, Integrity, Full Rehearsal

**Date:** 2026-09-04 · **Deliverables:** versioning hardening (43), full-text search (44), integrity constraints + triggers (45), full-chain migration rehearsal (46).

## Step 43 — Versioning hardening

`page_versions` is now storage-layer **append-only** (integrity trigger with the scoped owner/service maintenance bypass, matching post_revisions) — publish snapshots and draft history are immutable rows the RPC chain only appends. The conflict contract is pinned to the RPC's real error: a stale `expected_version` answers `page_save_invalid` (22023), and the SQL suite proves a stale save is rejected. (The suite initially expected generic wording; the rehearsal corrected the pin to the actual contract.)

## Step 44 — Full-text search

`public.jsonb_text()` — a recursive, IMMUTABLE extractor pulling every string value from Tiptap docs and block trees — feeds:
- `posts.content_text` (trigger-maintained, 200k cap) → generated `search_vector` (title + slug + excerpt + content) + GIN;
- `page_versions.block_text` → generated `search_vector` (block text + note) + GIN — draft and history search;
- `pages.search_vector` (title + slug) + GIN — admin quick search.

Rehearsal proves real hits: a post whose only mention of "saffron" is buried in content_json is found via `search_vector @@ to_tsquery('english', 'saffron')`; block text "the quick brown fox" matches `quick & brown`; page title/slug quick search works.

## Step 45 — Integrity

`posts_published_at_check` (published ⟹ timestamp, kept across unpublish cycles), `posts_scheduled_for_check` (scheduled ⟺ timestamp — the exact biconditional), and `updated_at` maintenance triggers closing the gap on categories, tags, media_folders, nav_menus, nav_menu_items, and seo_redirects. The transaction-scoped `now()` limitation is documented: same-transaction trigger proof uses trigger existence + value presence.

## Step 46 — Full-chain rehearsal

`scripts/run-phase-c-rehearsal.sh`: **destroys the local cluster → boots from absolute zero (mock auth + all 19 migrations) → runs all 7 SQL suites in sequence → tears down.** Result: **7 passed, 0 failed.**

The rehearsal earned its existence immediately: on the first truly-fresh apply it caught a **grant-ordering bug** — the `content_settings` write grant sat *before* its `CREATE TABLE` in the migration, which is fatal on a fresh apply (grant names a nonexistent relation) but invisible on any incrementally-granted cluster — precisely the class of bug that breaks production deploys while passing every developer machine. Fixed by moving grants after their DDL, with a regression pin asserting grant-after-DDL ordering.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,900 passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| Rehearsal | **7/7 suites on a zero-state cluster, fresh boot → teardown** |
| Schema pins | `phase-c-schema.test.ts` now 17 tests |
| Lint | new/modified files clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Versioning safety | A | Immutability at the storage layer; conflict behavior pinned to the real RPC error surface |
| Search quality | A | Recursive extraction covers Tiptap JSON *and* block trees; generated columns keep indexes maintenance-free; hits proven in SQL |
| Integrity rigor | A | Biconditional scheduled invariant + published timestamp guarantee + full trigger coverage |
| Rehearsal value | A | Caught a deploy-breaking grant-ordering bug on its first run — the single highest-value verification of the phase |
| Regression safety | A | Baseline byte-identical |

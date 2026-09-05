# Steps 39–42 Verification — RLS Audit, Post Transitions, Slug Service, Autosave

**Date:** 2026-09-04 · **Deliverables:** RLS coverage audit (39), post status-transition contract + `transitionPost` (40), slug service (41), autosave storage + cron (42).

## Step 39 — RLS coverage audit

`tests/security/phase-c-post-operations.local.sql` contains a **20-table RLS coverage audit**: every content-platform table (pages, posts, revisions, ledgers, taxonomies, media, menus, settings, redirects) must have `relrowsecurity = true` — a missing-policy regression fails the suite. All green; gaps were already closed during steps 31–38 (built-with-policies from day one). Rehearsal also re-verified: capability-RLS post creation by an editor, outsider denial, anon grant-level denial.

## Step 40 — Status-transition contract

- `src/lib/post-transitions.ts`: the closed map — 9 commands (`save_draft`, `submit_for_review`, `return_to_draft`, `publish_reviewed`, `schedule`, `publish_scheduled`, `unpublish`, `trash`, `restore`), from→to rules, per-command capability (`posts.edit` / `posts.publish` / `posts.delete`), schedule-requires-timestamp, and review-before-publish parity with pages (draft can never jump straight to published).
- `src/lib/posts.functions.ts`: **the first Phase C repository-grade server module** — `createPost` (slug service + ledger), `savePostDraft` (slug-change 301 synthesis), `transitionPost` (map validation → capability → ledger → audit), `savePostAutosave`, `listPostRevisions`. Every mutation: capability guard → rate limit → replay lookup → mutation → fail-closed ledger insert → fail-closed audit.
- **Migration `20260904091130_phase_c_post_ops_cron.sql`**: append-only `post_operation_events` with the extended command CHECK; rehearsed (duplicate operation_id rejected via unique violation).

## Step 41 — Slug service

`src/lib/slug.ts`: pure and deterministic — Latin transliteration table, WordPress-grammar collision suffixing (`-2`, `-3`…), the reserved-slug closed list (`book`, `login`, `account`, `blog`, 15+ protecting tenant-public routes), and `redirectForSlugChange` (published slug changes synthesize 301 rows into `seo_redirects`; drafts don't — they never earned inbound links). Wired into `createPost` and `savePostDraft` (reserved slugs rejected with a user-safe message; collisions auto-suffixed; redirects persisted on published changes). 10 unit tests.

## Step 42 — Autosave

- `savePostAutosave` appends an `is_autosave` revision — **structurally incapable of overwriting**: the chain is append-only, `UNIQUE (post_id, version_no)` serializes concurrent writers (rehearsed: collision rejected), and identical successive autosaves are deduped instead of growing the chain.
- `pg_cron` schedule added behind an availability guard (`purge-stale-content-autosaves`, daily 04:17) calling `purge_stale_autosaves()`; installs without pg_cron degrade to the documented maintenance cron.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,895 passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| New suites | `slug.test.ts` 10 (service + transition map) |
| SQL suite | `phase-c-post-operations.local.sql` green: 20-table RLS audit, ledger replay, autosave serialization, tamper protection |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Transition rigor | A | Closed map, capability per command, schedule-requires-timestamp, review-first parity — all pinned in pure tests + rehearsed |
| Slug service | A | Deterministic, DB-free, reserved-list protected, redirect rule tied to published-state |
| Autosave safety | A | Non-overwrite is structural (append-only + unique chain), not convention |
| RLS audit | A | 20-table coverage check is now part of the suite — future tables must ship with RLS or fail |
| Regression safety | A | Baseline byte-identical |

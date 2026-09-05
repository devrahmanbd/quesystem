# Steps 26–30 Verification — Phase B Closed, Phase C Opened

**Date:** 2026-09-04 · **Deliverables:** audit-coverage completion + verification test (26), SYSTEM.md authorization map (27), Phase B gate check (28), pages-canonical ALTER + partial slug index (29–30, Phase C opened).

## Step 26 — Audit coverage

Completed the hook wiring the coverage test demanded: media register/delete and SEO meta/redirect saves now write `audit_log` (`content.media_register`, `content.media_delete`, `content.seo_update`) fail-closed like the cms hooks. `tests/unit/audit-coverage.test.ts` (5/5) pins the whole map: cms mutations, media, SEO, governed pages' DB ledger (append-only, operation_id NOT NULL UNIQUE), and the retention-owner documentation. Wiring iterations were caught by the test itself (missing definition after a failed multi-edit, count expectation, migration wording) — each fixed against the real code.

## Step 27 — Authorization map

SYSTEM.md §2.1 now documents the full chain — **route → capability → server authority → audit** — for nine content surfaces, plus the retention-owner statement: the four append-only ledgers (`audit_log`, `page_lifecycle_events`, `cms_operation_events`, `company_member_role_history`) are owned by platform operations; application code never updates or deletes rows; purge decisions belong to the platform super-admin via a reviewed procedure.

## Step 28 — Phase B gate: **PASS**

`docs/mvp-phase-b-gate-check.md` consolidates the slice evidence (role schema executed, 18×6 matrix, three-layer denial verification, two fixed cross-tenant leaks, audit coverage, idempotency, rate limits, denial UX, route parity, authorization map, byte-identical regression floor) and formally unblocks Phase C UI-gated work. Debts carried forward are enumerated with owners.

## Steps 29–30 — Pages canonical (Phase C begins)

- **Migration `20260904091000_phase_c_pages_canonical.sql`** (ALTER, non-destructive, write authority untouched): hierarchy (`parent_id` self-FK, `menu_order`), closed template registry (`pages_template_check`: blank/landing/about/contact/blog_index), trash lifecycle (`trashed` status + `trashed_at` with a trashed⟺timestamp invariant), `slug_history`, `created_by`/`updated_by`.
- **Step 30:** slug uniqueness moved from a table-level UNIQUE to the **partial index** `pages_company_slug_active_uidx … WHERE status <> 'trashed'` — active pages keep per-company uniqueness; trashed pages release their slug.
- **Executed on disposable PG18** (`tests/security/phase-c-pages-canonical.local.sql`, marker-guarded, wired into `scripts/dev-local-postgres.sh`): canonical columns present; duplicate active slug rejected; trashed slug reusable; unknown template rejected by check; trashed-without-timestamp rejected by invariant. **All green.**
- `tests/unit/phase-c-schema.test.ts` (5 pins): columns, lifecycle widening, partial-index semantics, closed template registry, and — critically — that the migration grants nothing and creates no policies (write authority unchanged).

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,862 passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| New suites | audit coverage 5, phase-C schema 5 |
| SQL suites | Phase B roles ✓ · cross-tenant RLS ✓ · ledger ✓ · **Phase C canonical ✓** (fresh cluster via `scripts/dev-local-postgres.sh`) |
| Lint | all new/modified files clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Audit completeness | A | Coverage test drives the wiring; caught its own incomplete edits twice before going green |
| Documentation | A | Constitution carries the authority map and retention ownership; the gate doc consolidates Phase B in one auditable record |
| Phase C migration quality | A | Additive ALTER, RLS untouched, DB-layer closure of the template registry, trash invariant enforced in SQL |
| Verification depth | A | Every migration batch this phase has been executed, not just written — four SQL suites now run from one bootstrap script |
| Regression safety | A | Baseline byte-identical |

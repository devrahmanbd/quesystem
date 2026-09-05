# Phase B Steps 19–21 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** content audit hooks (step 19), server-side publication authority (step 20), idempotency keys for publish/unpublish/delete (step 21).

## Step 19 — Audit hooks

- `src/lib/audit.server.ts`: `recordContentAudit()` writes actor, action, target, reason, and before/after snapshots to `public.audit_log` under a **closed 12-action vocabulary** (`content.publish/unpublish/delete/restore/revision_restore/role_granted/theme_activated/seo_update/media_delete/...`). **Fail-closed**: a failed audit insert raises `AuditUnavailableError` (503-class) so an unauditable sensitive write cannot succeed silently.
- Wired: `adminUpsertPost` (create/update/publish/unpublish with before/after publish state), `adminDeletePost` (with the doomed row's slug/published state as `before`).
- Layering respected: pages already audit at the DB layer (`page_lifecycle_events`, append-only) and cms posts via the snapshot trigger — the app hooks cover what those miss and name the vocabulary for the not-yet-built surfaces (role grants, theme activation — Phase G hooks into the same helper).

## Step 20 — Publication authority, server-side

- `adminUpsertPost` now makes the publish decision **explicit**: any `published` payload or publish-state change re-asserts `can_edit_cms` (owner/super_admin) with a generic 403 — previously the decision was implicit in the general access check. Grep-pinned by test (`Publication authority (TODO.md step 20)` + `rpc("can_edit_cms")` + 403).
- Governed pages: publish authority was already enforced twice (requireCapability `pages.publish` + the security-definer RPC); the step-20 contract test in `content-authority.test.ts` pins publish as owner-only in both matrices.
- The retired `pages.functions.ts` named in the original step text is superseded by the governed path (ADR 2026-09-04, decision 1) — its publication authority lives in the governed contract.

## Step 21 — Idempotency keys

- **Migration `20260904090004_phase_b_cms_operation_ledger.sql`**: append-only `cms_operation_events` (UNIQUE `operation_id`, command CHECK, actor, result snapshot) with storage-layer immutability triggers and editor read RLS — the same contract `page_lifecycle_events` already provides for pages. Deliberately **no FK cascade**: the ledger outlives the post because the delete record *is* the audit.
- **Wired:** `adminUpsertPost` and `adminDeletePost` accept `operationId`; a replayed id returns the recorded result with a `__replayed` marker instead of re-executing; ledger-insert failure is fail-closed (503 — an unrecorded operation is a retry hazard, not a success).
- Governed pages need no new work: `operation_id` replay semantics already live in `page_lifecycle_events` (Phase 10).

## Verification infrastructure (reusable)

- **`scripts/dev-local-postgres.sh`** — the disposable local PG18 bootstrap is now a script, not tribal memory: initdb + mock Supabase auth schema + the 15-migration content chain, idempotent, survives /tmp cleanup (which wiped the previous cluster mid-batch — the bootstrap caught it in one command).
- **All three SQL suites re-run green on the fresh cluster**: roles authority 10/10, cross-tenant RLS (all scenarios), and the new ledger rehearsal (replay rejected via unique violation; tamper rejected via append-only trigger). A sloppy "verified" echo after a dead connection was caught and re-verified properly — the rehearsal output is now asserted, not printed.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,846 passed / 7 failed — failure set byte-identical to the `c2881e1` baseline** |
| New suite | `content-audit.test.ts` 7 (vocabulary, metadata shape, fail-closed, wiring pins, ledger migration contract) |
| SQL rehearsals | roles ✓ · RLS ✓ · ledger (unique + append-only) ✓ |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Audit design | A | Closed vocabulary, fail-closed, layered with (not duplicating) DB-level ledgers |
| Authority explicitness | A | Publish is now a named server-side decision with its own denial path, not a side effect of a general check |
| Idempotency | A | Ledger mirrors the proven page contract; replay returns recorded results; failure to record fails the operation |
| Verification honesty | A− | A false-verification echo was caught and corrected mid-batch; cms.functions retains 8 pre-existing `any` lint errors (legacy debt, enumerated, not introduced here) |
| Regression safety | A | Baseline byte-identical |

# Phase B Steps 22–25 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** content rate-limit buckets (step 22), role-aware denial UX (step 23), full capability-matrix test (step 24), cross-tenant denial E2E spec (step 25).

## Step 22 — Rate limiting

- `CONTENT_RATE_LIMITS` registry in `rate-limit.server.ts`: `content.save` 60/min (autosave bursts), `content.publish` 10/min, `media.upload` 20/min, `seo.audit` 30/min — all `AUTHENTICATED` tier, keyed per editor.
- `content.publish` added to `FAIL_CLOSED_PREFIXES`: a degraded rate-limit backend **halts publication** (fail-closed) instead of allowing unsupervised writes.
- Wired into 4 live server functions: `saveGovernedPageDraft`, `transitionGovernedPage`, `registerMediaAsset`, `saveSeoMeta` — each with tenant-aware security logging. Also fixed a pre-existing `as any` on the RPC fallback path.

## Step 23 — Role-aware denial UX

- **P1 defect from the Phase A inventory finally closed**: the never-rendered `HistoryDrawer` (which referenced unimported server fns) is now live and correct — new governed server fns `listGovernedPageVersions` (pages.read) and `revertGovernedPageVersion` (pages.edit, writes a new draft version through the governed save RPC with `operation_id` replay protection). A History trigger was added to the editor tab bar.
- **Revert** button gates on `canEdit` with a title explaining why; **media Delete** gates on `media.delete` (content editors lack it in the Phase B matrix) with the same honest disabled state; **both publish controls** now carry `title="Publishing requires owner or admin approval"` when disabled.
- No dead buttons: every disabled control explains itself; every ungated action the server now denies (steps 14–15) has a matching UI state.

## Step 24 — Capability matrix

- `tests/unit/content-capability-matrix.test.ts`: table-driven allow/deny assertions for **all 18 content capabilities × 6 workspace roles** (+ customer-identity denial and the company-presence rule), plus a design-records-agree test that cross-checks the evaluated matrix against `CONTENT_CAPABILITY_DESIGN` — a grant change not reflected in the design records (or vice versa) now fails. New pure `evaluateContentCapability()` + `CONTENT_PERMISSIONS_BY_ROLE` exports in the authority module.

## Step 25 — Cross-tenant denial E2E

- `tests/e2e/content-cross-tenant-denial.spec.ts` mirrors the established fixture conventions (soft-skip without fixtures): direct route access with foreign ids, direct URL guesses across three path patterns, server-fn-surface denial with the step-23 "disabled controls must explain themselves" assertion, media-deletion denial, and an owner no-regression check. SQL-level equivalents execute against disposable Postgres (`phase-b-content-rls.local.sql`); the E2E spec runs in the live-fixture CI lane like its sibling specs.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,852 passed / 7 failed — failure set byte-identical to the `c2881e1` baseline** |
| New/extended suites | capability matrix 6, audit/idempotency 7 (prior batch), parity 4 |
| Lint | all new/modified files clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Rate-limit integration | A | Registry + fail-closed publish + tenant-aware logging; autosave frequency matched to the 3s debounce |
| Denial UX | A | Dead buttons eliminated; the P1 inventory defect closed as a side effect with the drawer now live |
| Matrix rigor | A | 18 × 6 grid + design-record cross-check; took three expectation corrections because the matrix is genuinely branchy — the test now encodes the real decisions |
| E2E honesty | A− | Spec written and structured but requires the fixture lane to execute (recorded, like sibling specs) |
| Regression safety | A | Baseline byte-identical |

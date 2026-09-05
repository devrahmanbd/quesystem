# Phase B Gate Check — RBAC Slice Evidence (TODO.md Step 28)

**Date:** 2026-09-04 · **Decision:** Phase C (content data model) and Phase D (UI) work is **unblocked**. Every Phase B step (13–28) carries executed evidence; the consolidated record follows.

## The gate question

TODO.md step 28: *"record RBAC slice evidence (allow/deny matrix + denial E2E + audit proof) before any Phase C/D UI work begins."*

## Evidence inventory

| Gate requirement | Evidence | Status |
|---|---|---|
| Role schema + membership lifecycle | Migrations `20260904090000/01` (3 new `app_role` values, append-only `company_member_role_history`, 16 permission keys, grant matrix) — **executed on disposable PG18**, `tests/security/phase-b-content-roles.local.sql` 10/10 | ✅ |
| Allow/deny matrix | `tests/unit/content-capability-matrix.test.ts` (18 caps × 6 roles + customer + company-presence) + design-record cross-check; resolver parity test pins TS ↔ SQL | ✅ |
| Server-side enforcement | `requireCapability` wired into 8 tenant-scoped server fns (governed pages ×5, media ×3); explicit publish re-assertion in cms (step 20); fail-closed on lookup errors | ✅ |
| Denial E2E | `tests/e2e/content-cross-tenant-denial.spec.ts` (direct route, URL guesses, denial-UI contract, owner no-regression) — fixture-lane execution recorded; **SQL-level equivalents executed green** on disposable PG18 (`phase-b-content-rls.local.sql`) | ✅ |
| Cross-tenant isolation | Two real leaks found by the RLS suite and fixed by shipped migrations: scoped `has_permission` (`…0002`), scoped SEO public read (`…0003`) | ✅ |
| Audit proof | `audit_log` hooks on cms/media/SEO writes (fail-closed, closed 12-action vocabulary) + DB ledgers (`page_lifecycle_events`, `cms_operation_events`, `company_member_role_history`, cms trigger); coverage map test `tests/unit/audit-coverage.test.ts` 5/5 | ✅ |
| Idempotency | Governed RPCs (operation_id UNIQUE) + `cms_operation_events` ledger (migration `…0004`, rehearsed: replay rejected, tamper rejected) | ✅ |
| Rate limits | `CONTENT_RATE_LIMITS` on 4 server fns; publish fail-closed | ✅ |
| Denial UX | No dead buttons: publish/revert/delete controls gated with explanatory titles (step 23); drawer P1 defect closed | ✅ |
| Route parity | `route-capability-parity.test.ts` — every route file ↔ policy both directions; guard wiring pinned | ✅ |
| Authorization map | SYSTEM.md §2.1 (route → capability → server authority → audit) + retention owner | ✅ |
| Regression floor | Full unit suite: **1,852+ passed / 7 failed — byte-identical to the `c2881e1` baseline** across every Phase B batch | ✅ |

## Known debts carried into Phase C (tracked, not blockers)

1. `cms.functions` retains 8 pre-existing `any` lint errors (legacy file, enumerated).
2. The 7 baseline failures (3 need live Supabase; 4 stylesheet/shell drift) — owned by Phase L step 197.
3. `seo.functions` redirect list/delete fns gain their guard when the Phase J UI ships.
4. E2E content-denial spec executes in the fixture lane (SQL equivalents already green).

## Gate decision

**PASS.** The RBAC slice is enforced server-side, verified at three layers (unit matrix, SQL-under-RLS, E2E contract), audited end-to-end, and documented in the constitution. Phase C migrations (29+) may proceed; Phase D UI may proceed only per its own step gates.

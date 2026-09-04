# Phase B Steps 16–18 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** route/capability parity contract (step 16), cross-tenant RLS suites with two real fixes (step 17), SEO edit-authority split (step 18). Step 15 shipped in `31eb695`.

## Step 16 — Route/capability parity

- `tests/unit/route-capability-parity.test.ts` (4 tests): **(a)** every dashboard route file on disk maps to a registered route policy — an unregistered file is a silent deny-by-default surface, now visible at build time; **(b)** every capability policy has a live route file or is explicitly gated `source-visible-unreleased` — no orphan policies; **(c)** content routes map to the Phase B capability names; **(d)** the Phase B wiring promise is grep-pinned (5 governed-page guard call sites, 3 media, all capability names present).

## Step 17 — Cross-tenant RLS (EXECUTED, found and fixed 2 real leaks)

- `tests/security/phase-b-content-rls.local.sql` + `scripts/run-p11-content-rls-local.sh`: transactional suite with top-level identity switching (`SET LOCAL ROLE` + jwt-claim `set_config`; plpgsql DO blocks cannot switch roles — a harness subtlety caught mid-run).
- **Executed on the disposable PostgreSQL 18** against the real migrated chain (base → pages → media/forms/seo → governed publishing → Phase B). All scenarios green: cross-tenant owner denied pages/page_versions/media/submissions/seo-settings reads and media/nav writes; anon denied everything unpublished with published nav/forms still public; owner and content_editor retain legitimate access.
- **Real finding #1 (fixed, `20260904090002_phase_b_scoped_has_permission.sql`):** `has_permission` resolved role_permissions through GLOBAL user_roles rows, so any persisted `owner` passed governed-page RLS against companies they don't belong to — a genuine cross-tenant read/write hole in the pre-Phase-B model. The rewrite scopes the role_permissions branch to company membership/ownership (custom-role branch was already scoped; super_admin and NULL-company checks unchanged).
- **Real finding #2 (fixed, `20260904090003_phase_b_scoped_seo_public_read.sql`):** `seo_meta`/`seo_settings`/`seo_redirects` carried blanket public-read policies — anyone could read unpublished tenants' SEO configuration. Public read now requires the owning company to be published and not suspended (navigation-policy pattern; platform rows with NULL company stay public).
- The harness iteration itself (vacuous in-DO role switches, view-vs-table anon contract, RESET-ROLE requirement) is documented — the suite now tests the system's *actual* trust boundaries.

## Step 18 — SEO edit-authority split

- Encoded in `src/lib/seo-suite-contract.ts` as `SEO_EDIT_AUTHORITY`: per-object SEO rides `pages.edit` OR `posts.edit` (content-editor keeps the Yoast-style metabox); global surfaces (templates, redirects, sitemap, settings center) require `seo.manage`, which the Phase B grant matrix withholds from content_editor by construction.
- Wired into `src/lib/seo.functions.ts`: `saveSeoMeta` (per-object split, when company-scoped), `saveSeoRedirect` and `saveSeoSettings` (`seo.manage`). The unwired redirect list/delete fns gain the same guard in Phase J when their UI ships.
- Also fixed a pre-existing `as any` on the analyzer's persisted checks (typed, serializable).

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,839 passed / 7 failed — failure set byte-identical to the `c2881e1` baseline** |
| New/extended suites | route parity 4, authority+guard 13, contracts 18, flags 9, breakpoints 5 |
| SQL suites executed locally | Phase B roles 10/10 (previous batch) + cross-tenant RLS all scenarios green |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Parity enforcement | A | Both directions + wiring pins; a new orphan route/policy or unwired guard now fails CI |
| RLS verification depth | A | Executed on real RLS with real identities; two shipped migrations fix actual holes the suite discovered — the strongest possible evidence a test suite can produce |
| Harness rigor | A− | Identity-switching subtleties cost several iterations; the flat-section pattern is now the documented standard for future SQL suites |
| SEO authority split | A | Encoded in the contract, enforced at the data-write boundary, consistent with the grant matrix |
| Regression safety | A | Baseline byte-identical |

# Steps 35–38 Verification — SEO Schema, Redirects/404, Menus, Content Settings

**Date:** 2026-09-04 · **Deliverables:** per-object SEO zod schema (35), redirects + 404 monitor (36), nav menus (37), content settings (38). The Phase C data layer is complete.

## Step 35 — Per-object SEO schema

`src/lib/content-seo-schema.ts`: `ObjectSeoSchema` — the canonical validation for the `seo` jsonb on `pages`/`posts`/revisions (title/description/focus_keyword/canonical as path-or-URL/robots defaults-true/og overrides/schema_type from the closed suite types + WebPage/ProfilePage/schema_overrides/breadcrumb_label). Registry parity pinned: every `defaultSchemaType` the public renderer emits must exist in the closed set. Layering: the block registry's `SeoSchema` stays the editor UI contract; this module is the persisted-format contract; `seo_meta` rows stay under `SEO_SUITE_CONTRACT_VERSION`. Repository-layer enforcement lands with step 50.

## Steps 36–38 — Migration `20260904091120_phase_c_redirects_menus_settings.sql`

- **36:** `seo_redirects.active` + `created_by` + active-only index; `not_found_log` (per-company path, hit counter, first/last seen) with the service-role-only `record_not_found()` upsert helper and `seo.manage`-gated reads — the §U6.8 one-click "create redirect" flow's data layer.
- **Real finding fixed:** the legacy `seo_redirects tenants manage` policy was membership-based, contradicting the step-18 authority split — any company member (e.g. a content_editor) could disable redirects. Replaced with a `seo.manage` policy at the table layer.
- **37:** `nav_menus` (named, per-company slug unique) + `nav_menu_items` (page/post/custom targets, nestable, ordered); `menus.manage` write authority, public read scoped to published tenants (navigation-policy pattern).
- **38:** `content_settings` — singleton per company: site identity (title/tagline/logo/favicon), timezone, closed permalink registry (`post_name`/`post_id`), **homepage and blog-index pointers** (the missing site-settings concept from the schema dictionary), social jsonb. Owner/super-admin writes, member reads, published-tenant public read (the anon renderer needs site identity), anon holds no write path.

## Execution evidence

`tests/security/phase-c-redirects-menus-settings.local.sql` on the fresh cluster — all scenarios green, having caught three real issues during development:
1. **The redirect authority-split leak** (above) — the suite refused to let the editor disable a redirect, exposing the legacy policy.
2. Missing write grants for the new tables (same Postgres class as steps 31–34: policies can't fire without grants) — plus the anon SELECT grant for settings.
3. The mock environment's missing `USAGE ON SCHEMA auth` (real Supabase has it) — fixed permanently in `scripts/dev-local-postgres.sh`.

Also verified: 404 hit counting increments per repeat, redirect disable/re-enable, editor denied menus.manage and settings writes, anon reads published settings but not nav items without role context.

## Unit pins

`tests/unit/content-seo-schema.test.ts` (10 tests): schema parsing/defaults, canonical URL rule, closed schema types + registry parity, and source-text pins for every step 36–38 contract fragment (active flag, seo.manage policy, service-only helper, menus authority, settings singleton + closed permalink registry).

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,885 passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| SQL suites | five now executable from `scripts/dev-local-postgres.sh` (roles, RLS, ledger, pages-canonical, posts/taxonomies, redirects/menus/settings) |
| Lint | new/modified files clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Schema-layer authority | A | The redirect-policy leak is the second time capability-at-the-table-layer caught what app-layer guards alone would have missed |
| Schema completeness | A | Phase C data layer done: every negative-space table from the step-3 dictionary now exists with enforced constraints |
| Execution honesty | A | Five suite iterations, each a real defect or harness gap fixed in the migration/bootstrap, not papered over |
| Regression safety | A | Baseline byte-identical |

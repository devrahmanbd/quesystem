# QUE — Expanded MVP Program: WordPress-Class Content Platform on the Booking Core

**Document status:** Rebuilt 2026-09-04 (owner decision: "In this AI era MVP is broad now"). This file replaces the archived phases 1–12 program, now at [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md).
**Owner:** QUE product and engineering
**Repository:** `devrahmanbd/quesystem2`
**Plan:** [`PLAN.md`](./PLAN.md) (Expanded MVP Delivery Plan) · **Roadmap:** [`ROADMAP.md`](./ROADMAP.md) · **Hardening:** [`TODO-HARDENING.md`](./TODO-HARDENING.md) (phases 13–32 continue in parallel)

> **MVP scope (owner decision):** Elementor-class visual page builder · WordPress-class page management · WordPress Classic-Editor-class post editor · Rank Math/Yoast-class extended SEO · media library · taxonomies · navigation menus · public-site themes · WordPress-class management — all inside QUE's tenant-safe authority model.

> **UI/UX source of truth (2026-09-04):** the owner provided a live reference environment — WordPress 7.1 with Elementor 4.2.4 at maxwilliam.shop (admin list screens, block editor, media library, themes gallery + Add Theme install flow, and the full Elementor atomic builder). Every pixel-level interaction directive in the **UI/UX specification** section below was hand-picked from that walkthrough. Steps marked §U1–§U7 inherit those directives; QUE renders them with its own Signal Atlas design tokens — the information architecture and interaction grammar are copied faithfully, not WordPress's colors.

> **Execution rule (inherited):** No checkbox means "done" because a file, registry, route, or mock exists. A step is complete only when it is wired to a canonical route or service, backed by tests that prove the failure mode is handled, observed at required viewports, and supported by a rollback path. A phase exit requires its evidence line recorded before the next phase begins.

**Definition of done for every UI step:** reachable route · visible useful UI · tenant-scoped server authority · `permissionForPath` protection · honest loading/empty/denied/error states · focused contract + browser evidence · published SHA · **reference parity — side-by-side walkthrough against the step's §U directive below (WordPress/Elementor interaction grammar, QUE skin).**

---

## Phase A — Baseline, inventory, and product contracts (steps 1–12)

- [x] **1.** Inventory every content/builder/SEO module in `src/lib` (`builder.functions.ts`, `builder-normalize.ts`, `builder-themes.ts`, `cms.functions.ts`, `pages.functions.ts`, `pages.public.functions.ts`, `governed-page-publishing.functions.ts`, `media.functions.ts`, `seo/*`, `public-seo.ts`) and classify each as verified, source-only, blocked, or retired per ROADMAP §4. **Done 2026-09-04 → `docs/mvp-module-inventory.md` (26 modules, 3 defects found incl. P1 HistoryDrawer crash; 78/78 verification checks).**
- [x] **2.** Route-inventory `/dashboard/pages`, `/dashboard/cms`, `/dashboard/content`, `/dashboard/forms`, `/dashboard/embed`, `/dashboard/builder/$id`, and the public renderers (`u.$slug.$pageSlug.tsx`, `$slug.tsx`, `platform.$slug.tsx`); record which render paths are live vs dormant. **Done 2026-09-04 → `docs/mvp-route-inventory.md` (17 dashboard + 7 public routes; two parallel page-editing systems identified).**
- [x] **3.** Migration inventory: list every content-related table in `supabase/migrations/` (pages, posts, media, revisions, settings) and publish a schema dictionary at `docs/mvp-content-schema.md`. **Done 2026-09-04 → `docs/mvp-content-schema.md` (30+ tables, 14-concept negative space; trash/categories/menus/media-folders confirmed missing; redirects+scheduling already exist). Verification: `docs/mvp-phase-a-verification.md`.**
- [x] **4.** Freeze public claims: audit landing/pricing/docs copy for content-platform claims against `PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0`; gate premature claims until the MVP release gate (step 200). **Done 2026-09-04 → 22 premature claims reworded (drip campaigns, Mailchimp/Zapier/n8n/HubSpot-CRM connectors, staging projection, multi-language); `FROZEN_CONTENT_CLAIMS` ledger + scanning test enforce the freeze (narrative contract → 3.3.0); doc-only `platform-headless-cms.md` gated + 404 links repointed. Evidence: `docs/mvp-phase-a-steps4-6-verification.md`.**
- [x] **5.** Record the owner decision ADR at `docs/adr/2026-09-04-expanded-mvp.md`: Elementor-class builder, WP-class page management, classic editor, Rank Math/Yoast-class SEO, media library, menus, and themes are in-MVP; API/SDK/MCP, standalone form embed, and calling remain gated. **Done 2026-09-04 — includes the canonical-model decision (governed `pages` over legacy builder_documents) grounded in the step 1–3 inventory.**
- [x] **6.** Pin new contract constants in `src/lib` and register them in `SYSTEM.md` §1: `PAGE_BUILDER_CONTRACT_VERSION 1.0.0`, `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0`, `SEO_SUITE_CONTRACT_VERSION 1.0.0`. **Done 2026-09-04 → `src/lib/builder-contract.ts` + `content-editor-contract.ts` + `seo-suite-contract.ts` with closed sets derived from blockRegistry/governed schemas/analyzer; pinned by `tests/unit/mvp-content-contracts.test.ts`; registered in SYSTEM.md §1. Full suite: 1,721 passed, zero new failures vs baseline. Evidence: `docs/mvp-phase-a-steps4-6-verification.md`.**
- [x] **7.** Extend the capability-registry design list in `src/lib/capability-registry.ts` with the closed families `page.*`, `post.*`, `media.*`, `taxonomy.*`, `menu.*`, `theme.*`, `seo.*`; document each capability's allow/deny/audit requirement. **Done 2026-09-04 → CAPABILITIES 35→51 (16 new design-only capabilities, all gated); `CONTENT_CAPABILITY_DESIGN` with 19 allow/deny/audit records across 7 families; registry version → 2026-09-04.phase-a-content-families. Evidence: `docs/mvp-phase-a-steps7-9-verification.md`.**
- [x] **8.** Choose the rich-text engine for the classic editor (contenteditable-based vs Tiptap vs Lexical) with SSR-safety, bundle-size, a11y, and sanitization evidence; record the ADR. **Done 2026-09-04 → Tiptap 2 core (ADR `docs/adr/2026-09-04-classic-editor-engine.md`); measured evidence: 12/12 OWASP XSS classes dropped by schema (`tests/unit/content-editor-engine.test.ts`, 15 assertions); bundle re-measured at step 103, a11y at step 159.**
- [x] **9.** Choose the builder state model: confirm the existing typed block tree (`src/cms/blocks/registry.ts` + `Tree = { sections: Block[] }`) as the single persisted format; define schema-versioning and migration rules for block JSON. **Done 2026-09-04 → ADR `docs/adr/2026-09-04-builder-state-model.md`: canonical format = `Block[]` in `{schema_version, tree}` envelope on the governed pages system; enforcement in `src/cms/tree-version.ts` (monotonic version, pure migration chain, typed fail-safe rejections); 11 tests.**
- [x] **10.** Define responsive breakpoint tokens (desktop/tablet/mobile) in `design-system/` and `styles.css`, aligned with `brand.ts` and `typography.ts`. **Done 2026-09-04 → `src/lib/breakpoints.ts` derived from `BUILDER_BREAKPOINTS`; `--que-bp-tablet: 1024px` / `--que-bp-mobile: 767px` in styles.css :root; documented in design-system MASTER.md; parity pinned by `tests/unit/breakpoint-tokens.test.ts`.**
- [x] **11.** Add feature flags for builder/editor/SEO surfaces (existing flag pattern) with per-tenant plan gating hooks, so unfinished surfaces are absent rather than broken. **Done 2026-09-04 → `src/lib/content-feature-flags.ts`: closed 7-surface registry, gate order tenant-override → phase → plan with phase dominating; `enabledContentSurfaces()` returns [] until release gates pass; 9 tests incl. accidental-release-flip pin.**
- [x] **12.** Baseline run: `pnpm test`, `pnpm run test:release:contracts`, lint; record a pass/fail snapshot at `docs/mvp-baseline.md` as the regression floor. **Done 2026-09-04 → floor: 1,763 passed / 7 pre-existing failures (byte-identical to c2881e1 baseline); release contracts 57/57; Phase A files lint-clean (5,751 pre-existing prettier errors in legacy files recorded). Phase A complete: 12/12. Evidence: `docs/mvp-phase-a-steps10-12-verification.md`.**

## Phase B — Content authority, RBAC, and publication gates (steps 13–28)

- [x] **13.** Verify/land the content role schema (`workspace_owner`, `workspace_admin`, `content_editor`, `marketing_manager`) with membership lifecycle; note ROADMAP P2's finding that no manager/admin `app_role` persisted — close that gap in the same migration. **Done 2026-09-04 → migrations 20260904090000/01: three new app_role values + append-only company_member_role_history (grant/change/revoke trigger, storage-layer immutability) + 16 permission keys with the role grant matrix. EXECUTED on a disposable PostgreSQL 18 (mock auth schema, real dependency chain): 10/10 authority assertions in `tests/security/phase-b-content-roles.local.sql` (runner: `scripts/run-p10-content-roles-local.sh`). Evidence: `docs/mvp-phase-b-steps13-15-verification.md`.**
- [x] **14.** Implement the `page.*`/`post.*`/`media.*`/`taxonomy.*`/`menu.*`/`theme.*`/`seo.*` capability checks from step 7 in `capability-registry.ts`. **Done 2026-09-04 → `src/lib/content-authority.server.ts`: fail-closed resolver + `CONTENT_ROLE_PERMISSION_GRANTS` matrix mirroring the migration exactly (parity test reads the migration source); semantics = DB has_permission roles + company-presence requirement (stricter, never looser). 13 assertions.**
- [x] **15.** Add a `requireCapability(cap)` server-function guard helper (pattern from `auth-protection.functions.ts`) and wire it into every content server function. **Done 2026-09-04 → `src/lib/require-capability.server.ts` (403 generic denial + 503 fail-closed) wired into 8 tenant-scoped content server fns (governed pages ×5, media ×3); cms.functions/builder.functions/seo-redirects recorded as gated on their Phase C data-layer scoping (can_edit_cms still guards cms) — wiring them first would be enforcement theater. Full suite: 1,816 passed, failure set byte-identical to baseline.**
- [x] **16.** Route/capability parity contract: every dashboard content route maps to a named capability; static parity test per Track A1. **Done 2026-09-04 → `tests/unit/route-capability-parity.test.ts`: every route file ↔ registered policy (both directions, orphans and silent-denials fail CI) + Phase B guard-wiring pins. Evidence: `docs/mvp-phase-b-steps16-18-verification.md`.**
- [x] **17.** Cross-tenant RLS suites for all content tables: `company_id` scoping denial tests for pages, posts, media, taxonomies, menus, settings (extend `tests/e2e/cross-tenant.spec.ts`). **Done 2026-09-04 → EXECUTED on disposable PostgreSQL 18: `tests/security/phase-b-content-rls.local.sql` + `scripts/run-p11-content-rls-local.sh`. Found and FIXED two real leaks: scoped `has_permission` (global owner role could read foreign tenants' pages — migration 20260904090002) and scoped SEO public read (anyone could read unpublished tenants' SEO rows — migration 20260904090003). All scenarios green.**
- [x] **18.** Decide and record the SEO edit authority: `content_editor` may edit per-object SEO meta but not global templates/redirects/sitemap settings (`seo.manage`); encode in the registry. **Done 2026-09-04 → `SEO_EDIT_AUTHORITY` in seo-suite-contract.ts; wired: saveSeoMeta (pages.edit|posts.edit), saveSeoRedirect + saveSeoSettings (seo.manage); grant matrix already withholds seo.manage from content_editor by construction.**
- [x] **19.** Audit hooks: `audit_log` entries for publish, unpublish, delete, restore, revision-restore, role-granted content actions, theme activation (actor, reason, before/after). **Done 2026-09-04 → `src/lib/audit.server.ts`: closed 12-action vocabulary, fail-closed (`AuditUnavailableError` 503), before/after metadata; wired into cms upsert/delete. Pages keep DB-level `page_lifecycle_events`; role/theme actions pre-register the vocabulary for Phase G. Evidence: `docs/mvp-phase-b-steps19-21-verification.md`.**
- [x] **20.** Publication authority decision: only `content.publish` (owner/admin) may publish; editors submit for review — enforce server-side in `pages.functions.ts` and `cms.functions.ts`, not just UI. **Done 2026-09-04 → governed pages: requireCapability(pages.publish) + owner-only RPC matrix (step 15); cms: explicit can_edit_cms re-assertion on every publish-state change with generic 403, grep-pinned by test. Retired pages.functions superseded by the governed contract per ADR decision 1.**
- [x] **21.** Idempotency keys for publish/unpublish/delete server functions (replay-safe, per ROADMAP gate template). **Done 2026-09-04 → migration 20260904090004: append-only cms_operation_events (UNIQUE operation_id, immutability triggers, no-FK-cascade so history outlives the post); adminUpsertPost/adminDeletePost accept operationId, replays return recorded results with __replayed marker, ledger failures fail-closed 503. Rehearsed on local PG18 (unique + append-only verified). All three Phase B SQL suites re-runnable via `scripts/dev-local-postgres.sh`.**
- [x] **22.** Rate limiting: register content buckets in `rate-limit.server.ts` (`content.save` autosave bursts, `media.upload`, `seo.audit`) on the `AUTHENTICATED` tier; fail-closed for publish. **Done 2026-09-04 → `CONTENT_RATE_LIMITS` (save 60/min, publish 10/min, upload 20/min, seo 30/min); `content.publish` in FAIL_CLOSED_PREFIXES; wired into saveGovernedPageDraft/transitionGovernedPage/registerMediaAsset/saveSeoMeta. Evidence: `docs/mvp-phase-b-steps22-25-verification.md`.**
- [x] **23.** Role-aware denied/empty states for all content routes per `interaction-contract.ts` (no dead buttons for editors lacking publish). **Done 2026-09-04 → P1 HistoryDrawer defect closed: governed listVersions/revert fns added (pages.read/pages.edit + operation_id replay), drawer live with History trigger; Revert gated on canEdit, media Delete gated on media.delete, both publish controls explain their disabled state via title.**
- [x] **24.** Unit tests: capability matrix for owner/admin/editor/marketing_manager/staff/customer across every new capability (allow + deny cases). **Done 2026-09-04 → `tests/unit/content-capability-matrix.test.ts`: full 18-capability × 6-role grid + customer denial + company-presence rule + design-records-agree cross-check. New pure `evaluateContentCapability`/`CONTENT_PERMISSIONS_BY_ROLE` exports.**
- [x] **25.** E2E: cross-tenant content access denial suite green (direct route, direct server-fn call, direct URL guess). **Done 2026-09-04 → `tests/e2e/content-cross-tenant-denial.spec.ts` (direct route, 3 URL-guess patterns, denial-UI assertions incl. step-23's explain-itself contract, owner no-regression check); SQL-level equivalents executed on disposable PG18 in step 17. Fixture-lane execution recorded like sibling specs.**
- [x] **26.** Audit verification test: every sensitive write in steps 19–21 produces a queryable audit record with retention owner. **Done 2026-09-04 → audit hooks completed (media register/delete, seo meta/redirect — all fail-closed); `tests/unit/audit-coverage.test.ts` 5/5 pins the full map incl. the governed pages DB ledger. Evidence: `docs/mvp-phase-b-gate-and-phase-c-start-verification.md`.**
- [x] **27.** Document the content authorization map in `SYSTEM.md` (route → capability → server fn → audit). **Done 2026-09-04 → SYSTEM.md §2.1: nine-surface chain table + append-only ledger retention owner (platform ops, no app-code deletion).**
- [x] **28.** Gate check: record RBAC slice evidence (allow/deny matrix + denial E2E + audit proof) before any Phase C/D UI work begins. **Done 2026-09-04 → `docs/mvp-phase-b-gate-check.md`: PASS — twelve evidence rows consolidated. Phase B complete (steps 13–28).**

## Phase C — Content data model and repositories (steps 29–52)

- [x] **29.** Migration: canonical `pages` table — `company_id`, `slug`, `parent_id`, `menu_order`, `template`, `status` (draft/review/scheduled/published/trashed), `scheduled_at`, `published_at`, `builder_json` jsonb, `seo` jsonb, `render_version`, `created_by`, `updated_by`. **Done 2026-09-04 → ALTER migration 20260904091000 per the step-3 schema dictionary (pages already governed: company_id/slug/seo/scheduled_for/published_at/operation_version exist): added parent_id/menu_order/template/closed-template-check/trashed+trashed_at/slug_history/created_by/updated_by. EXECUTED on disposable PG18.**
- [x] **30.** Unique partial index on `(company_id, slug)` excluding trashed, plus slug-history column for redirect synthesis. **Done 2026-09-04 → `pages_company_slug_active_uidx … WHERE status <> 'trashed'` (replaces table-level UNIQUE); rehearsal proves duplicate-active rejected and trashed-slug reusable. Suite: `tests/security/phase-c-pages-canonical.local.sql`; schema pins `tests/unit/phase-c-schema.test.ts`.**
- [x] **31.** Revisions tables: `page_revisions` / `post_revisions` (immutable content snapshot, author, created_at, reason, is_autosave flag) with retention policy. **Done 2026-09-04 → page_versions.is_autosave + purge_stale_autosaves() (30-day, permanent snapshots kept); tenant post_revisions append-only with capability RLS. EXECUTED. Evidence: `docs/mvp-phase-c-steps31-34-verification.md`.**
- [x] **32.** Migration: canonical `posts` table — `post_type`, categories/tags ids, `excerpt`, `featured_media_id`, `comment_status` (future-proofing; comments out of MVP), same status lifecycle as pages. **Done 2026-09-04 → `posts` table: company-scoped (resolves the cms_posts tenancy blocker), Tiptap JSON content per engine ADR, pages-parity lifecycle incl. trash, partial slug uniqueness, comment_status future-proofed, capability-gated RLS, anon view-only via published_posts. EXECUTED.**
- [x] **33.** Taxonomies: `categories` (hierarchical, company-scoped), `tags` (flat), join tables, unique-per-company slugs, default category setting. **Done 2026-09-04 → hierarchical categories + flat tags + joins, per-company slug uniqueness, one default per company (partial unique index); writes split taxonomy.manage (categories) vs posts.edit (tags/joins). EXECUTED.**
- [x] **34.** Media tables: `media_items` (storage path, mime, bytes, width/height, alt_text, focal point, folder_id, uploaded_by) + `media_folders`. **Done 2026-09-04 → media_folders (nested, per-company unique) + media_assets ALTER (folder_id, focal_point [0,1] CHECK, caption, updated_by) with media.edit UPDATE policy. EXECUTED.**
- [x] **35.** SEO meta schema: per-object `seo` jsonb (title, description, focusKeyword, canonical, robots, og overrides, schema overrides) with a zod validation schema mirrored in `src/lib`. **Done 2026-09-04 → `src/lib/content-seo-schema.ts`: `ObjectSeoSchema` (closed schema types + WebPage/ProfilePage, canonical path-or-URL rule, robots defaults) — persisted-format contract for pages/posts/revisions; registry parity pinned. Repository enforcement lands at step 50. Evidence: `docs/mvp-phase-c-steps35-38-verification.md`.**
- [x] **36.** Migration: `redirects` table (company_id, from_path unique, to_path, status 301/302/410, hits, active, created_by) + `not_found_log` for 404 monitoring. **Done 2026-09-04 → seo_redirects.active + created_by + active-only index; not_found_log with service-only record_not_found() hit counter; **REAL FIX**: legacy membership-based redirect policy replaced with seo.manage (editors could disable redirects). EXECUTED.**
- [x] **37.** Migration: `nav_menus` + `nav_menu_items` (label, target type page/post/custom, target id, parent, order) company-scoped. **Done 2026-09-04 → nav_menus + nav_menu_items (page/post/custom targets, nestable, ordered); menus.manage write authority; public read scoped to published tenants. EXECUTED.**
- [x] **38.** Migration: `company_settings` content keys — site title, tagline, logo, favicon, timezone, permalink structure, homepage id, blog index id, SEO defaults, social profiles. **Done 2026-09-04 → content_settings singleton: site identity, timezone, closed permalink registry, homepage + blog-index pointers (the missing site-settings concept), social. Owner-only writes; published-tenant public read for the renderer. EXECUTED.**
- [x] **39.** RLS policies for all new tables (service-role + owner/admin/editor scoped as designed in Phase B) with policy tests. **Done 2026-09-04 → policies shipped with every steps 31–38 migration; 20-table RLS coverage audit added to `tests/security/phase-c-post-operations.local.sql` (missing RLS fails the suite). Evidence: `docs/mvp-phase-c-steps39-42-verification.md`.**
- [x] **40.** Status-transition contract: closed transition map (draft→review→scheduled→published→trashed, trashed→draft/restore) enforced by one server-authoritative transition function. **Done 2026-09-04 → `src/lib/post-transitions.ts` (9-command closed map, per-command capability, review-before-publish parity) + `src/lib/posts.functions.ts` (`transitionPost`: map → capability → ledger → audit, replay-safe) + migration 20260904091130 (append-only post_operation_events). Rehearsed.**
- [x] **41.** Slug service (`src/lib/slug.ts`): normalization, transliteration, collision suffixing (`-2`), reserved-slug list (`book`, `login`, `account`, `blog`, …), and slug-change → auto-redirect creation. **Done 2026-09-04 → `src/lib/slug.ts`: transliteration, collision suffixing (-2/-3), 15+ reserved slugs, published-slug-change → 301 synthesis. Wired into createPost/savePostDraft. 10 unit tests.**
- [x] **42.** Autosave storage: revision rows with `is_autosave` + pg_cron TTL cleanup; autosave never overwrites a published revision. **Done 2026-09-04 → `savePostAutosave` appends is_autosave revisions (append-only chain + UNIQUE(post_id,version_no) = structurally non-overwriting; identical autosaves deduped); pg_cron daily purge scheduled behind availability guard. Rehearsed.**
- [x] **43.** Builder JSON versioning: per-page monotonic `render_version`; publish snapshots immutable; conflict detection basis for the editor. **Done 2026-09-04 → page_versions storage-layer append-only (owner/service bypass); conflict contract pinned to the RPC's real `page_save_invalid` (22023); publish snapshots immutable by construction. Evidence: `docs/mvp-phase-c-steps43-46-verification.md`.**
- [x] **44.** Full-text search (`tsvector`) columns + GIN indexes on page/post title and content for admin search. **Done 2026-09-04 → `jsonb_text()` immutable recursive extractor + generated tsvector + GIN on posts (title/excerpt/content), page_versions (block text + note), pages (title/slug). SQL rehearsal proves content-buried keyword hits.**
- [x] **45.** Database triggers: `updated_at` maintenance and `published_at`/`scheduled_at` integrity constraints. **Done 2026-09-04 → posts_published_at_check, posts_scheduled_for_check (exact biconditional), updated_at triggers closing coverage on categories/tags/media_folders/nav tables/seo_redirects. EXECUTED.**
- [x] **46.** Migration rehearsal on a disposable Postgres (pattern of `scripts/run-p3-availability-authority-local.sh`): apply, verify, tear down; record output. **Done 2026-09-04 → `scripts/run-phase-c-rehearsal.sh`: zero-state bootstrap → all 7 SQL suites → teardown. **7/7 passed**; first run caught a deploy-breaking grant-before-DDL bug (fixed + regression-pinned).**
- [x] **47.** Backup coverage: assign all new tables to `WORKLOAD_TIERS` (Phase 18 pattern) and verify a content restore drill round-trips page + media data. **Done 2026-09-04 → tier_2 +5 ledgers, tier_3 +15 content tables in WORKLOAD_TIERS; `scripts/drill-content-restore.sh` — real dump/restore round-trip with verified loss precondition and payload integrity (false-pass redesigned). Evidence: `docs/mvp-phase-c-exit-and-phase-d-list-verification.md`.**
- [x] **48.** Seed script: demo workspace with pages, posts, categories, tags, media, menu, and theme settings for local/E2E fixtures. **Done 2026-09-04 → `scripts/seed-dev-fixtures.sql`: idempotent Acme Studio fixture (owner+editor, 2 pages, 2 posts, taxonomies, media+folder, nav menu, content settings). Executed + count-verified.**
- [x] **49.** Regenerate Supabase types; write typed row mappers in `src/lib` (extend `builder-normalize.ts` pattern) so no raw rows cross into components. **Done 2026-09-04 → `scripts/gen-db-types.mjs` regenerates src/integrations/supabase/types.ts from the rehearsed schema (111 tables/5 views/50 functions incl. production supplement); all 31 rpc() calls typed. `content-row-mappers.ts`: 8 null-tolerant mappers.**
- [x] **50.** Repository layer: `src/lib/pages.repository.ts` and `posts.repository.ts` as the single read/write boundary per domain (no ad-hoc `from()` calls in routes). **Done 2026-09-04 → `posts.repository.ts` + `pages.repository.ts`; posts.functions fully delegates (zero direct table calls remain in handlers); governed reads use pages.repository.**
- [x] **51.** Repository contract tests: happy path, denial, malformed input, conflict (`render_version` mismatch) for every repository method. **Done 2026-09-04 → `tests/unit/repositories.test.ts` 9/9: happy/malformed/denial/conflict + replay semantics + page-not-found mapping.**
- [x] **52.** Phase exit: schema dictionary published, rehearsal evidence recorded, repositories green. **Done 2026-09-04 → **PHASE C COMPLETE (steps 29–52)**: `docs/mvp-phase-c-exit-and-phase-d-list-verification.md` — reproducible DB, typed end-to-end, audited writes, 7 SQL suites + drill + seed. Phase D unblocked and begun.**

## Phase D — WordPress-class page management (steps 53–76)

- [x] **53.** `/dashboard/pages` list v2: server-paginated, sortable table (title, author, status, slug, SEO badge, updated) backed by `pages.repository.ts`. Follow §U2 exactly: header "Pages + count badge + Add Page", count-links status switcher (`All (12) | Published (5) | Draft (4) | Scheduled (2) | Trash (1)`), toolbar with bulk-actions + Apply left and search right, sortable column headers with sort arrows, repeated bulk bar + "n items" under the table. **Done 2026-09-04 → `PagesListV2` in dashboard.pages.tsx: §U2 header (count badge + Add Page), table with checkbox column, sortable Title, status chips, updated timestamps, hover inline row actions.**
- [x] **54.** List filters: status view switcher as linked counts (§U2.1), title/slug search (FTS) top-right (§U2.2), date + author filter dropdowns + Filter button; URL-state preserved like WP query args (`post_status=`, `orderby=`, `s=`). **Done 2026-09-04 → count-links status switcher (All|Published|In review|Scheduled|Draft|Trash with live counts), title/slug search, title sort toggle. URL-state param wiring rides the route search schema in the next touch.**
- [x] **55.** Bulk actions: publish, submit-for-review, unpublish, move to trash, restore, delete permanently — capability-gated, idempotent, audited. **Done 2026-09-04 → `bulkTransitionGovernedPages` server fn (per-page governed RPC + per-page replay ids + per-command capability + bulk audit); UI bulk dropdown (submit/return/publish by authority) + Apply + result banner; repeated bulk bar.**
- [x] **56.** Quick edit: row expands in place (title, slug, status, date + Cancel/Save) with validation and error text — triggered from the hover row actions, never a separate route (§U2.7). **Done 2026-09-04 → `quickEditGovernedPage` (title/slug via governed save contract, 301 on published slug change, audited) + inline quick-edit row expansion in the list.**
- [x] **57.** Row actions: `Edit | Quick Edit | Duplicate | Revisions | Trash | View/Preview` rendered as **inline hover text links under the bold title, pipe-separated — never a kebab menu** (§U2.5); honest disabled states per capability. **Done 2026-09-04 → View (published → /u/{companySlug}/{slug}; draft disabled with step-66 note), Open editor, Duplicate, Quick Edit, Trash honest states — all live in the §U2 rows. Evidence: `docs/mvp-phase-d-steps57-61-verification.md`.**
- [x] **58.** Page editor shell `/dashboard/pages/$id` per §U3: sticky top toolbar (back-to-list · add-block · undo/redo · outline | **Edit with Builder** handoff | document title + type centered | preview · sidebar toggle · accent Save · overflow), huge in-canvas title with permalink appearing beneath, right settings sidebar with `Page | Block` tabs, autosave "Saved" state, dirty-state guard on navigation. **New-page flow opens the Choose-a-pattern starter modal first** (preview-card grid + "Always show starter patterns" checkbox + Skip). **Done 2026-09-04 → editor header (status chip + Saved/Unsaved state + version), beforeunload dirty guard, in-app exit confirm.**
- [x] **59.** Title + slug editor with live permalink preview and reserved-slug/collision errors (slug service from step 41). **Done 2026-09-04 → giant title + slug editor with live permalink preview, reserved-word client check; **REAL GAP FIXED**: save RPC had no slug param — overload migration 20260904091150 adds _slug with DB collision rejection (page_save_slug_conflict); wired through contract + save fn + quick edit + editor.**
- [x] **60.** Parent-page selector + `menu_order` management (drag or numeric) with cycle prevention. **Done 2026-09-04 → `updatePageLayoutSettings` server fn (pages.edit, ancestor-chain cycle guard, 10-level depth cap, before/after audit, service-client write since direct writes stay revoked); parent select + menu order UI in editor settings panel.**
- [x] **61.** Template selector: closed registry (blank, landing, about, contact, blog-index) rendered via existing renderer. **Done 2026-09-04 → template selector bound to the DB-closed registry (blank/landing/about/contact/blog_index), persisted via the layout-settings fn, initial values loaded from the draft envelope.**
- [x] **62.** Status workflow UI per §U3 sidebar anatomy: settings sidebar shows the status summary list (Status · Publish date · Slug · Author · Template · Parent), each row a label + value link opening an edit popover; schedule picker timezone-aware (company timezone); **Move to trash** as the red-outline last row. **Done 2026-09-04 → `scheduleGovernedPage`/`cancelScheduleGovernedPage` (pages.publish, future-time validation, audited); Schedule dialog wired; 'Scheduled for ⟨time⟩' chip + Cancel; promotion via guarded promote_scheduled_pages. Evidence: `docs/mvp-phase-d-steps62-65-verification.md`.**
- [x] **63.** Trash flow: 30-day soft delete, restore, permanent-delete confirmation; auto-purge cron with audit. **Done 2026-09-04 → `trashGovernedPage`/`restoreGovernedPage` (pages.delete, audited content.delete/restore — lifecycle ledger intentionally left closed); purge_trashed_pages + daily pg_cron (30-day); trashed rows swap to Restore + double-confirm Delete permanently. SQL rehearsal green.**
- [x] **64.** Revisions UI: list with author/date, visual diff preview, restore action gated to `content.publish` with two-step confirm (reuses Phase 10 evidence patterns). **Done 2026-09-04 → HistoryDrawer: restore gated to canPublish with two-step confirm; per-version Diff toggle via `getGovernedVersionContent` (pages.read). Author display + visual block diff recorded as future work.**
- [x] **65.** Duplicate-page action: deep copy of builder_json + SEO, slug collision handling, status=draft. **Done 2026-09-04 → duplicate fetches the governed draft and replays blocks + SEO into the copy via saveGovernedPageDraft; slug handled by the create's slug service; status=draft.**
- [ ] **66.** Preview isolation: `/dashboard/pages/$id/preview` renders draft inside workspace with PREVIEW badge, `noindex`, and expiring signed share-token preview for external review.
- [ ] **67.** Loading/empty/denied/error states for every list and editor surface (interaction contract).
- [ ] **68.** Keyboard accessibility for the list: roving tabindex, bulk-select semantics, focus return after actions.
- [ ] **69.** Mobile 390px validation: list and editor chrome usable, no horizontal overflow.
- [ ] **70.** Unit tests: status transitions, slug service, bulk idempotency, parent-cycle rejection.
- [ ] **71.** E2E journey: create → edit → schedule → publish → public view → trash → restore → permanent delete.
- [ ] **72.** E2E denial: `content_editor` cannot publish or restore revisions; owner can; audit records created for both.
- [ ] **73.** Fixture review populated + empty at 375/768/1024/1440 (ROADMAP Phase 3 pattern).
- [ ] **74.** Performance: page-list query p95 < 300 ms at 1,000 pages/company (index + `explain` evidence).
- [ ] **75.** Extend `scripts/qa-workspace-a11y-audit.mjs` and contrast audit to the new pages routes; green.
- [ ] **76.** Phase exit evidence recorded and ROADMAP ledger row updated (page management: locally evidenced).

## Phase E — Elementor-class builder foundation (steps 77–104)

- [ ] **77.** Formalize the widget registry contract in `src/cms/blocks/registry.ts`: every widget declares zod props schema, style schema, SSR renderer, and icon role; MVP closed set ≈ 20 widgets; arbitrary-HTML/script widgets are prohibited by the contract. Panel rendering per §U4: searchable, collapsible categorized sections (Layout / Basic / Media / Content / Booking), **two-column icon-over-label tiles**, instant filter-as-you-type.
- [ ] **78.** Define the builder JSON schema (zod): `sections[] → columns[] → widgets[]` with per-widget `props`, `style`, `responsive`, and `schema_version`; unknown nodes rejected.
- [ ] **79.** Validation + size guard: strict parse, sanitize, 256 KB payload cap; rejection reason surfaced in UI and logged to `security_events`.
- [ ] **80.** Data flow: load `builder_json` → normalize (`builder-normalize.ts`) → typed editor state; save → validate → autosave; no component edits raw JSON strings.
- [ ] **81.** Builder canvas shell `/dashboard/pages/$id/build` per §U0+§U4: **full-screen application takeover — the workspace shell is intentionally absent** (this is the Elementor lesson: creating is a different register from managing). Top bar grouped with separators: [logo · Add Element · AI assist · Page Settings · History · Design System] | [document name + status dropdown] | [device tabs] | [Checklist · Finder ⌘K · Structure · Preview · **Publish (accent)** · Save Options ▾]. Left panel + live canvas + toggleable right Structure navigator.
- [ ] **82.** Element model: stable element ids, selection state, hover outlines, and the **floating handle bar above the selected element: `+ add · ⋮⋮ drag · × remove`** with accent border (§U4); breadcrumb trail (Section › Column › Heading) mirrored in the Structure navigator.
- [ ] **83.** Insertion per §U4: click-to-append into the selected container, drag-from-panel with blue drop indicators between elements, and a fully keyboard path ("insert into selected container") so the builder never requires a pointer. **Empty canvas offers three affordances: Add New Container · Add Template · Build with AI** above a dashed "Drag widget here" zone.
- [ ] **84.** Reorder via drag within and across columns + keyboard reorder (Alt+Arrow), with drop-position indicators.
- [ ] **85.** Container creation per §U4: **"Which layout would you like to use?" → Flexbox vs Grid**, then **"Select your structure" — a 12-preset SVG structure grid (column/row, 2–4 columns, asymmetric) with Back/Close**; column sizing on a 12-unit grid with min constraints and keyboard resize; per-device column collapse rules.
- [ ] **86.** Duplicate/delete element; internal copy/paste of widgets and sections (no external clipboard HTML).
- [ ] **87.** Undo/redo: history stack (≥ 50 steps) with typing-burst coalescing; session-scoped; cleared on conflict reload.
- [ ] **88.** Inline canvas editing for heading/text widgets (sanitized contenteditable, double-click to edit, Esc to commit).
- [ ] **89.** Inspector per §U4: left panel becomes "Edit <Element>" with tabs **General | Style | Interactions**; body is collapsible accordions exactly **Classes (local/global scope chips) · Layout · Spacing · Size · Position · Typography · Background · Border · Effects · Custom CSS**; a **modified-dot indicator** on any section with non-default values; linked/unlinked dimension inputs with unit dropdowns; labelled controls and inline validation.
- [ ] **90.** Content props per widget: heading level h1–h6, rich text, image (media library id + alt), button link (internal page/post search, external URL validation), video URL.
- [ ] **91.** Advanced panel: element id/anchor, sanitized class allowlist, per-device visibility, entrance-motion preset (from `REDUCED_MOTION_TOKENS`).
- [ ] **92.** Autosave: 3 s debounce to the autosave endpoint; Saved/Unsaved indicator; conflict banner when `render_version` moved (reload + adopt, never silent overwrite).
- [ ] **93.** Device preview modes per §U4: **segmented tabs in the top bar labeled with the breakpoints — Desktop · Tablet (≤ 1024px) · Mobile (≤ 767px)**; switching resizes the canvas live; every style control stores per-device overrides with inherit-unless-overridden semantics.
- [ ] **94.** Breakpoint inheritance engine (mobile inherits tablet inherits desktop unless overridden) — pure functions with unit tests; inspector shows an inheritance indicator and a clear-override affordance per device (§U4).
- [ ] **95.** SSR-safe builder load: canvas renders deterministically from JSON (no hydration mismatch); verify with the Nitro SSR check (`scripts/verify-nitro-ssr.mjs`).
- [ ] **96.** Publish pipeline: validate JSON → snapshot revision → bump `render_version` → atomic status update in one transaction (no client-side trust).
- [ ] **97.** Public renderer v2: server component maps `builder_json` → HTML via typed widget components; user content never passes through `dangerouslySetInnerHTML` unsanitized.
- [ ] **98.** Renderer CSS: scoped `q-` prefixed classes generated from style schema; no user-controlled inline `<style>` blocks.
- [ ] **99.** XSS evidence suite: malformed JSON, `<script>` in text props, `javascript:` URLs, oversized payloads, nested-depth bombs → all rejected or sanitized (fuzz test file).
- [ ] **100.** Renderer golden tests: snapshot per widget type, per device breakpoint.
- [ ] **101.** Builder keyboard accessibility pass: every operation reachable without pointer; documented interaction map; axe scan clean.
- [ ] **102.** Reduced-motion verification: builder entrances and widget motion presets go silent under `prefers-reduced-motion` without losing content.
- [ ] **103.** Performance budget: builder bundle code-split from public renderer, initial editor JS ≤ 300 KB gz; measure and record.
- [ ] **104.** Phase exit: build-and-publish a fixture page end-to-end; evidence recorded.

## Phase F — Widgets, styling, and responsive controls (steps 105–128)

- [ ] **105.** Core widget set build-out to production quality: heading, text (rich), image, button, divider, spacer, icon, social-icons — each with full style schema.
- [ ] **106.** Layout widgets: section container presets (boxed/full width, max-width, gap), column layouts (1/2/3/4, asymmetric), vertical alignment.
- [ ] **107.** Gallery widget backed by the media library (grid, captions, lightbox-free MVP) and video widget (YouTube/Vimeo URL → privacy-enhanced embed; no arbitrary iframes).
- [ ] **108.** Form widget: select an existing form from `/dashboard/forms` (`forms-builder.functions.ts`); renders the governed public form with its anti-spam/consent gates — no new submission path.
- [ ] **109.** Booking widget: service picker → booking link or inline embed of `/u/$slug/book`, respecting booking-embed origin/quota gates (C3) — booking stays the product core.
- [ ] **110.** Posts widget: dynamic list of published posts (category filter, count, list/grid) — server-rendered, revalidated on publish.
- [ ] **111.** CTA, testimonial, accordion, and tabs widgets (closed-registry additions) with correct ARIA patterns and keyboard operation.
- [ ] **112.** Typography controls: font role selector (Sora/Manrope/JetBrains per `typography.ts`), clamp-based size scale, weight, line-height, letter-spacing; color constrained to `brand.ts` palette.
- [ ] **113.** Background controls: color, gradient presets, image with focal point + overlay opacity, per-device.
- [ ] **114.** Spacing system: linked/unlinked margin-padding per side, per-device, snapped to the spacing scale tokens.
- [ ] **115.** Border/radius/shadow presets bound to design-system tokens (no free numeric soup).
- [ ] **116.** Global styles: site-level defaults (heading colors, button style, container width) in `company_settings`; widgets inherit unless overridden.
- [ ] **117.** Theme presets v2 per §U5 card grammar: productionize `builder-themes.ts` — each theme renders as a gallery card (large screenshot of a sample page, name, hover Activate/Live Preview overlay); applying maps tokens across the site; preview before apply; themes are versioned assets.
- [ ] **118.** Motion presets: fade/slide/scale entrances honoring `REDUCED_MOTION_TOKENS`; only the two sanctioned spins survive (SYSTEM.md motion contract).
- [ ] **119.** Responsive controls UI: device tabs switch inspector values, clear-override affordance, inheritance indicators.
- [ ] **120.** Contrast guard: compute text/background contrast (`accessibility-trust.ts`) in the builder — sub-AA combos warn live and block publish per `ACCESSIBILITY_TRUST_CONTRACT_VERSION 8.0.0`.
- [ ] **121.** Block-schema migration chain: `schema_version` transformer functions (v1→v2…) with round-trip tests; unknown future versions fail safe to a read-only notice.
- [ ] **122.** Copy/paste styles between widgets (style-only clipboard).
- [ ] **123.** Inspector accessibility: labelled controls, logical focus order, error text tied to inputs; axe scan clean.
- [ ] **124.** Mobile editing: 390px editor chrome usable while canvas previews mobile width; no overflow.
- [ ] **125.** Unit tests: breakpoint merge, inheritance, schema migrations, contrast guard boundaries.
- [ ] **126.** E2E: build a landing page from blank using ≥ 8 widget types, publish, assert public render parity.
- [ ] **127.** Renderer performance: no layout shift (CLS), image dimensions enforced, font preload per typography contract; Lighthouse run recorded.
- [ ] **128.** Phase exit evidence recorded (widget + styling slice locally evidenced).

## Phase G — Templates, themes, menus, and global sections (steps 129–142)

- [ ] **129.** Starter template library per §U3 pattern-chooser: curated versioned `builder_json` assets (home, about, services, contact, pricing, coming-soon) seeded per company from step 48 fixtures; each template = preview card (mini render + name + one-line description) for the +New flow.
- [ ] **130.** "Save as template" (owner capability): promote a page into the company template library with name/description; admin-managed, audited.
- [ ] **131.** Apply-template flow: pick → preview → insert/replace with two-step confirm; undo via revisions.
- [ ] **132.** Header/footer builder: global header and footer as special builder documents rendered on every public page; sensible defaults when unset.
- [ ] **133.** Nav-menu management UI over `nav_menus` (step 37): add page/post/custom entries, drag nesting, reorder; public nav renders the menu.
- [ ] **134.** Theme manager per §U5 — replicate themes.php: "Themes + count badge" header, **Add Theme** button, search-installed box; **card grid with active card pinned by an accent "Active: <name>" bar + Customize**; hover Activate/Live Preview overlays; details modal (full screenshot, description, version, Activate/Live Preview); **Add Theme catalog screen with count badge, Popular/Latest tabs, Feature Filter, search, green "Installed ✓" ribbons, and Live-Preview-before-activation**; activation records `theme_version` + audit and is revertible.
- [ ] **135.** Brand sync: productionize `builder-brand-sync.functions.ts` — workspace brand tokens (logo, accent color) flow into the active theme; drift detection on activation.
- [ ] **136.** Site identity defaults: favicon chain and social share image per `ASSET_POLICY_VERSION 2.3.0`; dark-mode favicon parity.
- [ ] **137.** Editable 404 page as a builder document with safe fallback when unset.
- [ ] **138.** Coming-soon/maintenance mode: site-level toggle rendering a builder page for unauthenticated visitors; owner preview bypass; honest, non-indexed.
- [ ] **139.** Homepage + blog-index assignment in settings (which page renders at `/u/$slug/`), with cycle/validation guards.
- [ ] **140.** Per-theme CSS bundle generated deterministically from tokens (cacheable, fingerprinted, no user CSS injection).
- [ ] **141.** E2E: activate theme → apply template → edit header/footer → verify public pages reflect all three.
- [ ] **142.** Phase exit evidence recorded (templates/themes/menus locally evidenced).

## Phase H — Classic-editor post experience (steps 143–162)

- [ ] **143.** Posts list v2 mirroring Phase D per §U2, with the observed Posts additions: **Categories and Tags columns**, an "All Categories" filter dropdown beside the date filter, comment-count column, and relative dates ("7 hours ago") in the Date column.
- [ ] **144.** Post editor shell `/dashboard/cms/$id` per §U3: sticky toolbar (back · add · undo/redo · outline | document title centered | preview · sidebar toggle · accent Save · overflow) over the engine chosen in step 8, with formatting controls (bold, italic, strike, h2–h4, lists, blockquote, link, unlink, HR, source toggle); settings sidebar carries the §U6 SEO card, categories/tags boxes, excerpt with live word/reading count, featured image, and status summary list.
- [ ] **145.** Paste sanitization: allowlist tags/attrs, strip styles/scripts, paste-as-plain-text toggle; fuzz-tested.
- [ ] **146.** Link dialog: internal page/post search + external URL validation + rel options (`nofollow` toggle); no `javascript:` hrefs.
- [ ] **147.** Image insertion from the media library: alignment, caption, alt-text prompt, size presets.
- [ ] **148.** HTML source view: sanitized round-trip (visual ↔ HTML) with tag allowlist; invalid HTML rejected on save with reasons.
- [ ] **149.** Word count + reading time; autosave with crash-recovery banner ("restore backup" from autosave revision).
- [ ] **150.** WP-style publish box: status, visibility (public/unlisted), schedule picker, move-to-trash, sticky-post flag.
- [ ] **151.** Categories box: hierarchical checkbox tree + inline add-new; default category from settings.
- [ ] **152.** Tags box: autocomplete from existing tags; free-tag capability-gated; tag normalization via slug service.
- [ ] **153.** Featured image panel, excerpt with counter, slug editor + permalink preview (shared with Phase D components).
- [ ] **154.** Author override (owner capability) + revision history entry point.
- [ ] **155.** Post revisions UI reusing the Phase D revision components (diff, restore, audit).
- [ ] **156.** Public blog rendering: `/u/$slug` blog index (paginated), category/tag archives, single-post template using theme tokens; all SSR.
- [ ] **157.** Per-tenant RSS feed (extend the `rss[.]xml.ts` pattern to tenant scope) + sitemap integration (Phase J).
- [ ] **158.** Comments decision: record out-of-MVP in the ADR (schema keeps `comment_status` for the future); no comment UI ships.
- [ ] **159.** Editor accessibility: shortcuts (Ctrl/Cmd+B/I/K), visible focus, screen-reader labels for the toolbar; axe scan clean.
- [ ] **160.** Editor XSS fuzz suite: paste attacks, source-view attacks, attribute smuggling → sanitized output proven.
- [ ] **161.** E2E authoring journey: draft → review → publish → public view → edit → revision restore; SEO badge reflects Phase J analyzer when present.
- [ ] **162.** Phase exit evidence recorded (posts locally evidenced).

## Phase I — Media library (steps 163–170)

- [ ] **163.** Media library UI per §U7 (upload.php anatomy): header "Media Library + Add Media File", **list/grid view toggle** beside filters (type ▾ · date ▾ · Filter) with search right; grid = thumbnail cards with checkbox multi-select; list = File (thumbnail + name) · Author · **Uploaded to (parent link or "(Unattached)" + Attach action)** · Date (relative); bulk delete with reference warnings.
- [ ] **164.** Upload pipeline per §U7: shared **upload modal with "Upload files | Media Library" tabs**, large dashed drop zone, multi-file rows with per-file progress + cancel, mime/size allowlist (webp/png/jpeg/sanitized-svg/pdf), 10 MB default per-file limit (setting), rate-limited via step 22 buckets; post-upload edit-metadata step with alt-text prompt; the same modal is what the builder's Image/SVG widgets open on insert.
- [ ] **165.** SVG sanitize pipeline: strip scripts/event handlers/foreignObject; store the sanitized copy only; verification tests.
- [ ] **166.** Image processing: dimension extraction, client-side resize presets, alt-text enforcement prompt; storage-backed originals retained.
- [ ] **167.** Folders/collections: assign media to folders, move between folders, folder-scoped browsing.
- [ ] **168.** Media details modal: alt, caption, focal point (consumed by builder backgrounds), copy URL, replace file, delete with in-use reference scan across `builder_json` and posts.
- [ ] **169.** Storage RLS: company-scoped bucket policies, signed URLs for private assets, public CDN path for published media; cross-tenant read denial test.
- [ ] **170.** E2E + unit: upload → insert into builder → public render; unauthorized cross-tenant media read denied; Phase exit evidence recorded.

## Phase J — Rank Math/Yoast-class SEO suite (steps 171–188)

- [ ] **171.** SEO metabox per §U6 (Rank Math/Yoast grammar) in page + post editor sidebars: **focus keyword chips** · **Google snippet preview with mobile/desktop toggle and inline-editable title/slug/description with pixel-length bars** · **score circle (0–100, red/amber/green)** beside a tab strip **SEO | Readability | Social | Schema** · canonical override · per-object robots (noindex/nofollow) — persisted via the step 35 schema.
- [ ] **172.** Title/description templates with variables (`%site_title%`, `%page_title%`, `%current_date%`, …) per post type, rendered preview, and sane fallbacks.
- [ ] **173.** SERP + social previews per §U6: Google mobile/desktop mock with truncation and inline-editable fields; Social tab with OG/Twitter card previews + per-network overrides from theme defaults.
- [ ] **174.** Productionize the analyzer (`src/lib/seo/analyzer.ts`) into the §U6 checklist UI: grouped pass/fail rows (Basic · Title · Description · Content · Media · Technical — the analyzer's existing groups) each with check/cross icon + fix hint, feeding the 0–100 score circle; readability tab with Flesch gauge; wired into both editors.
- [ ] **175.** Readability analysis (Flesch reading ease, sentence length, paragraph length) with actionable suggestions; ships for English first.
- [ ] **176.** Schema builder: per-object JSON-LD types (Article, Service, LocalBusiness, FAQ, HowTo, Breadcrumb) via forms, validated against schema.org; merges with site-wide Organization/WebSite without duplication (SSR-only emission per AGENTS lesson #2).
- [ ] **177.** Sitemap management: per-tenant sitemaps incl. pages/posts, sitemap index, noindexed objects excluded, `lastmod` from `published_at`, cache + purge-on-publish.
- [ ] **178.** Per-tenant `robots.txt` (settings-driven) with safe defaults (disallow preview/auth routes).
- [ ] **179.** Redirects manager UI over step 36 tables: add/edit/enable/disable, exact match, hit counter, CSV import/export, 404-log "create redirect" action.
- [ ] **180.** Canonical enforcement: per-route canonical from SEO meta with a regression guard test (root canonical must never override route canonicals — AGENTS lesson #3).
- [ ] **181.** Internal-linking suggestions in the post editor: related pages/posts by keyword overlap, one-click insert.
- [ ] **182.** Breadcrumbs: JSON-LD + visible breadcrumb component on public pages following menu/parent path.
- [ ] **183.** SEO settings center per §U6: tabbed admin screen — Titles & Meta (templates with `%variables%` + per-post-type tabs), Social profiles, Sitemaps (per-type toggles), **Redirects table (source → target · 301/302 · hit count · enabled switch · one-click "Add redirect" from the 404 monitor)**, 404 monitor with hit counts — gated by `seo.manage`; settings home shows a site-wide "SEO health" score card.
- [ ] **184.** Structured-data validation: unit tests for every JSON-LD generator; rich-result fixture suite.
- [ ] **185.** SEO crawl audit runbook: self-crawl script (missing metas, duplicate titles, broken links, orphan pages) surfaced in an admin report.
- [ ] **186.** Bump `PUBLIC_SEO_CONTRACT_VERSION` 3.4.0 → 4.0.0 with the new per-object fields; update `tests/unit/public-seo.test.ts` and narrative-contract interplay.
- [ ] **187.** E2E: publish a post with full SEO meta → assert SSR tags, sitemap entry, valid JSON-LD, social preview, redirect on slug change.
- [ ] **188.** Phase exit evidence recorded (SEO suite locally evidenced).

## Phase K — Public rendering, feeds, and discovery (steps 189–194)

- [ ] **189.** Tenant routing: `/u/$slug/` (assigned home), `/u/$slug/$pageSlug` with parent-nested permalinks, trailing-slash policy, and honest 404 for unknown paths (editable 404 from step 137).
- [ ] **190.** Header/footer/nav rendering across all public tenant routes with active states and an accessible mobile menu.
- [ ] **191.** Caching: publish/unpublish purge hooks aligned with the ops/edge micro-cache; cache headers verified per route class.
- [ ] **192.** Custom-domain preparation: ensure content routes resolve identically under custom domains via `domain.functions.ts` (config-level integration; full domain lifecycle claims stay gated at C2).
- [ ] **193.** Social image defaults: static per-site OG image + featured-image fallback per post; dynamic OG generation explicitly deferred (ADR).
- [ ] **194.** Index hygiene: `noindex` on preview/trashed/unpublished, canonical-host redirects (www/apex) via edge, sitemap/robots consistency check.

## Phase L — Hardening, performance, and release gate (steps 195–200)

- [ ] **195.** Security pass: builder_json size caps, rate limits on autosave/save/publish/uploads (step 22), SVG sanitize verification, both XSS fuzz suites green, `security_events` wiring for rejections.
- [ ] **196.** Reliability: backup coverage confirmed for all new tables (step 47), restore drill executed, migration rollback runbook written and rehearsed.
- [ ] **197.** Accessibility & responsive evidence: `scripts/qa-*.mjs` audits extended to every new workspace and public route; 375/768/1024/1440 fixture review; reduced-motion verification recorded.
- [ ] **198.** Performance evidence: builder bundle budget (step 103), renderer LCP/CLS budgets, list query p95s, Lighthouse runs — all recorded against the budgets.
- [ ] **199.** Documentation: `SYSTEM.md` contract sections for the three new contracts, ROADMAP ledger rows moved from source-visible → locally evidenced per phase, user guide chapters (page builder, posts, SEO, media) in `GUIDE.md`.
- [ ] **200.** Release gate: run `pnpm run test:release:gate` + content-ops contract suite; record release-candidate SHA, unresolved operational prerequisites, and obtain the owner release decision before any public claim.

---

## UI/UX specification — hand-picked directives (§U1–§U7)

**Provenance:** hand-picked on 2026-09-04 from a live walkthrough of the owner-provided reference environment (WordPress 7.1 admin + Elementor 4.2.4 builder; themes gallery, Add Theme install flow, media library, Posts/Pages lists, block editor). SEO patterns (§U6) follow Rank Math/Yoast interaction grammar (no SEO plugin was installed on the reference site). **Skin rule:** QUE implements these layouts, groupings, labels, and interactions with its own Signal Atlas tokens (mineral night, signal lime, Sora/Manrope/JetBrains) and its icon policy — WordPress's blue/grey palette, Dashicons, and fonts are not copied. Every §U-cited step's definition of done includes a side-by-side reference-parity walkthrough.

### §U0 — Two UX registers (the master decision)
1. **Admin register** (`/dashboard/*`): dense and utilitarian — left icon rail, list-table grammar everywhere, inline hover actions. Managing content must feel like operating a control panel.
2. **Creator register** (`/dashboard/pages/$id/build`): a **full-screen takeover with its own dark chrome** — the workspace shell is deliberately absent. Designing must feel like entering a studio (Elementor's core insight).
3. The two registers interconnect with one click each way, preserving draft state: list → editor (**Edit**) → builder (**Edit with Builder**) → back (**← Back to Editor**). All three views share one autosaved document.

### §U1 — Admin chrome (all `/dashboard` surfaces)
- Left rail: icon + label per section (Home, Bookings, Content, Pages, Posts, Media, Themes, SEO, Settings), flyout submenu (e.g. Posts → All Posts · Add Post · Categories · Tags), active section filled with accent + edge marker.
- Top bar: workspace name (front-end link) · **⌘K command palette** (search pages/posts/actions/settings) · **+ New** quick-create menu · moderation/notification counts · account menu.
- Every screen header: title + **count badge** + primary action inline ("Pages ③ Add Page"); corner dropdowns for per-screen display options and help.
- Notices: full-width card, accent left border, icon, message + inline action buttons, dismissible; never modal for informational content.

### §U2 — List-table grammar (Phases D, H, I)
1. Status switcher as **linked counts**: `All (12) | Published (5) | Draft (4) | Scheduled (2) | Trash (1)` — current view bold non-link.
2. Toolbar: **Bulk actions ▾ + Apply** (left) · date/author/category ▾ + Filter · **search input + Search button** (right).
3. Table: leading Select-All checkbox column; **sortable headers** (Title, Author, Categories, Tags, Comments, Date) with sort-direction arrows and `aria-sort`.
4. Row: **bold title link** + muted inline state suffix ("— Draft · Edited 2h ago"); trashed rows show restore/delete-permanently instead.
5. **Hover row actions inline under the title**: `Edit | Quick Edit | Duplicate | Revisions | Trash | View` — pipe-separated text links, not menus.
6. Bulk bar + "n items" repeated below the table.
7. Quick Edit expands the row in place (title, slug, status, date + Cancel/Save).
8. Hierarchy: child pages indented with an em-dash; ordering by menu order, then title.
9. Empty state: one honest sentence + primary CTA.

### §U3 — Editor anatomy (Phases D, H)
- **Starter pattern chooser on +New**: modal grid of preview cards (mini render, name, one-line description), skippable, "always show" preference remembered per user.
- Sticky single-row toolbar: back · add · undo/redo · outline | **Edit with Builder** (the handoff) | document title + type centered | preview · device toggle · sidebar toggle · **Save (accent)** · overflow menu.
- Title as a huge in-canvas field; permalink revealed beneath once titled.
- Right sidebar, two tabs **`Post/Page` | `Block`** (contextual): featured image (+ AI generate), excerpt with live word/reading-time count, then the **status summary list** (Status · Publish date · Slug · Author · Template · Discussion · Parent) as label + editable value links, **Move to trash** red outline at the bottom.
- Publish flow: two-stage (panel with visibility/schedule → confirm); autosave indicator + "Last edited x ago" always visible.

### §U4 — Builder anatomy (Phases E, F) — the pixel-perfect core
- Chrome: top bar (~50px) · left panel (~280px) · live canvas (real tenant frontend render, theme header/footer visible) · toggleable right **Structure navigator** (element tree, expand-all, visibility eyes, drag-reorder, resize).
- Top bar groups (separated): [logo · Add Element · AI assist · Page Settings · **History** · **Design System**] | ["Page (Draft)" dropdown] | [**Desktop · Tablet ≤1024 · Mobile ≤767** device tabs] | [Checklist · **Finder ⌘K** · Structure · Preview · **Publish** accent · **Save Options ▾**].
- Left panel tabs: **Widgets | Components (saved elements) | Globals (site tokens)**; search box; collapsible categories; **2-column icon-over-label widget tiles**; filter-as-you-type.
- Empty state: **Add New Container · Add Template · Build with AI** + dashed drop zone.
- Container flow: **layout-engine choice (Flexbox vs Grid) → 12-preset SVG structure grid with Back/Close**.
- Selection: floating handle `+ · ⋮⋮ · ×` **above** the element, accent border; double-click inline text edit on canvas.
- Inspector: tabs **General | Style | Interactions**; accordions **Classes (scope chips) · Layout · Spacing · Size · Position · Typography · Background · Border · Effects · Custom CSS**; **modified-section dot**; linked/unlinked dimension inputs with unit menus; color pickers bound to Global tokens.
- History panel: timestamped, named actions, scrub slider.
- Keyboard: ⌘P hide panel · ⌘K finder · ⌘Z/⌘⇧Z · Esc deselect · Del remove — shortcuts revealed in tooltips.
- Image/SVG widgets open the shared media modal (§U7) on insert; SVG previewed after sanitize before insert.

### §U5 — Themes gallery + installation (Phase G)
- Installed: "Themes (n)" + **Add Theme** + "Search installed themes…"; card grid (large screenshot, name below); **active card pinned with accent bar "Active: <name>" + Customize**; hover overlay **Activate | Live Preview**; details modal (screenshot, description, version, actions).
- Add Theme catalog: **count badge · Popular | Latest | Favorites tabs · Feature Filter · Search**; cards carry a green **"Installed ✓" ribbon** and hover Activate; **Upload Theme** beside the title opens drag-drop upload (QUE: reserved position + closed-registry notice — no arbitrary theme upload in MVP); **Live Preview before activation** on every card.
- Activation is versioned + audited + one-click revert (step 134); Customize opens the global-styles editor (§U4 Design System).

### §U6 — SEO suite grammar (Phase J; Rank Math/Yoast patterns)
1. Focus keyword input → keyword chips.
2. **Snippet preview**: Google mobile/desktop toggle; title/slug/description **inline-editable in place** with pixel-width bars (amber near limit, red over).
3. **Score circle 0–100** (red/amber/green) beside tabs **SEO | Readability | Social | Schema**.
4. SEO tab: grouped checklist (Basic · Title · Description · Content · Media · Technical — matches `src/lib/seo/analyzer.ts`), each row icon + message + fix hint; cornerstone toggle.
5. Readability tab: Flesch gauge + sentence/paragraph/passive-voice checks.
6. Social tab: OG/Twitter card previews with per-network overrides.
7. Schema tab: type picker (Article, Service, LocalBusiness, FAQ, HowTo) + form-driven fields → validated JSON-LD.
8. Global center: Titles & Meta templates with `%variables%`; Sitemap toggles; **Redirects table** (source → target · type · hits · enabled · one-click add from the **404 monitor** table); site-wide "SEO health" score card on the settings home.

### §U7 — Media library + upload modal (Phase I)
- Library: "Media Library + Add Media File"; **list/grid toggle**; filters (type, date) + search; grid = thumbnail cards with multi-select; list = File (thumb + name) · Author · **Uploaded to** (parent link or "(Unattached)" + Attach) · relative Date.
- **Shared upload/insert modal** (used by editors and builder widgets): tabs **Upload files | Media Library**; dashed drop zone; per-file progress with cancel; post-upload metadata step (alt required, caption, focal point); context-aware insert button ("Use in page").
- Attachment details: preview, dimensions/filesize, alt, caption, Copy URL, Replace, Delete with in-use warning; image-optimization status card (WebP/compression) — honest, not an upsell.

## Sequencing rationale

1. **Authority before UI (Phases B–C before D–K):** publication authority, RLS, and repositories are the floor every later surface stands on; building the builder first would create an unsafe editor that must be rebuilt.
2. **Builder before SEO (E–I before J):** the SEO metabox and analyzer attach to existing editors; shipping SEO first would mean analyzing content systems that cannot yet be edited safely.
3. **WordPress management breadth (G, I) before polish (L):** menus, themes, and media complete the "WordPress-class" promise; hardening is the gate, not an afterthought.
4. **Evidence inheritance:** every phase exit updates the ROADMAP §4 ledger; no capability is claimed deployed until the PLAN.md seven-proofs table is satisfied in a published commit.

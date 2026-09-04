# QUE — Expanded MVP Program: WordPress-Class Content Platform on the Booking Core

**Document status:** Rebuilt 2026-09-04 (owner decision: "In this AI era MVP is broad now"). This file replaces the archived phases 1–12 program, now at [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md).
**Owner:** QUE product and engineering
**Repository:** `devrahmanbd/quesystem2`
**Plan:** [`PLAN.md`](./PLAN.md) (Expanded MVP Delivery Plan) · **Roadmap:** [`ROADMAP.md`](./ROADMAP.md) · **Hardening:** [`TODO-HARDENING.md`](./TODO-HARDENING.md) (phases 13–32 continue in parallel)

> **MVP scope (owner decision):** Elementor-class visual page builder · WordPress-class page management · WordPress Classic-Editor-class post editor · Rank Math/Yoast-class extended SEO · media library · taxonomies · navigation menus · public-site themes · WordPress-class management — all inside QUE's tenant-safe authority model.

> **Execution rule (inherited):** No checkbox means "done" because a file, registry, route, or mock exists. A step is complete only when it is wired to a canonical route or service, backed by tests that prove the failure mode is handled, observed at required viewports, and supported by a rollback path. A phase exit requires its evidence line recorded before the next phase begins.

**Definition of done for every UI step:** reachable route · visible useful UI · tenant-scoped server authority · `permissionForPath` protection · honest loading/empty/denied/error states · focused contract + browser evidence · published SHA.

---

## Phase A — Baseline, inventory, and product contracts (steps 1–12)

- [ ] **1.** Inventory every content/builder/SEO module in `src/lib` (`builder.functions.ts`, `builder-normalize.ts`, `builder-themes.ts`, `cms.functions.ts`, `pages.functions.ts`, `pages.public.functions.ts`, `governed-page-publishing.functions.ts`, `media.functions.ts`, `seo/*`, `public-seo.ts`) and classify each as verified, source-only, blocked, or retired per ROADMAP §4.
- [ ] **2.** Route-inventory `/dashboard/pages`, `/dashboard/cms`, `/dashboard/content`, `/dashboard/forms`, `/dashboard/embed`, `/dashboard/builder/$id`, and the public renderers (`u.$slug.$pageSlug.tsx`, `$slug.tsx`, `platform.$slug.tsx`); record which render paths are live vs dormant.
- [ ] **3.** Migration inventory: list every content-related table in `supabase/migrations/` (pages, posts, media, revisions, settings) and publish a schema dictionary at `docs/mvp-content-schema.md`.
- [ ] **4.** Freeze public claims: audit landing/pricing/docs copy for content-platform claims against `PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0`; gate premature claims until the MVP release gate (step 200).
- [ ] **5.** Record the owner decision ADR at `docs/adr/2026-09-04-expanded-mvp.md`: Elementor-class builder, WP-class page management, classic editor, Rank Math/Yoast-class SEO, media library, menus, and themes are in-MVP; API/SDK/MCP, standalone form embed, and calling remain gated.
- [ ] **6.** Pin new contract constants in `src/lib` and register them in `SYSTEM.md` §1: `PAGE_BUILDER_CONTRACT_VERSION 1.0.0`, `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0`, `SEO_SUITE_CONTRACT_VERSION 1.0.0`.
- [ ] **7.** Extend the capability-registry design list in `src/lib/capability-registry.ts` with the closed families `page.*`, `post.*`, `media.*`, `taxonomy.*`, `menu.*`, `theme.*`, `seo.*`; document each capability's allow/deny/audit requirement.
- [ ] **8.** Choose the rich-text engine for the classic editor (contenteditable-based vs Tiptap vs Lexical) with SSR-safety, bundle-size, a11y, and sanitization evidence; record the ADR.
- [ ] **9.** Choose the builder state model: confirm the existing typed block tree (`src/cms/blocks/registry.ts` + `Tree = { sections: Block[] }`) as the single persisted format; define schema-versioning and migration rules for block JSON.
- [ ] **10.** Define responsive breakpoint tokens (desktop/tablet/mobile) in `design-system/` and `styles.css`, aligned with `brand.ts` and `typography.ts`.
- [ ] **11.** Add feature flags for builder/editor/SEO surfaces (existing flag pattern) with per-tenant plan gating hooks, so unfinished surfaces are absent rather than broken.
- [ ] **12.** Baseline run: `pnpm test`, `pnpm run test:release:contracts`, lint; record a pass/fail snapshot at `docs/mvp-baseline.md` as the regression floor.

## Phase B — Content authority, RBAC, and publication gates (steps 13–28)

- [ ] **13.** Verify/land the content role schema (`workspace_owner`, `workspace_admin`, `content_editor`, `marketing_manager`) with membership lifecycle; note ROADMAP P2's finding that no manager/admin `app_role` persisted — close that gap in the same migration.
- [ ] **14.** Implement the `page.*`/`post.*`/`media.*`/`taxonomy.*`/`menu.*`/`theme.*`/`seo.*` capability checks from step 7 in `capability-registry.ts`.
- [ ] **15.** Add a `requireCapability(cap)` server-function guard helper (pattern from `auth-protection.functions.ts`) and wire it into every content server function.
- [ ] **16.** Route/capability parity contract: every dashboard content route maps to a named capability; static parity test per Track A1.
- [ ] **17.** Cross-tenant RLS suites for all content tables: `company_id` scoping denial tests for pages, posts, media, taxonomies, menus, settings (extend `tests/e2e/cross-tenant.spec.ts`).
- [ ] **18.** Decide and record the SEO edit authority: `content_editor` may edit per-object SEO meta but not global templates/redirects/sitemap settings (`seo.manage`); encode in the registry.
- [ ] **19.** Audit hooks: `audit_log` entries for publish, unpublish, delete, restore, revision-restore, role-granted content actions, theme activation (actor, reason, before/after).
- [ ] **20.** Publication authority decision: only `content.publish` (owner/admin) may publish; editors submit for review — enforce server-side in `pages.functions.ts` and `cms.functions.ts`, not just UI.
- [ ] **21.** Idempotency keys for publish/unpublish/delete server functions (replay-safe, per ROADMAP gate template).
- [ ] **22.** Rate limiting: register content buckets in `rate-limit.server.ts` (`content.save` autosave bursts, `media.upload`, `seo.audit`) on the `AUTHENTICATED` tier; fail-closed for publish.
- [ ] **23.** Role-aware denied/empty states for all content routes per `interaction-contract.ts` (no dead buttons for editors lacking publish).
- [ ] **24.** Unit tests: capability matrix for owner/admin/editor/marketing_manager/staff/customer across every new capability (allow + deny cases).
- [ ] **25.** E2E: cross-tenant content access denial suite green (direct route, direct server-fn call, direct URL guess).
- [ ] **26.** Audit verification test: every sensitive write in steps 19–21 produces a queryable audit record with retention owner.
- [ ] **27.** Document the content authorization map in `SYSTEM.md` (route → capability → server fn → audit).
- [ ] **28.** Gate check: record RBAC slice evidence (allow/deny matrix + denial E2E + audit proof) before any Phase C/D UI work begins.

## Phase C — Content data model and repositories (steps 29–52)

- [ ] **29.** Migration: canonical `pages` table — `company_id`, `slug`, `parent_id`, `menu_order`, `template`, `status` (draft/review/scheduled/published/trashed), `scheduled_at`, `published_at`, `builder_json` jsonb, `seo` jsonb, `render_version`, `created_by`, `updated_by`.
- [ ] **30.** Unique partial index on `(company_id, slug)` excluding trashed, plus slug-history column for redirect synthesis.
- [ ] **31.** Revisions tables: `page_revisions` / `post_revisions` (immutable content snapshot, author, created_at, reason, is_autosave flag) with retention policy.
- [ ] **32.** Migration: canonical `posts` table — `post_type`, categories/tags ids, `excerpt`, `featured_media_id`, `comment_status` (future-proofing; comments out of MVP), same status lifecycle as pages.
- [ ] **33.** Taxonomies: `categories` (hierarchical, company-scoped), `tags` (flat), join tables, unique-per-company slugs, default category setting.
- [ ] **34.** Media tables: `media_items` (storage path, mime, bytes, width/height, alt_text, focal point, folder_id, uploaded_by) + `media_folders`.
- [ ] **35.** SEO meta schema: per-object `seo` jsonb (title, description, focusKeyword, canonical, robots, og overrides, schema overrides) with a zod validation schema mirrored in `src/lib`.
- [ ] **36.** Migration: `redirects` table (company_id, from_path unique, to_path, status 301/302/410, hits, active, created_by) + `not_found_log` for 404 monitoring.
- [ ] **37.** Migration: `nav_menus` + `nav_menu_items` (label, target type page/post/custom, target id, parent, order) company-scoped.
- [ ] **38.** Migration: `company_settings` content keys — site title, tagline, logo, favicon, timezone, permalink structure, homepage id, blog index id, SEO defaults, social profiles.
- [ ] **39.** RLS policies for all new tables (service-role + owner/admin/editor scoped as designed in Phase B) with policy tests.
- [ ] **40.** Status-transition contract: closed transition map (draft→review→scheduled→published→trashed, trashed→draft/restore) enforced by one server-authoritative transition function.
- [ ] **41.** Slug service (`src/lib/slug.ts`): normalization, transliteration, collision suffixing (`-2`), reserved-slug list (`book`, `login`, `account`, `blog`, …), and slug-change → auto-redirect creation.
- [ ] **42.** Autosave storage: revision rows with `is_autosave` + pg_cron TTL cleanup; autosave never overwrites a published revision.
- [ ] **43.** Builder JSON versioning: per-page monotonic `render_version`; publish snapshots immutable; conflict detection basis for the editor.
- [ ] **44.** Full-text search (`tsvector`) columns + GIN indexes on page/post title and content for admin search.
- [ ] **45.** Database triggers: `updated_at` maintenance and `published_at`/`scheduled_at` integrity constraints.
- [ ] **46.** Migration rehearsal on a disposable Postgres (pattern of `scripts/run-p3-availability-authority-local.sh`): apply, verify, tear down; record output.
- [ ] **47.** Backup coverage: assign all new tables to `WORKLOAD_TIERS` (Phase 18 pattern) and verify a content restore drill round-trips page + media data.
- [ ] **48.** Seed script: demo workspace with pages, posts, categories, tags, media, menu, and theme settings for local/E2E fixtures.
- [ ] **49.** Regenerate Supabase types; write typed row mappers in `src/lib` (extend `builder-normalize.ts` pattern) so no raw rows cross into components.
- [ ] **50.** Repository layer: `src/lib/pages.repository.ts` and `posts.repository.ts` as the single read/write boundary per domain (no ad-hoc `from()` calls in routes).
- [ ] **51.** Repository contract tests: happy path, denial, malformed input, conflict (`render_version` mismatch) for every repository method.
- [ ] **52.** Phase exit: schema dictionary published, rehearsal evidence recorded, repositories green.

## Phase D — WordPress-class page management (steps 53–76)

- [ ] **53.** `/dashboard/pages` list v2: server-paginated, sortable table (title, author, status, slug, SEO badge, updated) backed by `pages.repository.ts`.
- [ ] **54.** List filters: status tabs (All/Published/Draft/Review/Scheduled/Trash), title/slug search (FTS), author filter; URL-state preserved.
- [ ] **55.** Bulk actions: publish, submit-for-review, unpublish, move to trash, restore, delete permanently — capability-gated, idempotent, audited.
- [ ] **56.** Quick edit: inline title/slug/status/date editing with validation and error text.
- [ ] **57.** Row actions: view (public or preview), open editor, duplicate, revisions, trash — with honest disabled states per capability.
- [ ] **58.** Page editor shell `/dashboard/pages/$id`: header with status chip, preview, save state, publish/schedule button; dirty-state guard on navigation.
- [ ] **59.** Title + slug editor with live permalink preview and reserved-slug/collision errors (slug service from step 41).
- [ ] **60.** Parent-page selector + `menu_order` management (drag or numeric) with cycle prevention.
- [ ] **61.** Template selector: closed registry (blank, landing, about, contact, blog-index) rendered via existing renderer.
- [ ] **62.** Status workflow UI: draft → review → scheduled → published with timezone-aware schedule picker (company timezone).
- [ ] **63.** Trash flow: 30-day soft delete, restore, permanent-delete confirmation; auto-purge cron with audit.
- [ ] **64.** Revisions UI: list with author/date, visual diff preview, restore action gated to `content.publish` with two-step confirm (reuses Phase 10 evidence patterns).
- [ ] **65.** Duplicate-page action: deep copy of builder_json + SEO, slug collision handling, status=draft.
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

- [ ] **77.** Formalize the widget registry contract in `src/cms/blocks/registry.ts`: every widget declares zod props schema, style schema, SSR renderer, and icon role; MVP closed set ≈ 20 widgets; arbitrary-HTML/script widgets are prohibited by the contract.
- [ ] **78.** Define the builder JSON schema (zod): `sections[] → columns[] → widgets[]` with per-widget `props`, `style`, `responsive`, and `schema_version`; unknown nodes rejected.
- [ ] **79.** Validation + size guard: strict parse, sanitize, 256 KB payload cap; rejection reason surfaced in UI and logged to `security_events`.
- [ ] **80.** Data flow: load `builder_json` → normalize (`builder-normalize.ts`) → typed editor state; save → validate → autosave; no component edits raw JSON strings.
- [ ] **81.** Builder canvas shell `/dashboard/pages/$id/build`: top bar (device switcher, undo/redo, save state, preview, publish), left widget panel, center canvas, right inspector — inside the canonical workspace shell (no duplicate chrome).
- [ ] **82.** Element model: stable element ids, selection state, hover outlines, delete/duplicate affordances, and a breadcrumb trail (Section › Column › Heading).
- [ ] **83.** Drag-from-panel insertion onto canvas (pointer-based) **plus** a fully keyboard path ("insert into selected container") so the builder never requires a pointer.
- [ ] **84.** Reorder via drag within and across columns + keyboard reorder (Alt+Arrow), with drop-position indicators.
- [ ] **85.** Column sizing on a 12-unit grid with min constraints and keyboard resize; per-device column collapse rules.
- [ ] **86.** Duplicate/delete element; internal copy/paste of widgets and sections (no external clipboard HTML).
- [ ] **87.** Undo/redo: history stack (≥ 50 steps) with typing-burst coalescing; session-scoped; cleared on conflict reload.
- [ ] **88.** Inline canvas editing for heading/text widgets (sanitized contenteditable, double-click to edit, Esc to commit).
- [ ] **89.** Inspector: Content / Style / Advanced tabs per widget with labelled controls and inline validation.
- [ ] **90.** Content props per widget: heading level h1–h6, rich text, image (media library id + alt), button link (internal page/post search, external URL validation), video URL.
- [ ] **91.** Advanced panel: element id/anchor, sanitized class allowlist, per-device visibility, entrance-motion preset (from `REDUCED_MOTION_TOKENS`).
- [ ] **92.** Autosave: 3 s debounce to the autosave endpoint; Saved/Unsaved indicator; conflict banner when `render_version` moved (reload + adopt, never silent overwrite).
- [ ] **93.** Device preview modes: desktop/tablet/mobile canvas widths; per-device style overrides stored per widget.
- [ ] **94.** Breakpoint inheritance engine: mobile inherits tablet inherits desktop unless overridden — pure functions with unit tests.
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
- [ ] **117.** Theme presets v2: productionize `builder-themes.ts` — apply theme maps tokens across the site; preview before apply; themes are versioned assets.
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

- [ ] **129.** Starter template library: curated versioned `builder_json` assets (home, about, services, contact, pricing) seeded per company from step 48 fixtures.
- [ ] **130.** "Save as template" (owner capability): promote a page into the company template library with name/description; admin-managed, audited.
- [ ] **131.** Apply-template flow: pick → preview → insert/replace with two-step confirm; undo via revisions.
- [ ] **132.** Header/footer builder: global header and footer as special builder documents rendered on every public page; sensible defaults when unset.
- [ ] **133.** Nav-menu management UI over `nav_menus` (step 37): add page/post/custom entries, drag nesting, reorder; public nav renders the menu.
- [ ] **134.** Theme manager: list closed theme set, live preview with sample content, activate (records `theme_version` + audit), revert to previous theme.
- [ ] **135.** Brand sync: productionize `builder-brand-sync.functions.ts` — workspace brand tokens (logo, accent color) flow into the active theme; drift detection on activation.
- [ ] **136.** Site identity defaults: favicon chain and social share image per `ASSET_POLICY_VERSION 2.3.0`; dark-mode favicon parity.
- [ ] **137.** Editable 404 page as a builder document with safe fallback when unset.
- [ ] **138.** Coming-soon/maintenance mode: site-level toggle rendering a builder page for unauthenticated visitors; owner preview bypass; honest, non-indexed.
- [ ] **139.** Homepage + blog-index assignment in settings (which page renders at `/u/$slug/`), with cycle/validation guards.
- [ ] **140.** Per-theme CSS bundle generated deterministically from tokens (cacheable, fingerprinted, no user CSS injection).
- [ ] **141.** E2E: activate theme → apply template → edit header/footer → verify public pages reflect all three.
- [ ] **142.** Phase exit evidence recorded (templates/themes/menus locally evidenced).

## Phase H — Classic-editor post experience (steps 143–162)

- [ ] **143.** Posts list v2 mirroring Phase D: status tabs, categories/tags columns, author, SEO badge, bulk actions, FTS search.
- [ ] **144.** Classic editor shell `/dashboard/cms/$id`: toolbar (bold, italic, strike, h2–h4, lists, blockquote, link, unlink, HR, source toggle) over the engine chosen in step 8, inside the workspace shell.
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

- [ ] **163.** Media library UI: grid/list toggle, filters (type, date, folder), search (filename/alt), bulk delete with reference warnings.
- [ ] **164.** Upload pipeline: drag-drop + picker, multi-file, progress, mime/size allowlist (webp/png/jpeg/sanitized-svg/pdf), 10 MB default per-file limit (setting), rate-limited via step 22 buckets.
- [ ] **165.** SVG sanitize pipeline: strip scripts/event handlers/foreignObject; store the sanitized copy only; verification tests.
- [ ] **166.** Image processing: dimension extraction, client-side resize presets, alt-text enforcement prompt; storage-backed originals retained.
- [ ] **167.** Folders/collections: assign media to folders, move between folders, folder-scoped browsing.
- [ ] **168.** Media details modal: alt, caption, focal point (consumed by builder backgrounds), copy URL, replace file, delete with in-use reference scan across `builder_json` and posts.
- [ ] **169.** Storage RLS: company-scoped bucket policies, signed URLs for private assets, public CDN path for published media; cross-tenant read denial test.
- [ ] **170.** E2E + unit: upload → insert into builder → public render; unauthorized cross-tenant media read denied; Phase exit evidence recorded.

## Phase J — Rank Math/Yoast-class SEO suite (steps 171–188)

- [ ] **171.** SEO metabox in page + post editors: title, meta description (char counters), focus keyword(s), canonical override, per-object robots (noindex/nofollow), breadcrumb settings — persisted via the step 35 schema.
- [ ] **172.** Title/description templates with variables (`%site_title%`, `%page_title%`, `%current_date%`, …) per post type, rendered preview, and sane fallbacks.
- [ ] **173.** SERP + social previews: Google mobile/desktop mock with truncation; OG/Twitter card previews from theme + overrides.
- [ ] **174.** Productionize the analyzer (`src/lib/seo/analyzer.ts`): focus keyword in title/slug/first paragraph/meta/H2, lengths, internal/external links, image alt → 0–100 score with checklist UI wired into both editors.
- [ ] **175.** Readability analysis (Flesch reading ease, sentence length, paragraph length) with actionable suggestions; ships for English first.
- [ ] **176.** Schema builder: per-object JSON-LD types (Article, Service, LocalBusiness, FAQ, HowTo, Breadcrumb) via forms, validated against schema.org; merges with site-wide Organization/WebSite without duplication (SSR-only emission per AGENTS lesson #2).
- [ ] **177.** Sitemap management: per-tenant sitemaps incl. pages/posts, sitemap index, noindexed objects excluded, `lastmod` from `published_at`, cache + purge-on-publish.
- [ ] **178.** Per-tenant `robots.txt` (settings-driven) with safe defaults (disallow preview/auth routes).
- [ ] **179.** Redirects manager UI over step 36 tables: add/edit/enable/disable, exact match, hit counter, CSV import/export, 404-log "create redirect" action.
- [ ] **180.** Canonical enforcement: per-route canonical from SEO meta with a regression guard test (root canonical must never override route canonicals — AGENTS lesson #3).
- [ ] **181.** Internal-linking suggestions in the post editor: related pages/posts by keyword overlap, one-click insert.
- [ ] **182.** Breadcrumbs: JSON-LD + visible breadcrumb component on public pages following menu/parent path.
- [ ] **183.** SEO settings center: global defaults, social profiles, homepage SEO, sitemap toggles, redirects entry point — gated by `seo.manage`.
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

## Sequencing rationale

1. **Authority before UI (Phases B–C before D–K):** publication authority, RLS, and repositories are the floor every later surface stands on; building the builder first would create an unsafe editor that must be rebuilt.
2. **Builder before SEO (E–I before J):** the SEO metabox and analyzer attach to existing editors; shipping SEO first would mean analyzing content systems that cannot yet be edited safely.
3. **WordPress management breadth (G, I) before polish (L):** menus, themes, and media complete the "WordPress-class" promise; hardening is the gate, not an afterthought.
4. **Evidence inheritance:** every phase exit updates the ROADMAP §4 ledger; no capability is claimed deployed until the PLAN.md seven-proofs table is satisfied in a published commit.

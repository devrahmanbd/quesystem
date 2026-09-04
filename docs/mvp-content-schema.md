# MVP Content Platform — Schema Dictionary (TODO.md Step 3)

**Date:** 2026-09-04 · **Step:** TODO.md Phase A step 3 · **Method:** exhaustive scan of all 121 files in `supabase/migrations/`, accounting for July 28 idempotent reconciliation replays and ALTER-layering into final state.

This is the authoritative pre-rebuild schema dictionary. TODO.md Phase C (steps 29–52) builds **on top of** these tables — where a required table already exists, the step becomes ALTER + harden, not CREATE.

## Part 1 — Existing content tables (final state)

| Table / view | Key columns (final) | Created | Last altered | RLS (final) |
|---|---|---|---|---|
| `pages` | id, company_id, slug, title, **status CHECK ('draft','in_review','published','scheduled')**, published_version_id, **seo jsonb**, scheduled_for, scheduled_version_id, published_at, **operation_version int** | 20260621150212 | 20260827120000 | anon: only `published_version_id IS NOT NULL`; authed: governed permission read; **all direct writes revoked — RPC-only** |
| `page_versions` | id, page_id, version_no, blocks jsonb, seo jsonb, note, created_by; UNIQUE(page_id, version_no) | 20260621150212 | 20260728123405 | immutable in practice (no UPDATE/DELETE policies; INSERT via RPC only) |
| `published_pages` (view) | page ⋈ published version (blocks, seo, published_at) | 20260625053534 | 20260827120000 | SELECT → anon, authenticated |
| `page_lifecycle_events` | operation_id UNIQUE, command CHECK(create_draft/save_draft/submit_for_review/return_to_draft/publish_reviewed), payload_fingerprint, status/version transitions; immutability trigger | 20260827120000 | — | governed SELECT only; append-only |
| `navigation` | id, company_id, label, href, position, parent_id (self-FK) — **single flat menu per company** | 20260621150212 | 20260625182705 (policy) | public read only if company published & not suspended |
| `media_assets` | id, company_id, storage_path, mime_type, size_bytes, width, height, alt, created_by | 20260621161439 | — | members CRUD; no anon |
| storage bucket `'media'` | policies only — **no bucket creation in any migration** | 20260621132652 | 20260625080927 | public read; company-prefix writes |
| `forms` | id, company_id, name, slug, schema jsonb, settings jsonb, is_active, submission_count | 20260625070716 | 20260625182705 | public read active (published tenants); member manage |
| `form_submissions` | full lead record + form_id FK; **anon insert requires form_id** | 20260621175936 | 20260627103756 | anon insert; member read/update/delete |
| `cms_posts` | id, kind ENUM('blog','doc','legal'), slug, title, excerpt, **body_md**, cover_url, seo_title, seo_description, published, published_at, author_id; UNIQUE(kind, slug) | 20260625063431 | replay 20260728122648 | public read published; editors = `can_edit_cms` (super_admin OR owner) |
| `cms_post_versions` | post_id, version_number, **snapshot jsonb (full row)**, change_note; auto-written by trigger `cms_post_audit_trigger` → also writes `audit_log` | 20260625080927 | replay | editors read/insert |
| `cms_regen_jobs` | trigger, post_id, status, error, detail jsonb | 20260625081426 | replay | editors |
| `testimonials` | quote, author_name/role/avatar, rating 1–5, is_published, sort_order | 20260625090036 | 20260627052859 | public read published |
| `seo_meta` | entity_type ENUM(9 values incl. tenant_page/cms_post), entity_id, company_id, **focus_keyword, title, description, canonical, og_*, robots_index/follow, schema_type, schema_json, breadcrumb_label, redirect_to, score, analysis jsonb**; UNIQUE(entity_type, entity_id) | 20260625095658 | replay | public read; super/tenant manage |
| `seo_redirects` | company_id, from_path, **UNIQUE(company_id, from_path)**, to_path, status_code 301, hits | 20260625095658 | replay | public read; super/tenant manage |
| `seo_settings` | company_id (NULL = platform singleton), site_name, **title_template '%title% \| %sitename%'**, default_og_image, twitter_handle, organization_json, breadcrumbs/faq toggles, noindex_archives, auto_internal_links, allow_ai_bots, disallow_paths text[] | 20260625095658 | replay | public read; super/tenant manage |
| `seo_keywords` | company_id, entity, keyword, last_position, last_checked | 20260625095658 | replay | super/tenant manage |
| `builder_sites` | owner_id, company_id, slug, **theme jsonb, nav jsonb, footer jsonb**, home_document_id, is_published | 20260625102845 | 20260728123405 | public read published; owner manages |
| `builder_documents` | owner_id, company_id, site_id, kind CHECK(5 kinds), name, slug, status(draft/published/archived), current/published_version_id, thumbnail_url | 20260625102845 | replay | public read published; owner manages |
| `builder_versions` | document_id, version_number, **tree jsonb `{"sections":[]}`**, label, kind(auto/manual/publish) | 20260625102845 | replay | via parent doc |
| `builder_templates` | owner_id, name, kind(section/page/block), category, tree jsonb, is_system | 20260625102845 | replay | system/own |
| `newsletter_subscribers` | company_id, email UNIQUE/company, tags text[], status, unsubscribe_token | 20260625104055 | replay | anyone insert; member manage |
| `platform_settings` | key/value/is_secret/category (site-wide singleton settings; seeds SITE_NAME, SMTP, Stripe…) | 20260625130727 | replay | super_admin only |
| `company_settings` | **security-only** (mfa_required, invite TTLs, session TTL) — NOT site settings | 20260818000003 | 20260818000011 | anon revoked |
| `tenant_domains` | company_id, hostname citext UNIQUE, verification + cert status machine | 20260728120003 | 20260818000006 | edge RPC lookup |
| `booking_embed_publications` (+origins, +lifecycle events) | governed booking-embed state machine | 20260827130000 | — | manager SELECT only |

**Content RPCs (final):** `is_company_member`, `can_edit_cms`, `cms_post_audit_trigger`, `promote_scheduled_pages` (SECURITY DEFINER, service_role), `assert_governed_page_blocks`, `create_page_draft_for_editor`, `save_page_draft_for_editor`, `transition_page_for_governed_publication`, embed governance RPCs. Legacy `check_embed_allowed`/`record_embed_event`: grants revoked.

## Part 2 — Negative space (definitive): what TODO.md Phase C must add

| TODO.md concept | Verdict | Coverage note |
|---|---|---|
| `page_revisions` | ❌ by that name | **`page_versions` already covers it** — steps 31/64 reuse it; add `reason` + autosave kind columns |
| `post_revisions` | ❌ by that name | **`cms_post_versions` covers it** (full-row snapshots) |
| Categories (hierarchical taxonomy) | ❌ **MISSING entirely** | `cms_posts.kind` is a fixed 3-value enum — step 33 is net-new CREATE |
| Tags | ❌ **MISSING** | only newsletter tags text[] exists — step 33 net-new |
| `nav_menus` / named menus | ❌ **MISSING** | `navigation` is one flat menu per company; `builder_sites.nav jsonb` holds builder nav — step 37 must extend or replace |
| `redirects` | ✅ | **`seo_redirects` exists with hits counter** — step 36 is UI-only (server fns already exist unwired) |
| `media_folders` | ❌ **MISSING** | flat registry; folder = path prefix convention — step 167 net-new |
| Site settings (homepage pointer, permalink structure) | ⚠️ SPLIT | site name/tagline in `companies`; SEO defaults in `seo_settings`; platform keys in `platform_settings`; **no homepage/blog-index pointer anywhere** — step 38/139 must add a `content_settings` layer or extend `companies` |
| Trash / soft delete | ❌ **MISSING** | `pages.status` CHECK has no `trashed` value; step 63 requires a status-enum migration + retention policy |
| `scheduled_at` | ✅ (named differently) | `pages.scheduled_for` + `scheduled_version_id` + `promote_scheduled_pages()` RPC — step 62 reuses |
| `render_version` | ⚠️ equivalent exists | `pages.operation_version` (optimistic concurrency) — step 43 reuses; not exposed to the §U4 conflict banner yet |
| Per-post SEO jsonb | ⚠️ partial | `pages.seo` jsonb exists; `cms_posts` has only seo_title/seo_description scalars — step 35 adds jsonb or relies on `seo_meta` rows (entity_type already includes cms_post) |
| Autosave revisions | ❌ **MISSING** | `builder_versions.kind` includes 'auto' but `page_versions` has no autosave marker — step 42 net-new |
| Full-text search columns | ❌ **MISSING** | no tsvector on pages/cms_posts — step 44 net-new |

## Part 3 — Phase C migration plan consequences

1. **Steps 29–30 collapse to an ALTER migration**: pages table exists with slug UNIQUE(company_id, slug) — add trashed status, slug-history, autosave marker, tsvector, and the missing settings pointers.
2. **Step 36 is UI-only** (seo_redirects + server fns exist).
3. **Step 33 is the biggest net-new migration** (categories, tags, join tables) — cms_posts must also grow company_id (it is currently platform-level with editor = super_admin/owner only, which blocks per-tenant posts — **P1 architecture decision for Phase C**).
4. **Step 37 must reconcile three nav systems** (`navigation` flat table, `builder_sites.nav` jsonb, §U-built menu manager).
5. **Storage**: bucket `'media'` is referenced by policies but never created in migrations — bootstrap gap to document and fix in step 169.

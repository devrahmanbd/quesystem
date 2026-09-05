# Steps 31–34 Verification — Posts, Taxonomies, Revisions, Media Organization

**Date:** 2026-09-04 · **Deliverables:** revision retention (31), canonical tenant posts (32), taxonomies (33), media organization (34) — two migrations, one executed SQL suite, schema contract pins.

## Migrations

**`20260904091100_phase_c_posts_taxonomies.sql`** (steps 31–33):
- **31** — `page_versions.is_autosave` + `purge_stale_autosaves()` (SECURITY DEFINER; autosaves > 30 days purged, labeled/publish snapshots permanent; returns the combined purge count). New append-only `post_revisions` (per-post version chain, snapshot jsonb, reason, is_autosave) with capability-gated RLS and an integrity trigger scoped to bypass only the table owner/service_role so the retention purge can run.
- **32** — `posts`: the canonical **tenant** post table (fixing the `cms_posts` platform-only tenancy blocker). Classic-editor content persists as Tiptap JSON per the engine ADR; pages-parity lifecycle (draft/in_review/published/scheduled/trashed + trashed⟺timestamp invariant), partial slug uniqueness (trash releases the slug), `operation_version` optimistic locking, `comment_status` future-proofed (closed by default; comments out of MVP). RLS is **capability-gated at the table layer**: posts.create/edit/delete policies consult the Phase B matrix via `has_permission`. Public access is **view-only**: anon reads `published_posts` (published posts of published tenants) and holds no table grant.
- **33** — `categories` (hierarchical, per-company slug unique, one default per company via partial unique index), `tags` (flat), `post_categories`/`post_tags` joins — writes split by authority (categories: `taxonomy.manage`; tags/joins: `posts.edit`), public read for rendering.

**`20260904091110_phase_c_media_folders.sql`** (step 34): `media_folders` (nested, per-company unique) + `media_assets` ALTER (folder_id, focal_point with a normalized [0,1] range CHECK, caption, updated_by) and an edit-capability UPDATE policy. Storage path stays immutable.

## Execution evidence

`tests/security/phase-c-posts-taxonomies.local.sql` on the fresh disposable cluster — **all scenarios green**, catching four real schema defects during development:
1. Missing table grants made the capability RLS policies unreachable (write policies need INSERT/UPDATE grants to ever fire).
2. `to_jsonb(p)` aliasing bug in the fixture.
3. The retention purge was blocked by its own append-only trigger — fixed with a scoped owner/service_role bypass (not a blanket rule).
4. The purge returned only the page-versions count, under-reporting post-revision purges.

Coverage: taxonomy authority split (editor denied `taxonomy.manage`, owner writes), single-default-category constraint, editor post creation via capability RLS, revision append-only + autosave flag, retention purge removing only stale autosaves, trash-releases-slug, cross-tenant denial for outsiders, anon view-only published access, media folder + focal-point range rejection.

## Unit pins

`tests/unit/phase-c-schema.test.ts` extended to 12 tests: pages-parity lifecycle fragments, partial slug index, **anon view-only access (table grant absent by construction)**, capability-gated writes, append-only + retention fragments with scoped bypass, taxonomy constraints, media organization columns and range check.

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Schema design | A | Tenancy blocker resolved; capability-gated RLS extends the authority model to the table layer; view-only public path mirrors the pages pattern |
| Retention semantics | A− | Autosave/purge contract correct and tested; the scoped trigger bypass took three iterations to land precisely |
| Execution honesty | A | Four schema defects caught by the suite before any UI code leans on them |
| Regression safety | A | **1,875 passed / 7 failed — byte-identical to the `c2881e1` baseline** |

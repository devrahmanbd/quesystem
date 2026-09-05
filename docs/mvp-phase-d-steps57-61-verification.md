# Steps 57–61 Verification — Row Actions, Editor Shell, Permalink, Hierarchy, Templates

**Date:** 2026-09-04 · **Deliverables:** complete row actions (57), editor shell (58), title/slug with permalink (59), parent/order hierarchy (60), template selector (61).

## Step 57 — Row actions completed

View lands: published pages open `/u/{companySlug}/{slug}` in a new tab; unpublished pages show the honest disabled state ("View lands with preview isolation — step 66"). Revisions/Open-editor/Duplicate/Quick-Edit already live from step 53; all actions carry honest disabled reasons per capability.

## Steps 58–59 — Editor shell + permalink editor

- **Editor header**: live status chip, `Saved / Unsaved changes` save state, version indicator.
- **Dirty guard**: `beforeunload` blocks tab-close with unsaved work; the in-app "← All pages" exit confirms ("Leave the editor? Unsaved changes will be lost.") — gated on the editor's `dirty` flag.
- **Title + slug editor** (§U3): giant in-canvas title; slug field with live permalink preview (`/u/{companySlug}/{slug}`), client-side reserved-word check (`RESERVED_SLUGS` — "reserved for system pages"), and normalization hints from the slug service.
- **Real gap found and fixed**: the governed save RPC had **no slug parameter** — quick-edit and editor slug changes were cosmetic. Migration `20260904091150_phase_c_save_slug.sql` adds an overload of `save_page_draft_for_editor` with optional trailing `_slug` (original signature untouched for existing callers), DB-level format validation, and per-company collision rejection (`page_save_slug_conflict`, excluding trashed). Wired through the governed zod contract, `saveGovernedPageDraft`, `quickEditGovernedPage`, and the editor save. Slug-conflict errors surface with the slug named.

## Steps 60–61 — Hierarchy + templates

- **Server authority** (`updatePageLayoutSettings`): parent/order/template changes are a governed server action — `pages.edit` capability, cycle prevention (walks the proposed ancestor chain; self-parent and cycles rejected with named errors), 10-level depth cap, before/after audit, service-client write (direct writes stay revoked).
- **UI**: Page settings panel in the editor (parent select excluding self/trashed, menu-order input, template select from the closed DB registry blank/landing/about/contact/blog_index) with its own save state and error surfacing.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,915 passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| New suite | `page-editor-shell.test.ts` 6/6 (row actions, dirty guard, permalink, slug persistence chain: migration → rpc → schema → editor; layout guards + closed registry) |
| SQL | slug-overload migration applied on the fresh cluster (overload signature verified) |
| Lint | clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| UX completeness | A− | §U3 header, permalink, row actions all live; View-on-draft intentionally deferred to step 66 preview isolation |
| Authority correctness | A | Slug persistence via RPC overload (not service-role shortcuts); layout via governed server fn with cycle/depth guards |
| Defect discovery | A | The missing slug parameter was caught mid-build by the pin tests rather than by a user |
| Regression safety | A | Baseline byte-identical |

# ADR 2026-09-04 — Expanded MVP: WordPress-Class Content Platform on the Booking Core

> **Historical ADR.** The earlier MVP scope is superseded by [PRODUCT-PHASES.md](../../PRODUCT-PHASES.md). Its content architecture and execution evidence belong to Standard and remain subject to verification.

**Status:** Accepted (owner decision, 2026-09-04) · **Supersedes:** ROADMAP.md §3 "content operations are post-MVP" boundary · **Evidence base:** `docs/mvp-module-inventory.md`, `docs/mvp-route-inventory.md`, `docs/mvp-content-schema.md` (Phase A steps 1–3)

## Context

The owner directed (2026-09-04) that the MVP is broad: an Elementor-class visual page builder, WordPress-class page management, a Classic-Editor-class post experience, a Rank Math/Yoast-class extended SEO suite, media library, taxonomies, navigation menus, and public-site themes — sequenced as 200 steps in TODO.md, with hand-picked UI/UX directives (§U0–§U7) taken from a live WordPress 7.1 + Elementor 4.2.4 reference walkthrough. Developer platforms (API v1/SDK/MCP), standalone form embeds, and autonomous calling remain gated.

## Decisions

1. **Canonical document model = the governed `pages` system.** The inventory found two live page systems (`pages`/`page_versions` with RPC authority + tests vs legacy `builder_documents`/`builder_versions`, wired but untested). The §U4 builder takeover will be built on the governed system; the legacy builder editor is retired after the §U4 builder reaches parity. Migration consequence: step 29 is an ALTER, not a CREATE.
2. **Closed typed block registry, never free-form HTML/JS.** `src/cms/blocks/registry.ts` (locked Zod schemas) is the single block contract; the governed `assert_governed_page_blocks` RPC already enforces it DB-side. Elementor-style freedom applies to layout and styling controls (§U4), never to arbitrary markup.
3. **New versioned contracts:** `PAGE_BUILDER_CONTRACT_VERSION 1.0.0`, `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0`, `SEO_SUITE_CONTRACT_VERSION 1.0.0` (step 6); `PUBLIC_SEO_CONTRACT_VERSION` bumps to 4.0.0 when per-object SEO ships (step 186).
4. **Publication authority stays owner/admin (`content.publish`); editors draft and submit for review** — matches the existing governed RPC command set (`submit_for_review`/`publish_reviewed`), deliberately stricter than stock WordPress.
5. **Reuse-before-rebuild on healthy data layers:** redirects (`seo_redirects` + unwired server fns — UI-only work), scheduling (`scheduled_for` + `promote_scheduled_pages()`), revisions (`page_versions`, `cms_post_versions`), SEO meta (`seo_meta` with entity_type incl. cms_post). Net-new migrations are limited to: taxonomies (categories/tags), trash status, media folders, menu manager, site-settings pointers, autosave markers, FTS.
6. **Skin rule:** §U directives copy WordPress/Elementor interaction grammar; QUE renders them exclusively with Signal Atlas tokens (brand/typography/icon/motion contracts unchanged).
7. **Out of MVP (unchanged):** API v1/SDK/MCP, standalone custom-form embed, full custom-domain claims, QBX calling, comments (schema future-proofed via `comment_status`).

## Consequences

- Phase C must resolve the `cms_posts` tenancy blocker (no `company_id`; editors = super_admin/owner) before per-tenant blogging ships (step 32).
- P1 defect from the inventory (HistoryDrawer unimported symbols) is fixed during Phase B rewiring, not left latent.
- The legacy builder editor and `pages.functions.ts` become retirement candidates with an explicit parity checklist, preventing silent dual systems.
- Public claims for content features stay frozen (step 4) until the Phase L release gate passes.

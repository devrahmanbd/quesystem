# QUE Expanded MVP Delivery Plan — Booking Core + WordPress-Class Content Platform

**Status:** Active delivery contract. Supersedes the previous "QUE Deployable Product Delivery Plan" (content-discoverability increment) as the operational plan for what may be claimed, reviewed, pushed, and deployed.

**Owner decision (2026-09-04):** In the AI era the MVP is broad. QUE's MVP is now explicitly a **WordPress-class content platform on top of the booking core**: an Elementor-class visual page builder, WordPress-class page management, a Classic-Editor-class post experience, a Rank Math/Yoast-class extended SEO suite, a media library, navigation menus, and public-site themes — all inside the tenant-safe authority model QUE already enforces.

Execution is sequenced step-by-step in [`TODO.md`](./TODO.md) (200 steps, phases A–L). The hardening program remains in [`TODO-HARDENING.md`](./TODO-HARDENING.md) (phases 13–32). The archived 12-phase marketing/security program lives at [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md).

## Expanded MVP scope

| Capability family | Reference standard | QUE surface | Existing foundation to extend |
|---|---|---|---|
| Visual page builder | Elementor | `/dashboard/pages` builder canvas | `src/cms/blocks/registry.ts` (12-block palette), `src/cms/renderer.tsx`, `builder.functions.ts`, `builder-normalize.ts` |
| Page management | WordPress Pages | `/dashboard/pages` list + editor + revisions | `pages.functions.ts`, `governed-page-publishing.functions.ts` |
| Post editor | WordPress Classic Editor | `/dashboard/cms` | `cms.functions.ts`, `blog-content-contract.ts` |
| Extended SEO | Rank Math / Yoast | per-object SEO metabox + site SEO center | `src/lib/seo/analyzer.ts` (already Yoast/Rank-Math-style), `seo.functions.ts`, `seo-keywords.ts`, `public-seo.ts` (`PUBLIC_SEO_CONTRACT_VERSION 3.4.0`), sitemap/RSS routes |
| Media library | WordPress Media | `/dashboard/media` (or Media area inside editors) | `media.functions.ts` |
| Taxonomies & menus | WP categories/tags/menus | categories, tags, nav-menu builder | extend `cms.functions.ts`; nav menus are new |
| Themes & brand | WP themes + customizer | theme manager, global styles, header/footer builder | `builder-themes.ts` (+ `.functions.ts`), `builder-brand-sync.functions.ts` |

## Still outside the MVP (unchanged gates)

General public API v1, SDK, and MCP (Track G); standalone custom-form embed (C4); full custom-domain lifecycle claims (C2 completion); QBX calling and autonomous agents (F3/F4); newsletter campaign delivery beyond its currently gated state (D2 completion). These remain release-gated and must not be claimed in public copy (`PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0` still governs).

## Non-negotiable delivery rule

A capability is **not complete** because a route, server function, migration, audit, or local patch exists. It is complete only when every item below has evidence in the same GitHub-published commit:

| Required proof | Meaning |
|---|---|
| Route | A user can reach the direct dashboard destination. |
| Visible UI | A useful rendered surface exists, not a placeholder or static catalog. |
| Server authority | The screen reads or writes through a tenant-scoped server function or documented safe public flow. |
| Permission | The direct route is protected through canonical `permissionForPath` authority. |
| Failure state | Loading, empty, denied, and operational errors are usable and honest. |
| Focused test | A route/authority contract and browser evidence cover the delivery. |
| Published SHA | The exact commit is on GitHub and named in the deployment handoff. |

## Architecture approach

1. **Closed typed block registry, never free-form HTML/JS** (strengthens the D3 gate): every widget is a typed entry in `src/cms/blocks/registry.ts` with a zod props schema, a style schema, and an SSR renderer. Arbitrary-HTML and script blocks are never added; pasted/external content is sanitized through the existing `sanitizeHtml` pipeline.
2. **One authoritative write boundary:** all page, post, media, taxonomy, menu, theme, and SEO writes go through versioned server functions guarded by the capability registry. New capability families: `page.*`, `post.*`, `media.*`, `taxonomy.*`, `menu.*`, `theme.*`, `seo.*`. Publication authority (`content.publish`) stays owner/admin-only; `content_editor` drafts and submits for review.
3. **Versioned contracts** pinned in code and registered in `SYSTEM.md`: `PAGE_BUILDER_CONTRACT_VERSION 1.0.0`, `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0`, `SEO_SUITE_CONTRACT_VERSION 1.0.0`; `PUBLIC_SEO_CONTRACT_VERSION` bumps to `4.0.0` when per-object SEO metadata ships.
4. **Design-system reuse over reinvention:** all builder style controls constrain to the `brand.ts` palette, `typography.ts` roles, icon policy, and reduced-motion tokens. Contrast failures block publish (`ACCESSIBILITY_TRUST_CONTRACT_VERSION 8.0.0`).
5. **Fail-safe defaults:** autosave is advisory, publish is server-transactional with immutable revision snapshots, trash is soft-delete with 30-day retention, every published page is revertible to any revision, and `render_version` monotonicity prevents stale overwrites.
6. **Honest sequencing:** authority and data model land before new UI; editors land before the SEO suite that attaches to them; hardening (Phase L) is the release gate, not an afterthought.

## Phase sequence (mirrors TODO.md)

A Baseline & contracts → B Authority & publication gates → C Content data model → D Page management → E Builder foundation → F Widgets & styling → G Templates, themes & menus → H Classic-editor posts → I Media library → J SEO suite → K Public rendering & discovery → L Hardening & release gate.

## Verification and publish

1. Each phase exits with recorded evidence: unit + E2E results, browser fixtures at 375/768/1024/1440 widths, accessibility and contrast audits (`scripts/qa-*.mjs`), and an updated ROADMAP ledger row.
2. Browser-render an owner/content-authorized identity at desktop and phone widths; assert direct-route denial for unauthorized identities.
3. `pnpm run test:release:gate` plus the new content-ops contract suite must pass before any release-candidate SHA is named.
4. Publish: commit only delivery files, merge or update remote without rewriting history (Lovable rule), and name the exact SHA for manual deployment.

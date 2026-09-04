# MVP Content Platform — Module Inventory (TODO.md Step 1)

**Date:** 2026-09-04 · **Step:** TODO.md Phase A step 1 · **Method:** exhaustive grep + read of every content/builder/SEO module in `src/lib`, `src/cms`, and their consumers under `src/routes` and `tests/`.

**Classification rubric (per ROADMAP §4):**
- **VERIFIED** — wired to a canonical route AND covered by at least one automated test (unit, contract, e2e, or security suite).
- **SOURCE-ONLY** — exists and may even be wired, but has no test evidence or has unwired surface.
- **BLOCKED** — intentionally withheld behind a gate.
- **RETIRED** — superseded; candidate for deletion or archival.

## Headline findings

1. **Only two contract constants exist in the entire content stack:** `PUBLIC_SEO_CONTRACT_VERSION 3.4.0` (`src/lib/public-seo.ts:34`) and `MARKETING_SEO_CONTRACT_VERSION 1.0.0` (`src/lib/marketing-seo.ts:10`). The builder, pages, CMS, themes, and media modules declare **no versioned contracts** — TODO.md step 6 (pin `PAGE_BUILDER`/`CONTENT_EDITOR`/`SEO_SUITE` contract versions) is therefore net-new, not a formality.
2. **`src/lib/pages.functions.ts` (395 lines) is RETIRED-in-place:** no file under `src/` imports it, yet `dashboard.pages.tsx:658–659` (`HistoryDrawer`) calls `useServerFn(listVersions)` / `useServerFn(revertToVersion)` **without importing them** — a latent runtime crash on the version-history drawer (Vite does not type-check, so the build stays green). **P1 defect — must be fixed in Phase D** by rewiring the drawer to `page_versions` reads (governed RPC or a new server fn).
3. **`src/lib/builder-brand-sync.functions.ts` is fully unwired:** its own doc comment claims it is "called from the builder save path and Branding panel" — zero importers exist anywhere in `src/` or `tests/`.
4. **`src/lib/seo.functions.ts`:** `getSeoMeta/saveSeoMeta` are live via `src/components/seo/SeoPanel.tsx` (451 lines, used by both dashboard.pages and dashboard.cms); `getSeoSettings/saveSeoSettings` are live via `dashboard.branding.tsx`; but **all three redirect server fns (`listSeoRedirects`, `saveSeoRedirect`, `deleteSeoRedirect`) have zero consumers** despite the `seo_redirects` table existing — the Rank-Math-style redirects manager (TODO step 179) is UI-net-new on an existing data layer.
5. **`src/lib/marketing-seo.ts` is tested but unwired** — its only consumers (`phase-1-ia.ts`, `phase-3-content-governance.ts`) are themselves unimported.
6. **The core public renderer `src/cms/renderer.tsx` (570 lines) has no test references.** The governed contract test pins the *block schema*, not the renderer output.
7. **Two parallel page systems exist** and must be reconciled in Phase C: the governed `pages`/`page_versions` system (RPC-authoritative, tested) and the legacy `builder_documents`/`builder_versions`/`builder_sites` system (wired to `/dashboard/builder`, untested). Public reads normalize the legacy tree via `builder-normalize.ts` (`pages.public.functions.ts`).

## Inventory

| Module | LOC | Purpose | Server fns | Route importers | Tests | DB tables | Class |
|---|---|---|---|---|---|---|---|
| `src/lib/builder.functions.ts` | 264 | Builder document/site CRUD + publish + quota | 9 (`getBuilderQuota` … `createBuilderSite`) | `dashboard/builder/index.tsx`, `dashboard/builder/$id.tsx` | none | `builder_documents`, `builder_sites`, `builder_versions`, `plans` | SOURCE-ONLY |
| `src/lib/builder-normalize.ts` | 151 | Legacy tree → canonical `Block[]` for public render | — | via `pages.public.functions.ts` | indirect (source-text assertions) | — | SOURCE-ONLY |
| `src/lib/builder-themes.ts` | 330 | Industry starter themes (legacy widget palette) | — | via `builder-themes.functions.ts` | none | — | SOURCE-ONLY |
| `src/lib/builder-themes.functions.ts` | 99 | List themes, instantiate doc from theme | 2 | `dashboard/builder/index.tsx` | none | `builder_documents`, `builder_versions` | SOURCE-ONLY |
| `src/lib/builder-brand-sync.functions.ts` | 71 | Company brand → `builder_sites.theme` sync | 1 | **none** | none | `builder_sites`, `companies` | SOURCE-ONLY (unwired; doc comment false) |
| `src/lib/cms.functions.ts` | 311 | Admin posts CRUD, versions, restore, regen, audit, media | 11 (all wired in `dashboard.cms.tsx:28–69`) | `dashboard.cms.tsx` | route e2e only (`dashboard-smoke`, `release-smoke`, `content-workspace-fixture`) | `cms_posts`, `cms_post_versions`, `cms_regen_jobs`, `audit_log`, `media` | VERIFIED (route-level) |
| `src/lib/pages.functions.ts` | 395 | Legacy direct page CRUD | 11 | **none** (superseded by governed path) | none | `pages`, `page_versions` | RETIRED-in-place (see finding 2) |
| `src/lib/pages.public.functions.ts` | 248 | Public edge-cacheable published-page read | `getTenantPage` | `index.tsx`, `u.$slug.index.tsx`, `u.$slug.$pageSlug.tsx`, `$slug.tsx`, `tenant-host-render.tsx` | contract test pins source shape | `published_pages` + 9 more | VERIFIED |
| `src/lib/governed-page-publishing.functions.ts` | 180 | Governed lifecycle behind DB RPCs | 5 | `dashboard.pages.tsx` | unit + e2e + local SQL suite | `pages`, `page_versions` (RPC) | VERIFIED |
| `src/lib/governed-page-publishing.ts` | 122 | Zod contract: status enum, transitions, block allowlist | — | `dashboard.pages.tsx` | unit (imports schemas) | — | VERIFIED (no version constant despite "contract" name) |
| `src/lib/forms-builder.functions.ts` | 185 | Form builder + lead inbox | 5 | `dashboard.forms.tsx`, `dashboard.leads.tsx`, `dashboard/builder/$id.tsx` | route e2e only | `forms`, `form_submissions` | SOURCE-ONLY |
| `src/lib/forms.public.functions.ts` | — | Public form submission (`submitForm`) | 1 | `src/cms/renderer.tsx` | — | `form_submissions` | SOURCE-ONLY |
| `src/lib/media.functions.ts` | 104 | Media list/register/delete | 3 | `dashboard.pages.tsx` | none | `media`, `media_assets` | SOURCE-ONLY |
| `src/lib/seo.functions.ts` | 219 | Per-object SEO meta, redirects, site SEO settings | 7 | via `SeoPanel.tsx` + `dashboard.branding.tsx`; **redirect fns unwired** | none | `seo_meta`, `seo_redirects`, `seo_settings` | SOURCE-ONLY |
| `src/lib/seo/analyzer.ts` | 247 | Yoast/RM-style pure-TS SEO checker (7 groups) | — | via `SeoPanel.tsx` | none | — | SOURCE-ONLY (wired via panel, untested) |
| `src/lib/seo-keywords.ts` | 162 | Static per-path keyword map | — | ~20 marketing routes | none | — | SOURCE-ONLY |
| `src/lib/marketing-seo.ts` | 299 | Marketing content/SEO contract v1.0.0 | — | **none** (chain unwired) | `marketing-seo.test.ts`, `phase-1-ia.test.ts` | — | SOURCE-ONLY |
| `src/lib/public-seo.ts` | 684 | Public SEO contract v3.4.0: metadata, robots, canonical | — | 10 routes incl. `__root.tsx`, sitemaps | 12+ test refs | — | VERIFIED |
| `src/lib/blog-content-contract.ts` | 73 | Blog markdown provenance gate | — | none (test-only) | `blog-content-contract.test.ts` | — | SOURCE-ONLY |
| `src/lib/content.public.functions.ts` | 64 | Public CMS reads (blog/legal/docs) | 4 | `blog.tsx`, `blog.$slug.tsx`, `legal.$slug.tsx`, RSS, news-sitemap, docs palette | none direct | `cms_posts` | SOURCE-ONLY |
| `src/lib/tenant-theme.functions.ts` | — | Tenant theme read for `u.$slug` layout | 1 | `u.$slug.tsx` | none | — | SOURCE-ONLY |
| `src/lib/page-evidence-images.ts` | 113 | Illustrative marketing imagery registry | — | via 3 governed marketing components | none | — | SOURCE-ONLY |
| `src/lib/error-page.ts` | 30 | Styled HTML error page | — | `src/start.ts`, `src/server.ts` | none | — | SOURCE-ONLY |
| `src/cms/blocks/registry.ts` | 204 | Locked Zod block + SEO schemas, `blockRegistry` | — | `dashboard.pages.tsx` + lib consumers | indirect (contract test) | — | VERIFIED |
| `src/cms/renderer.tsx` | 570 | SSR `BlockRenderer` + tenant context + form capture | — | `u.$slug.$pageSlug.tsx`, `u.$slug.index.tsx`, `tenant-host-render.tsx` | **none** | — | SOURCE-ONLY (core render path untested) |
| `src/components/seo/SeoPanel.tsx` | 451 | SEO metabox bridging analyzer + seo.functions into 2 routes | — | `dashboard.cms.tsx`, `dashboard.pages.tsx` | none | — | SOURCE-ONLY |

**Totals:** 26 modules · ~4,700 LOC · 2 VERIFIED module clusters (CMS posts; governed pages + public read) · 23 SOURCE-ONLY/RETIRED. Two versioned contracts in the stack; zero in builder/pages/CMS domains.

## Actions this inventory forces into later steps

- **Phase B/C:** rewire `HistoryDrawer` (fix finding 2); decide the fate of `builder_documents` vs `pages` (finding 7) — the TODO data model (step 29) must name the surviving canonical table.
- **Phase J:** the redirects manager (step 179) wires existing `seo_redirects` + existing server fns — data layer done, UI net-new.
- **Phase E/F:** every builder module gets tests + a version constant before any new widget work lands (steps 6, 51).
- **Retirement candidates:** `pages.functions.ts` (after HistoryDrawer fix), `marketing-seo.ts` chain (confirm with owner), duplicate theme systems (`builder-themes.ts` legacy palette vs §U5 gallery).

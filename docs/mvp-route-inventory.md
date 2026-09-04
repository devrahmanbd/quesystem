# MVP Content Platform — Route Inventory (TODO.md Step 2)

**Date:** 2026-09-04 · **Step:** TODO.md Phase A step 2 · **Method:** read of every content route under `src/routes/_authenticated/` and the public renderers, cross-checked against `src/lib/capability-registry.ts` permission mapping.

**Status rubric:** LIVE (renders real data through server functions) · PARTIAL (renders, but static or incomplete surface) · DORMANT (placeholder/legacy).

## Dashboard (workspace) routes

Permission mapping (from `capability-registry.ts` via `route-permissions.ts`): `/dashboard/builder` → `builder.manage` · `/dashboard/cms` → `cms.manage` · `/dashboard/content` → any of `cms.manage, pages.edit, pages.publish, newsletter.manage, forms.manage, embeds.manage` · `/dashboard/embed` → `embeds.manage` · `/dashboard/forms` → `forms.manage` · `/dashboard/pages` → `pages.edit OR pages.publish`.

| Route file | LOC | Renders | Server fns | Status |
|---|---|---|---|---|
| `dashboard.pages.tsx` | 1,617 | Full "Pages & SEO" workspace: governed page list + create, block draft editor (palette from `cms/blocks/registry`), media panel, version `HistoryDrawer`, `SeoPanel`, local fixture mode | `getMyCompany`, 5 governed publishing fns, 3 media fns — **plus unimported `listVersions`/`revertToVersion` at :658 (P1 defect, see module inventory finding 2)** | **LIVE** (e2e: `governed-page-publishing-fixture.spec.ts`) |
| `dashboard.cms.tsx` | 726 | Posts CMS: access gate, list/editor with markdown preview, versions, restore, audit log, regen jobs, media upload, `SeoPanel` | all 11 `cms.functions` fns | **LIVE** (e2e: dashboard-smoke, release-smoke, content-workspace-fixture) |
| `dashboard.content.tsx` | 211 | Launchpad hub: typed link cards to cms/pages/newsletter/forms/embed, permission-gated | none (navigation only) | **PARTIAL** (intentional hub; zero data) |
| `dashboard.forms.tsx` | 439 | Form builder: list, field editor, save, delete | `listForms`, `saveForm`, `deleteForm` | **LIVE** (e2e smoke) |
| `dashboard.leads.tsx` | 140 | Lead inbox | `listLeads`, `listForms` | **LIVE** |
| `dashboard.embed.tsx` | 479 | Governed **booking** embed mgmt (create/origin/revoke + snippet); not a page-embed builder | 5 governed booking-embed fns | **LIVE** (e2e: `governed-booking-embed-fixture.spec.ts`) |
| `dashboard.branding.tsx` | 386 | Brand + SEO settings (`getSeoSettings`/`saveSeoSettings`) | 2 seo fns | **LIVE** |
| `dashboard.newsletter.tsx` | 218 | Subscriber operations | newsletter fns | **LIVE** (release-gated product surface) |
| `dashboard.gallery.tsx` | ~420 | Gallery items | gallery fns | **LIVE** (not deep-inspected) |
| `dashboard/builder/index.tsx` | 286 | Builder home: quota, documents, sites, **theme gallery with apply** | 8 builder/theme fns | **LIVE** (hit by release-smoke route list; no module tests) |
| `dashboard/builder/$id.tsx` | 1,011 | Legacy block-tree editor: load/save document, form picker, quota | 4 builder/forms fns | **LIVE but LEGACY** — parallel system to governed `pages` editor (module inventory finding 7) |

## Public (tenant + platform) routes

| Route file | LOC | Renders | Server fns | Status |
|---|---|---|---|---|
| `u.$slug.tsx` | 58 | Tenant layout: theme load + `BrandStyle` + `<Outlet/>` | `getTenantTheme` | **LIVE** (layout) |
| `u.$slug.index.tsx` | 404 | Tenant home: `BlockRenderer` when a page exists, else editorial fallback profile; LocalBusiness JSON-LD | `getTenantPage`, `listPublicReviews` | **LIVE** |
| `u.$slug.$pageSlug.tsx` | 140 | Tenant child page: full SEO head (title template, robots, OG, canonical, JSON-LD) + `<BlockRenderer>` | `getTenantPage` | **LIVE** |
| `$slug.tsx` | 63 | Platform-host tenant profile (canonical host) via `tenant-host-render.tsx` | `getTenantPage` | **LIVE** |
| `platform.$slug.tsx` | 68 | Platform marketing pages from static `marketing-content.ts` | none (static) | **LIVE but static** |
| `blog.tsx`, `blog.$slug.tsx`, `legal.$slug.tsx` | — | Platform CMS reads | `content.public.functions` | **LIVE** |
| `rss[.]xml.ts`, `news-sitemap[.]xml.ts`, `sitemap[.]xml.ts` | — | Feeds + sitemaps | `content.public.functions`, `public-seo` | **LIVE** |

## Verdict for the rebuild

1. **Two live page-editing systems** (`dashboard.pages.tsx` governed + `dashboard/builder/$id.tsx` legacy) both render today; public sites render whichever tree was published (`builder-normalize` bridges legacy → canonical at read time). Phase C (step 29+) must declare ONE canonical document model; the §U4 builder takeover will be built on the governed system.
2. **The §U2 list screens exist but do not match the spec** (no count-links switcher, no hover row-action links, no sticky bulk bar) — Phase D steps 53–57 are rewrites of live surfaces, not greenfield.
3. **Theme gallery exists twice** (`dashboard/builder/index.tsx` theme list + `builder-themes.ts` legacy palette) — Phase G (step 134) replaces both with the §U5 gallery.
4. **Newsletter/forms/embeds are live and release-gated** — no rebuild needed, only §U2/§U7 polish where they intersect content flows.
5. **SEO head plumbing is VERIFIED and modern** (public-seo contract, canonical/robots per route, SSR-only JSON-LD) — Phase J extends it; it does not replace it.

# Dynamic SEO System (Yoast / Rank Math style)

A two-tier SEO engine: **platform-wide** (super admin controls landing, blog, marketing pages) and **per-tenant** (subscribed owners control their `/u/{slug}` site, pages, services, blog posts). Both use the same scoring engine, schema generators, and sitemap pipeline so behavior stays consistent.

---

## 1. Data model (one migration)

New tables, all with grants + RLS:

- `seo_meta` — polymorphic SEO record keyed by `(entity_type, entity_id)`. Columns: `focus_keyword`, `title`, `description`, `canonical`, `og_title`, `og_description`, `og_image`, `twitter_card`, `robots_index`, `robots_follow`, `schema_type` (Article, Product, LocalBusiness, FAQPage, Service, Event…), `schema_json` (jsonb override), `breadcrumb_label`, `redirect_to`, `redirect_code`, `score` (0-100), `analysis` (jsonb: rule results), `updated_by`, `updated_at`.
  - `entity_type` enum: `landing`, `marketing_page`, `cms_post`, `tenant_home`, `tenant_page`, `service`, `event`, `location`, `blog_post`.
- `seo_redirects` — `from_path`, `to_path`, `status_code` (301/302/307/308), `company_id` (nullable = platform), `hits` counter.
- `seo_settings` — singleton per scope (`company_id` nullable): site name, default title template (`%title% | %sitename%`), default OG image, twitter handle, organization JSON-LD defaults, GTM/GA4 IDs (already partly there), `enable_breadcrumbs`, `enable_faq_schema`, `noindex_archives`, `auto_internal_links`, `og_image_fallback`.
- `seo_keywords` — tracked keywords with `entity_id`, `keyword`, `last_position`, `last_checked` (optional Semrush hook).

RLS: super admin manages platform rows (company_id null); owners manage their own company rows via `is_company_member`. Public read of fields needed for SSR head only.

---

## 2. SEO analysis engine

`src/lib/seo/analyzer.ts` — pure TS, runs client-side in the editor AND server-side at publish time.

Rules grouped like Rank Math:
- **Basic**: focus keyword present in title, description, URL slug, first paragraph, H1.
- **Title**: 50–60 chars, contains keyword, power word optional.
- **Description**: 120–160 chars, contains keyword, has CTA.
- **Content**: word count ≥ threshold (per type), keyword density 0.5–2.5%, readability (Flesch).
- **Media**: ≥1 image with alt containing keyword, lazy-load tag present.
- **Links**: internal + external link counts, no broken anchors.
- **Schema**: required schema present for entity type.
- **Technical**: canonical set, no `noindex` mismatch, OG + Twitter complete, image dimensions.
- **2026 signals**: E-E-A-T (author bio + reviewed-by present for posts), `Speakable` for FAQ, `helpfulContentScore` heuristic (avoid keyword stuffing), `AI-content disclosure` flag, INP / Core Web Vitals hint via PageSpeed link.

Returns `{ score, checks: [{id, severity, passed, message, fix}] }`. Persisted to `seo_meta.analysis`.

---

## 3. UI: Yoast-style editor

Reusable component `<SeoPanel entityType entityId initial />`:
- Tabs: **General** (title/desc with live snippet preview Google + mobile), **Social** (OG + Twitter with image upload reused from media bucket), **Schema** (type picker, auto-filled JSON-LD with override), **Advanced** (canonical, robots, redirect, breadcrumb label), **Analysis** (rule list with traffic-light pills + fix hints), **Focus keyword** (input + density bar).

Mounted in:
- `dashboard.cms.tsx` (blog posts) — replaces current minimal SEO fields.
- `dashboard.pages.tsx` (tenant pages).
- `dashboard.services.tsx` (services → Service / Event schema).
- `dashboard.branding.tsx` → new "SEO" sub-tab for tenant-wide defaults.
- `admin.tsx` → new "Platform SEO" tab for landing/marketing/global defaults.

---

## 4. Schema generators

`src/lib/seo/schema.ts` returns JSON-LD per entity type:
- `Organization` + `WebSite` + `SearchAction` (root, platform).
- `LocalBusiness` (tenant home, with location/hours/geo from `locations` + `companies`).
- `Service` / `Event` (services, with `offers`, `availability`, `eventStatus`).
- `Article` / `BlogPosting` with `author`, `reviewedBy`, `datePublished`, `dateModified`, `image`, `wordCount`.
- `FAQPage`, `BreadcrumbList`, `Review` aggregate from `reviews` table.
- `Product` for paid services with price.

Injected via route `head().scripts` — wired into `__root.tsx`, `index.tsx`, `blog.$slug.tsx`, `u.$slug.index.tsx`, `u.$slug.$pageSlug.tsx`, `u.$slug.book.tsx`.

---

## 5. Dynamic sitemap & robots

Refactor `src/routes/sitemap[.]xml.ts` into an **index sitemap** that links sub-sitemaps:
- `/sitemap.xml` → index.
- `/sitemap-pages.xml` — static marketing routes.
- `/sitemap-blog.xml` — `cms_posts` where `published`.
- `/sitemap-tenants.xml` — companies + their pages + services.
- `/sitemap-images.xml` — gallery + cover images.

Each respects `seo_meta.robots_index` and `seo_redirects` (redirected URLs excluded). `lastmod` from `updated_at`.

`/robots.txt` becomes dynamic route reading platform `seo_settings` (sitemap URL, disallow paths, AI-bot rules: `GPTBot`, `Google-Extended`, `CCBot`, `anthropic-ai` allow/deny toggle for 2026).

Tenant subdomains/custom domains get their own scoped sitemap automatically.

---

## 6. Redirects + canonical enforcement

Server middleware `src/start.ts` reads `seo_redirects` (cached) and 301/302s on match. Editor surfaces a "Redirect old URL" field when slug changes (auto-creates entry).

---

## 7. Regen pipeline (reuse existing cms_regen_jobs)

Extend the existing job runner so every publish/unpublish/delete on any SEO-tracked entity enqueues: sitemap warm, JSON-LD validate (schema.org rules), broken-link scan, OG image presence check. Failures surface in the existing `RegenPanel` and new "SEO health" widget in admin + dashboard.

---

## 8. Files to add / change

```text
supabase/migrations/<ts>_seo_system.sql       (new tables, grants, RLS, triggers)
src/lib/seo/analyzer.ts                       (rule engine)
src/lib/seo/schema.ts                         (JSON-LD generators)
src/lib/seo/templates.ts                      (title/desc token replacement)
src/lib/seo.functions.ts                      (CRUD + analyze server fns)
src/lib/seo.public.functions.ts               (SSR reads for head())
src/components/seo/SeoPanel.tsx               (Yoast-style editor)
src/components/seo/SnippetPreview.tsx
src/components/seo/SchemaPicker.tsx
src/components/seo/AnalysisList.tsx
src/routes/sitemap[.]xml.ts                   (rewrite → index)
src/routes/sitemap-pages[.]xml.ts             (new)
src/routes/sitemap-blog[.]xml.ts              (new)
src/routes/sitemap-tenants[.]xml.ts           (new)
src/routes/sitemap-images[.]xml.ts            (new)
src/routes/robots[.]txt.ts                    (new — replaces static)
src/start.ts                                  (redirect middleware)
src/routes/__root.tsx                         (Organization/WebSite JSON-LD)
src/routes/index.tsx, blog.$slug.tsx, u.$slug.*.tsx  (wire head() to seo_meta)
src/routes/_authenticated/dashboard.cms.tsx   (mount SeoPanel)
src/routes/_authenticated/dashboard.pages.tsx (mount SeoPanel)
src/routes/_authenticated/dashboard.services.tsx (mount SeoPanel)
src/routes/_authenticated/dashboard.branding.tsx (SEO sub-tab)
src/routes/_authenticated/admin.tsx           (Platform SEO tab)
public/robots.txt                              (deleted; route takes over)
```

---

## 9. Build order (phased)

1. **Phase A** — Migration + `seo_meta` CRUD + analyzer + `<SeoPanel>` + wire into CMS posts only. Visible win, low blast radius.
2. **Phase B** — Wire SeoPanel into tenant pages, services, branding. Add tenant-wide defaults + title templates.
3. **Phase C** — Schema generators + JSON-LD injection on all public routes.
4. **Phase D** — Sitemap index split + dynamic robots + AI-bot controls.
5. **Phase E** — Redirects table + middleware + auto-redirect on slug change.
6. **Phase F** — Admin "Platform SEO" + SEO health widget + regen integration.

I'll start with Phase A on approval and report back before continuing.

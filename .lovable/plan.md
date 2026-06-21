# Phase 7 — Hosted CMS (production-grade)

Goal: every tenant gets a CMS-driven public site. Pages composed of typed blocks stored as JSON, rendered via a closed block registry. Must serve 10k+ concurrent readers.

## Architecture decisions

- **Block contract is locked first.** One TypeScript + Zod registry in `src/cms/blocks/registry.ts`. Every block kind ships: React component, Zod schema, default props, AI description. Same registry powers SSR renderer, CMS editor (Phase 8), and AI composer (Phase 9). New visual capability = one new registry entry.
- **Storage shape:**
  - `pages` — one row per page (company_id, slug, title, status `draft|published`, seo jsonb, published_version_id, timestamps).
  - `page_versions` — immutable snapshots (page_id, version_no, blocks jsonb, seo jsonb, created_by, created_at). Publishing = set `pages.published_version_id`. Enables rollback and atomic publish.
  - `media_assets` — Storage-backed (path, mime, width, height, alt, company_id).
  - `navigation` — ordered links per company (label, href, parent_id).
  - Unique `(company_id, slug)` on pages. Reserved slugs: `book`, `api`, `auth`.
- **Read path (the 10k-user bit):**
  - Public route `/u/$slug` and `/u/$slug/$pageSlug` read ONLY the published version via a **publishable-key server fn** with narrow `TO anon` SELECT policy on `pages` (status=published) and `page_versions` (only the row referenced by `published_version_id`).
  - Loader uses `ensureQueryData` with `staleTime: 60_000`; HTTP `Cache-Control: public, s-maxage=60, stale-while-revalidate=600` set via `setResponseHeader`. Cloudflare edge absorbs the load — origin sees ~1 request per page per minute regardless of traffic.
  - Zero admin client, zero auth middleware on the public path → no per-request JWT verification cost.
- **Write path:** authenticated server fns (`requireSupabaseAuth` + `is_company_member`): `savePageDraft`, `publishPage`, `revertToVersion`, `deletePage`, media upload signed URLs. Mutations invalidate the page query key + call `router.invalidate()`.
- **SSR renderer:** `<BlockRenderer blocks={...} />` validates with `z.array(BlockSchema).safeParse` once at the boundary. Unknown/invalid blocks render nothing in prod, a visible error in dev — never crash the page.
- **SEO:** route `head()` derives title/description/og from page.seo + first Hero block fallback. Per-page og:image from media_assets.

## Block registry (v1, 8 blocks — enough to render a full marketing site)

Hero, RichText, FeatureGrid, ServicesList (pulls from existing `services`), StaffList (pulls from `staff_members`), Gallery (pulls from `gallery_items`), FAQ, CTA, BookingWidget (links to `/u/$slug/book`). Pricing + Testimonials deferred to keep v1 tight.

## Migration (one file)

```
pages (id, company_id fk, slug, title, status, published_version_id fk, seo jsonb, created_at, updated_at)
page_versions (id, page_id fk, version_no, blocks jsonb not null default '[]', seo jsonb, created_by, created_at)
navigation (id, company_id fk, label, href, position, parent_id)
+ GRANTs (authenticated + service_role; anon SELECT only on published pages and their referenced versions)
+ RLS policies scoped via is_company_member for writes; anon read policy uses status='published'
+ indexes: (company_id, slug) unique; (page_id, version_no) unique; published_version_id
+ trigger touch_updated_at on pages
+ seed: on company create, insert a default "home" page with a Hero+ServicesList+CTA version (handled in app code, not migration, so existing companies also get backfilled on first dashboard visit)
```

`media_assets` deferred — Phase 8 needs it for the builder UI; v1 uses direct Storage uploads from existing dashboard.

## Files

- `src/cms/blocks/registry.ts` — closed map, exports `BlockSchema`, `Block` type, `blockRegistry`
- `src/cms/blocks/*.tsx` — 8 block components, each colocated with its Zod schema
- `src/cms/renderer.tsx` — `<BlockRenderer>` with safeParse boundary
- `src/lib/pages.public.functions.ts` — `getPublishedPage` (publishable-key client, no auth middleware, cacheable)
- `src/lib/pages.functions.ts` — authenticated CRUD: list, getDraft, saveDraft, publish, revert, delete
- `src/routes/u.$slug.tsx` — switch from current hard-coded layout to `<BlockRenderer blocks={page.blocks} />`; keep existing fallback if no published page
- `src/routes/u.$slug.$pageSlug.tsx` — new, child pages
- `src/routes/_authenticated/dashboard.pages.tsx` — list pages, create/delete, "edit raw JSON" textarea + publish/revert buttons (no drag-drop yet — that's Phase 8). Validates against `BlockSchema` before save.
- `src/components/dashboard-shell.tsx` — add "Pages" nav item

## What "production grade for 10k concurrent" means here

1. **Edge cacheable public reads** — `Cache-Control: s-maxage=60, swr=600` on `/u/$slug*`. Cloudflare serves cached HTML; origin scales horizontally.
2. **Publishable key for public path** — no service-role, no per-request auth verification. RLS policy is the only gate.
3. **Versioned writes are atomic** — publish is a single UPDATE setting `published_version_id`; readers never see a half-written page.
4. **Zod-validated at the SSR boundary** — a corrupt blocks JSON renders empty, never throws and 500s.
5. **DB indexes on every lookup column** — slug, company_id, version pointers.
6. **No N+1** — ServicesList/StaffList/Gallery blocks declare their data needs; loader batches them in one server fn that joins via the published version's metadata.
7. **Stale-while-revalidate in Query** — `staleTime: 60_000`, `gcTime: 30 * 60_000`. Client-side navigation is instant.

## What's explicitly out of scope (later phases)

- Drag-and-drop builder UI → Phase 8
- AI composer → Phase 9
- Blog (`posts`, `categories`, `tags`) → Phase 7.5, after v1 stabilizes
- Custom domains → Phase 6
- Multilingual content fields → Phase 6
- Per-tenant theme token overrides → Phase 7.5

## Deliverable this turn

Schema migration + block registry + 8 blocks + renderer + public read path with edge caching + minimal authenticated JSON-edit page editor under `/dashboard/pages`. Public `/u/$slug` switches to render published page if one exists, falls back to current hard-coded layout otherwise (no regression for existing tenants).

Reply **"go"** to build, or tell me which blocks/scope to adjust.
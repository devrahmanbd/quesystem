# Visual Page Builder — Build Plan

A full Elementor-style builder takes 6–8 focused phases. Each phase ships something testable on its own. I'll wait for "next" between phases.

## Where it lives

- **Edits**: existing tenant `pages` (dashboard/pages), new **public pages** (portfolio, about, etc.), and a **blog-post archive** layout for `cms_posts`.
- **New: Sites** — a thematic multi-page site composed in the builder, separate from the booking-tenant pages.
- **Gating**: enforced by the Subscription Builder quotas (Pro / Team / Enterprise). Free/Starter blocked. Quota fields: `builder_pages_max`, `builder_sites_max`, `builder_widgets_premium`, `builder_export_enabled`.

## Architecture

**Document model** (stored as JSONB, versioned):
```text
Document
└─ Section[]            (full-width row, bg, padding)
   └─ Column[]          (width %, responsive)
      └─ Widget[]       (type + content + style + animation + customCss)
```
Every node has `id`, `responsive: { desktop, tablet, mobile }` style overrides, `visibility`, `animation`, `customCssClass`.

**Tables (new)**:
- `builder_documents` — owner, kind (`tenant_page` | `site_page` | `cms_post` | `template`), name, slug, current_version_id, published_version_id
- `builder_versions` — document_id, version_number, tree (jsonb), created_by, created_at
- `builder_assets` — uploads referenced by widgets (reuses `media` bucket)
- `builder_sites` — owner, slug, theme tokens, nav, footer, home_document_id
- `builder_templates` — reusable section/page templates (system + user)

## Phases

### Phase 1 — Schema, quotas, doc store
Migrations for the 5 tables above + RLS + grants. Extend `plans` with builder quota columns. Add `builder.functions.ts` (CRUD + version snapshots). Gate access via `useBuilderQuota()`.

### Phase 2 — Canvas + core widgets
`/dashboard/builder/$id` route. Three-pane shell: left widget panel, center canvas iframe, right inspector. dnd-kit drag/drop. Widgets v1: **Section, Column, Heading, Text, Image, Button, Spacer, Divider, Video, HTML**. Selection, hover outlines, delete, duplicate, reorder.

### Phase 3 — Style inspector + responsive
Per-widget tabs: **Content, Style, Advanced**. Controls for typography, color, spacing (margin/padding sliders), border, radius, shadow, background (color/gradient/image), alignment. Top toolbar: Desktop / Tablet / Mobile preview — overrides cascade desktop → tablet → mobile.

### Phase 4 — Animations + custom CSS + global theme
Entrance animations (fade/slide/zoom/etc with delay & duration), hover effects, scroll reveal via IntersectionObserver. Per-element CSS class + raw CSS textarea. Global **Theme tokens** panel (colors, fonts, container width) — applied via CSS variables to all builder pages of that owner/site.

### Phase 5 — Premium widgets + templates
Widgets v2: **Columns/Grid, Tabs, Accordion, Icon Box, Counter, Countdown, Testimonial, Pricing Table, Form (reuses form builder), CTA, Gallery, Map, Embed, Posts Grid** (for blog archive). Template library (browse, insert section/page, save current as template). System templates seeded.

### Phase 6 — Sites, themes, public rendering
`builder_sites` editor: theme tokens, header/nav, footer, page list. Renderer route `src/routes/s.$siteSlug.$pageSlug.tsx` (SSR with loader → JSONB → React tree). Wire existing tenant routes (`u.$slug`, `u.$slug.$pageSlug`) to render builder docs when present. SEO panel already integrates via existing `seo_meta`.

### Phase 7 — Undo/redo, autosave, version history
Zustand store with command stack. Debounced autosave snapshot every 5s of dirty state → new `builder_versions` row marked `auto`. History drawer to diff/restore. Manual "Publish" promotes version → `published_version_id`.

### Phase 8 — Archive export/import
Export current document or whole site as `.lovable-site.zip` containing `manifest.json`, `document(s).json`, theme tokens, and referenced media URLs (or inlined assets if user picks "bundle media"). Import accepts the same archive and creates a new document/site under the current owner. Gated by `builder_export_enabled` quota.

## Technical notes

- **Libraries**: `@dnd-kit/core` + `@dnd-kit/sortable` (already in stack pattern), `zustand` for editor state, `jszip` for archive export, `immer` for tree edits.
- **Renderer**: a single `<RenderNode node={…} mode="edit"|"preview"|"public" />` recursive component shared by editor and SSR route, so what you see is what gets published.
- **Performance**: canvas rendered in an iframe so user CSS can't leak into the dashboard chrome; widget code is the same React components, mounted via `createPortal` into the iframe.
- **Security**: custom CSS scoped to the document root class; raw HTML widget sanitized with DOMPurify before render.
- **Quota enforcement**: server functions check `getOwnerQuota()` before create/publish; UI disables locked widgets with upsell.

## What I'd build first if you say "go"

Phase 1 only: migrations + quota fields + empty builder route shell. That unblocks every later phase and is reviewable on its own. Reply **"go phase 1"** (or change scope) and I'll execute.

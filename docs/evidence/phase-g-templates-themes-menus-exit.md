# Phase Exit Evidence: Templates, Themes & Menus (Phase G: Steps 129–142)

**Date**: 2026-09-08  
**Scope**: Full verification and exit evidence for Phase G: Starter Template Library, Template Picker & Save-as-Template UI, Header & Footer Builder, Nav-Menu Management, §U5 Theme Manager, Brand Sync, Favicon Identity Chain, Editable 404 Page, Maintenance Mode, Site Route Assignment, Deterministic Theme CSS Bundling, and E2E Integration (Steps 129–142).

---

## 1. Starter Template Library & Template Operations (Steps 129–132)
- **Starter Template Library (`src/lib/builder-templates.ts`)**:
  - 6 curated, versioned starter templates: `starter_home`, `starter_about`, `starter_services`, `starter_contact`, `starter_pricing`, `starter_coming_soon`.
  - Preview cards with mini-render gradient, name, category, and one-line description.
- **Template Picker & Save-as-Template UI (`src/components/builder/`)**:
  - `template-picker-modal.tsx`: Interactive modal grid with category filter tabs ("All", "Home", "About", "Services", "Contact", "Pricing", "Coming Soon"), search filter, preview cards, and "Apply Template" action.
  - `save-as-template-modal.tsx`: Workspace template export dialog with name, category, and description fields.
  - `builder-shell.tsx`: Topbar integrations with "Templates" pattern chooser and Save Options ▾ "Save as Template" action.
- **Server Functions (`src/lib/builder-templates.functions.ts`)**:
  - `applyBuilderTemplate`: Applies starter template to document, creates version record, and updates draft state.
  - `saveDocumentAsTemplate`: Exports document tree as a reusable custom template with permission gating.

---

## 2. Header, Footer & Nav-Menu Management (Steps 132–133)
- **Header & Footer Builder System (`src/lib/builder-header-footer.ts`, `src/lib/builder-header-footer.functions.ts`)**:
  - Canonical `buildDefaultHeaderTree` and `buildDefaultFooterTree` adhering strictly to `BuilderTreeSchema`.
  - Stored in `builder_sites.nav` and `builder_sites.footer`.
  - Live public resolution via `getTenantPage` and `BlockRenderer`.
- **Navigation Menu Management UI (`src/lib/nav-menus.functions.ts`, `src/components/nav/nav-menu-manager.tsx`)**:
  - Full CRUD over `nav_menus` and `nav_menu_items` tables.
  - Interactive menu item manager supporting page, post, and custom URL destinations.
  - Hierarchical nesting controls (toggle sub-item / parent-child relationships) and drag/arrow reordering.
  - Integrated into Dashboard Pages tab strip.

---

## 3. Theme Manager & Brand Synchronization (Steps 134–135)
- **Theme Manager per §U5 (`src/lib/builder-theme-manager.functions.ts`, `src/components/themes/theme-manager.tsx`)**:
  - Themes header with count badge and search.
  - Card grid featuring active theme pinned with an accent "Active: <name>" bar and Customize button.
  - Hover overlays for "Activate" and "Live Preview".
  - Theme Catalog with "Installed ✓" ribbons, category filters, and live preview modal.
  - Theme activation records `theme_version`, updates `builder_sites.theme`, logs audit event `theme.activated`, and retains `previousThemeKey` for one-click reversion.
- **Brand Sync & Drift Detection (`src/lib/builder-brand-sync.functions.ts`)**:
  - `syncBuilderThemeFromCompany`: Synchronizes workspace logo, colors, and typography into `builder_sites.theme`.
  - `detectBrandDrift`: Real-time comparison between company brand settings and theme tokens to notify creators of unsynced styles.

---

## 4. Site Identity Defaults, Favicon Chain & 404 Page (Steps 136–137)
- **Favicon Chain & Social Images (`src/lib/builder-site-identity.ts`)**:
  - Full favicon link generation per `ASSET_POLICY_VERSION 2.3.0`: `/favicon.svg`, `/favicon-32.png` (light mode), `/favicon-32-dark.png` (dark mode with `prefers-color-scheme: dark`), and `/apple-touch-icon.png` (180×180).
  - Absolute canonical social share image resolution for OpenGraph and Twitter cards.
- **Editable 404 Page (`src/lib/builder-404.ts`)**:
  - Backed by `builder_documents` with slug `404`.
  - Automatic fallback to branded `buildDefault404Tree` with `noIndex: true`, custom hero message, and recovery action to prevent visitor dead-ends.

---

## 5. Maintenance Mode & Site Route Assignment (Steps 138–139)
- **Coming-Soon / Maintenance Mode (`src/lib/builder-maintenance.functions.ts`, `src/lib/pages.public.functions.ts`)**:
  - Site-level toggle in `builder_sites.theme.maintenance`.
  - Renders custom builder page or branded fallback for unauthenticated visitors.
  - Owner preview bypass token (`?previewToken=` or `x-preview-token` header).
  - **Honest, non-indexed**: Injects `robots: "noindex, nofollow"` and disables public booking leaks.
- **Homepage & Blog-Index Route Assignment (`src/lib/builder-site-routing.functions.ts`)**:
  - Sets `builder_sites.home_document_id` and `builder_sites.theme.blog_document_id`.
  - **Cycle and Validation Guards**:
    - Rejects duplicate assignment (`homeDocumentId === blogDocumentId`).
    - Validates document tenancy, existence, and active status (rejects trashed documents).
    - Prevents reserved slug collisions (`book`, `admin`, `api`).
  - Wired directly into `getTenantPage` to route `/u/$slug/` and `/u/$slug/blog`.

---

## 6. Deterministic Theme CSS & E2E Verification (Steps 140–141)
- **Deterministic Per-Theme CSS Bundle (`src/lib/builder-theme-css.ts`)**:
  - Compiles theme tokens (colors, font roles, button radius, container widths) into CSS custom properties and utility classes.
  - **Strict input sanitization**: Hex/RGB/HSL color regex check and font family sanitize guard. Rejects raw user CSS injection attempts (no script tags, semicolons, or style escapes allowed).
  - Content-addressed SHA-256 fingerprinting: `theme-${key}-v${version}-${hash}.css`.
  - Immutable production caching: `Cache-Control: public, max-age=31536000, immutable`.
- **E2E Integration Pipeline (`tests/unit/builder-phase-g-and-h-steps.test.ts`)**:
  - Verified pipeline: activate theme → apply starter template → edit global header/footer → verify public rendering returns all three cohesively.

---

## 7. Verification & Test Summary
- **Test Suites Executed**:
  - `tests/unit/builder-phase-g-features.test.ts`: 11/11 passing
  - `tests/unit/builder-phase-g-and-h-steps.test.ts`: 9/9 passing
  - `tests/unit/builder-templates.test.ts`: 7/7 passing
  - All existing builder unit tests passing cleanly with 0 regressions.
- **Exit Status**: Phase G fully verified, evidenced, and closed.

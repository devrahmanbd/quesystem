# Dashboard Redesign TODO — QUE System

**Date:** August 20, 2026
**Goal:** Bring the dashboard up to the same premium quality as the marketing pages
**Design Language:** Signal Atlas (same as marketing — navy, lime, glass, premium)

---

## Problem

The marketing pages look like a Silicon Valley SaaS product, but the dashboard looks like a basic admin panel. The gap is in:
1. Navigation (flat horizontal vs. premium sidebar)
2. Visual design (plain bordered cards vs. glass/premium cards)
3. Typography (generic vs. Sora/Manrope)
4. Color palette (generic vs. Signal Atlas navy/lime)
5. Interactions (no animations vs. GSAP-powered)

---

## Redesign Plan

### Phase 1: Navigation Overhaul (dashboard-shell.tsx)

**Current:** Flat horizontal nav with 28 items, no icons, no grouping, basic sign out button.

**Target:**
- [ ] Replace flat horizontal nav with a collapsible sidebar (like team-shell but refined)
- [ ] Group nav items into categories with icons:
  - **Workspace**: Overview, Analytics, Calendar, Meetings
  - **Bookings**: Bookings, Services, Staff, Locations, Staff Overrides
  - **Marketing**: Forms, Leads, CMS (Blog), Newsletter, Pages, Gallery
  - **Growth**: Reviews, Coupons, Wallet, Payments, Billing
  - **Platform**: Embed, Domains, Branding, Notifications, Integrations
  - **Admin** (super_admin only): Admin, Security Ops, Erasure, Hardening Gate, Partner Ecosystem, Permissions, Retention, Experiments
- [ ] Add icons to every nav item (lucide icons)
- [ ] Add user profile section at bottom of sidebar (avatar, name, role badge, dropdown with Settings/Sign Out)
- [ ] Add search/command palette (Cmd+K)
- [ ] Add notification bell with unread count
- [ ] Mobile: drawer sidebar (already have Sheet, keep it)
- [ ] Collapsible sidebar (expand/collapse to icon-only mode)

### Phase 2: Visual Design System (styles.css — workspace variables)

**Current:** `--ws-*` variables use generic grays and basic blues.

**Target:**
- [ ] Update `--ws-canvas` to match marketing background (navy or dark)
- [ ] Update `--ws-surface` to use glass-card effect (semi-transparent with backdrop blur)
- [ ] Update `--ws-ink` to use warm white on dark
- [ ] Update `--ws-muted` to WCAG-compliant muted (already fixed: #7f92a8)
- [ ] Add `--ws-accent` = lime (#d2ff3f) for primary actions
- [ ] Add `--ws-glow` for subtle glow effects on cards
- [ ] Add gradient backgrounds to key surfaces
- [ ] Match fonts: Sora for headings, Manrope for body, JetBrains Mono for data
- [ ] Add premium card shadows (multi-layered, soft)
- [ ] Add glassmorphism: backdrop-blur + subtle border

### Phase 3: Dashboard Shell Layout (dashboard-shell.tsx)

**Current:** Header with flat nav + content below.

**Target:**
- [ ] Fixed sidebar on left (260px expanded, 72px collapsed)
- [ ] Top bar: page title, breadcrumbs, search, notifications, profile
- [ ] Content area with proper padding (24px)
- [ ] Breadcrumb navigation for sub-pages
- [ ] Consistent spacing between elements
- [ ] Smooth transitions on sidebar collapse

### Phase 4: Dashboard Overview (decision-deck.tsx)

**Current:** Plain bordered panels, basic list items.

**Target:**
- [ ] Premium "Good morning" header with gradient text
- [ ] Decision Lead card with glass effect + subtle gradient border
- [ ] Run Sheet with polished rows (hover effects, status pills with icons)
- [ ] Momentum signals as small stat cards with icons and micro-animations
- [ ] Empty states with illustration/icon and premium styling
- [ ] Loading skeletons with shimmer animation
- [ ] Subtle entrance animations (fade + slide up)

### Phase 5: Common Dashboard Components

**Create/Update:**
- [ ] `dashboard-card.tsx` — Premium card with glass effect, gradient border option
- [ ] `dashboard-stat.tsx` — Stat card with icon, number, trend indicator
- [ ] `dashboard-table.tsx` — Polished table with hover rows, sticky header
- [ ] `dashboard-status-pill.tsx` — Status badges with icons and colors
- [ ] `dashboard-empty-state.tsx` — Premium empty states
- [ ] `dashboard-skeleton.tsx` — Shimmer loading skeletons
- [ ] `dashboard-user-menu.tsx` — Profile dropdown with avatar, settings, sign out
- [ ] `dashboard-search.tsx` — Command palette (Cmd+K)
- [ ] `dashboard-notification-bell.tsx` — Bell with unread count + dropdown

### Phase 6: Update All Dashboard Pages

Apply the new design system to:
- [ ] `/dashboard` (overview) — DecisionDeck
- [ ] `/dashboard/analytics` — Premium stat cards + charts
- [ ] `/dashboard/bookings` — Premium table
- [ ] `/dashboard/calendar` — Premium calendar grid
- [ ] `/dashboard/meetings` — Premium list/cards
- [ ] `/dashboard/services` — Premium cards
- [ ] `/dashboard/staff` — Premium table
- [ ] `/dashboard/locations` — Premium cards
- [ ] `/dashboard/billing` — Premium layout
- [ ] `/dashboard/payments` — Premium table
- [ ] `/dashboard/reviews` — Premium cards
- [ ] `/dashboard/forms` — Premium cards
- [ ] `/dashboard/leads` — Premium table
- [ ] `/dashboard/newsletter` — Premium layout
- [ ] `/dashboard/cms` — Premium layout
- [ ] `/dashboard/pages` — Premium cards
- [ ] `/dashboard/gallery` — Premium grid
- [ ] `/dashboard/embed` — Premium layout
- [ ] `/dashboard/notifications` — Premium layout
- [ ] `/dashboard/coupons` — Premium table
- [ ] `/dashboard/wallet` — Premium layout
- [ ] `/dashboard/branding` — Premium layout
- [ ] `/dashboard/domains` — Premium cards
- [ ] `/dashboard/integrations` — Premium cards

---

## Design Tokens (Signal Atlas — Dashboard Edition)

```css
/* Background */
--que-canvas: #07111f;          /* Deep navy */
--que-surface: rgba(255,255,255,0.04);  /* Glass surface */
--que-surface-raised: rgba(255,255,255,0.07);  /* Raised glass */
--que-surface-opaque: #0d1b2e;  /* Opaque card bg */

/* Text */
--que-ink: #edf2f0;             /* Cool paper */
--que-ink-muted: #7f92a8;       /* Muted (WCAG AA) */

/* Accent */
--que-action: #d2ff3f;          /* Electric lime */
--que-action-hover: #b8e635;    /* Lime darker */
--que-action-soft: rgba(210,255,63,0.12);  /* Soft lime */

/* Status */
--que-live: #6fd8ff;            /* Aqua — live/capacity */
--que-energy: #a78bfa;          /* Violet — automation */
--que-attention: #ff7a59;       /* Coral — waitlist/attention */
--que-completion: #34d399;      /* Green — success */
--que-risk: #fbbf24;            /* Amber — warning */
--que-failure: #f87171;         /* Red — failure */

/* Borders */
--que-border: rgba(255,255,255,0.08);
--que-border-strong: rgba(255,255,255,0.15);

/* Shadows */
--que-shadow-glow: 0 0 40px rgba(210,255,63,0.08);
--que-shadow-float: 0 8px 32px rgba(0,0,0,0.3);

/* Fonts */
--que-font-display: "Sora", sans-serif;
--que-font-body: "Manrope", sans-serif;
--que-font-mono: "JetBrains Mono", monospace;
```

---

## Priority Order

1. **Navigation** (biggest visual impact, affects all pages)
2. **Visual tokens** (foundation for everything)
3. **Dashboard overview** (first thing users see)
4. **Common components** (reusable across pages)
5. **Individual pages** (apply to each)

---

## Constraints

- Must not break existing functionality
- Must remain accessible (WCAG AA)
- Must work on mobile (responsive)
- Must not break the team-shell (different layout for admin)
- Staff users get a simplified nav (only staff-allowed items)

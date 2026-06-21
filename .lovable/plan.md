# Que SAAS Rebuild — Roadmap (SaaS + Hosted CMS Platform)

The existing `devrahmanbd/que` PHP/CodeIgniter project is the source of truth for booking business logic. This rebuild is **not just a port** — it is a full SaaS platform for any booking-based business (clinics, lawyers, consultants, conferences, tutors, edtech classes, salons, coaches) with a **hosted CMS / page-builder layer** for premium and enterprise tenants.

The `que-landing` / Stitch files remain visual reference for the default public booking page only.

## Product pillars

1. **Multi-tenant booking SaaS** — port full PHP feature set (services, staff, bookings, payments, notifications, calendar sync, multi-location, coupons, subscriptions, POS, events, reviews, workflows).
2. **Tenant resolution** — `/:slug`, `:slug.<domain>`, mapped custom domain (Cal.com / Calendly style).
3. **Hosted CMS** — every tenant gets a default themed public site; premium tenants unlock page builder, blog, media library, custom routes, SEO controls, multilingual content.
4. **Page builder (premium/enterprise)** — drag-and-drop composition of existing design-system blocks (hero, services grid, staff grid, gallery, testimonials, FAQ, pricing, CTA, booking widget). Not a free-form HTML editor.
5. **AI-assisted builder (future)** — chat interface that arranges, restyles, and re-copies existing blocks via the Lovable AI Gateway. It composes from the registry; it does not invent new React components at runtime.
6. **Plan gating** — free / pro / premium / enterprise feature flags drive what each tenant sees (page builder, custom domain, AI, white-label, API, SSO).

## Target architecture

- **Frontend/SSR:** TanStack Start
- **Backend:** Lovable Cloud (Postgres + Auth + Storage + server fns)
- **Auth:** Email/password + Google; SSO/SAML at enterprise tier
- **Roles:** `super_admin`, `owner`, `staff`, public `customer`
- **CMS storage:** `pages`, `page_blocks` (typed JSON per block kind), `media_assets`, `navigation`, `themes`, `domains`, `plans`, `subscriptions`, `feature_flags`
- **Block contract:** each block = `{ type, props, children? }` validated by Zod; renderer maps `type` → existing React component. Same registry powers manual builder, AI agent, and SSR.

## Phases

### Phase 0 — PHP Audit ✅
Routes, controllers, models, dashboards, and feature catalog mapped from the CodeIgniter app.

### Phase 1 — Foundation (current)
- Lovable Cloud schema + RLS: `companies`, `profiles`, `user_roles` + `has_role`, `company_members`, `services`, `staff_members`, `bookings`, `gallery_items`
- Auth (email + Google), `_authenticated/` gate
- Onboarding wizard (claim slug, create company)
- Public `/u/$slug` rendered from tenant data
- Design tokens in `src/styles.css`

### Phase 2 — Owner Dashboard
Company profile, theme, logo (Storage), services/staff/bookings/gallery CRUD, calendar + list views.

### Phase 3 — Staff Dashboard
Assigned bookings, status updates, personal availability.

### Phase 4 — Public Booking Flow
Service → staff → slot → customer details → confirm; transactional email.

### Phase 5 — Payments & Notifications
Stripe (default via Lovable), then Razorpay/Paystack/PayPal; deposits, coupons, wallet/payouts; SMS + WhatsApp via connector.

### Phase 6 — Multi-tenant Hosting
Subdomain resolver, custom-domain mapping table + verification, per-tenant SEO (head() from loader data), PWA manifest per tenant, multilingual content fields.

### Phase 7 — Hosted CMS (Pro tier)
- `pages` (slug, title, status, seo) + `page_blocks` (ordered, typed JSON, validated)
- Block registry: Hero, FeatureGrid, ServicesList, StaffList, Gallery, Testimonials, FAQ, Pricing, CTA, RichText, BookingWidget, EmbedForm
- Media library on Lovable Storage with image transforms
- Blog (`posts`, `categories`, `tags`), navigation editor, theme tokens override per tenant
- SSR renderer reads `page_blocks` → renders typed components

### Phase 8 — Page Builder (Premium tier)
- Drag-and-drop block canvas (dnd-kit) over the same block registry
- Inspector panel binds to each block's Zod schema (auto-generated form)
- Section presets, undo/redo, draft vs published, preview as device sizes
- Plan gate: only Premium+ tenants see the `/dashboard/pages` builder

### Phase 9 — AI Composer (Premium/Enterprise)
- Chat panel calls Lovable AI Gateway with the block registry as a tool schema
- AI can: add/remove/reorder blocks, edit props, swap variants, rewrite copy, suggest themes
- Hard rule: AI only emits block JSON validated against the registry — never raw JSX/HTML
- Diff-preview before apply; full version history per page

### Phase 10 — Plans, Billing, Feature Flags
- `plans` (free/pro/premium/enterprise), `subscriptions`, `feature_flags`
- Stripe billing via Lovable Stripe; usage metering for bookings/staff/storage/AI calls
- Gates enforced in server fns + UI

### Phase 11 — Enterprise
- SAML SSO, audit log, role granularity, API tokens + REST API, white-label (remove badge, custom email domain), data export, SLA-tier infra

### Phase 12 — Super Admin
- `/admin` (super_admin): tenants, suspend, impersonate, usage stats, plan overrides, global content moderation

## Block contract (locked early so CMS + builder + AI all share it)

```ts
type Block = {
  id: string;
  type: keyof typeof blockRegistry; // closed set
  props: z.infer<typeof blockRegistry[type].schema>;
  children?: Block[]; // only for container blocks
};
```

Every block kind ships: React component + Zod schema + default props + inspector hints + AI description. New visual capability = new entry in this one registry, picked up automatically by SSR, builder, and AI.

## What ships this turn

Phase 1 deliverable (already scaffolded): schema, auth, onboarding, `/u/$slug`, stub dashboards. Subsequent phases land on explicit request — reply "Phase N" to proceed.

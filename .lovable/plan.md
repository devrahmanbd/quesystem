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

### Phase 0 — PHP Product Audit
1. Analyze the PHP/CodeIgniter app first: routes/controllers, models, migrations/schema, auth, roles, dashboards, booking flow, payment/settings modules, and public-page behavior.
2. Extract the real feature map and business rules before expanding dashboards.
3. Treat `que-landing` only as public-page UI inspiration, not application architecture.

### Phase 1 — Foundation
1. Enable Lovable Cloud.
2. Database schema + RLS based on the audited PHP product model:
   - `companies` (slug, name, description, logo, theme json, owner_id)
   - `profiles` (linked to auth.users)
   - `user_roles` + `app_role` enum + `has_role()` security-definer fn
   - `company_members` (user_id, company_id, role: owner|staff)
   - `services` (company-scoped)
   - `staff_members` (company-scoped)
   - `bookings` (company-scoped, customer info embedded)
   - `gallery_items` (company-scoped)
3. Auth: email/password + Google sign-in via Lovable broker; `/auth` page; `_authenticated/` gate (managed by integration).
4. Onboarding: first-login wizard creates the user's company + slug.
5. Public route `/u/$slug` rendered with the Stitch `home_que_booking_portfolio` design, fully dynamic from tenant data.
6. Public routing target: support `/u/$slug` immediately, then add `/:company_identifier_username`, subdomain resolution, and custom-domain mapping.
7. Design system tokens lifted from the Stitch theme (typography, color, spacing) into `src/styles.css`.

### Phase 2 — User (Owner) Dashboard, based on PHP app
- `/dashboard` (under `_authenticated/`)
- Edit company profile, theme, logo upload (Lovable Storage)
- Manage services CRUD
- Manage staff CRUD (invite by email)
- View/manage bookings (calendar + list)
- Gallery upload

### Phase 3 — Staff Dashboard, based on PHP app
- `/staff` scoped to company memberships where role=staff
- See own assigned bookings, mark complete/no-show
- Personal availability

### Phase 4 — Public booking flow
- `/u/$slug/book` and `/:company_identifier_username/book` — service pick → staff pick → time slot → customer details → confirm
- Email notifications (Lovable Email)

### Phase 5 — Admin (Super Admin) Dashboard, based on PHP app
- `/admin` gated by `super_admin` role
- List companies, suspend, impersonate, usage stats

### Phase 6 — Polish
- Other Stitch screens (`staff_que_collective`, `gallery_que_portfolio`) wired in
- SEO per tenant (head() with company name/desc/og:image)
- Subdomain custom domain docs

## What ships this turn (Phase 1 deliverable)

- Lovable Cloud enabled with full schema + RLS + grants
- Auth flow working (email + Google)
- Owner onboarding (claim a slug, create company)
- Public `/u/$slug` page rendering Stitch design from real DB data
- Subdomain resolver in root route
- Minimal `/dashboard` stub showing "your company" + link to public page (full dashboard = Phase 2)
- `/auth`, `/admin` and `/staff` are stubs that gate correctly but show "coming in Phase N"

I will NOT attempt Phases 2–6 in this turn. Trying to land all dashboards + booking flow + admin + email in one pass produces the same broken result you're already trying to leave behind. After Phase 1 you reply with "Phase 2" (or specific changes) and I build the next slice.

## Open question I'll assume unless you say otherwise

- Slug format: lowercase alphanumeric + hyphens, 3–32 chars, globally unique. User picks on onboarding; defaults to a slugified version of their company name.
- For Google sign-in I'll call `configure_social_auth` so the provider actually works; you may still need to add your own OAuth credentials in Cloud → Users → Providers if the default Lovable broker isn't enough for production.

Reply "approve" (or with edits) to start Phase 1.

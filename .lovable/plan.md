# Que SAAS Rebuild — Phased Plan

The existing `devrahmanbd/que` repo is a PHP/CodeIgniter monolith and cannot be "ported" — it has to be rewritten. I'll model the new system on its feature set (companies, staff, services, bookings, customers) but build it cleanly on the current stack. The attached Stitch HTML files become the design reference for the public tenant page.

## Target architecture

- **Frontend/SSR:** TanStack Start (already scaffolded here)
- **Backend:** Lovable Cloud (Postgres + Auth + Storage + server fns)
- **Auth:** Email/password + Google
- **Tenancy model:** every signed-up user owns a `company` (their tenant). Public page is reachable at both `/u/:slug` (path) and `:slug.<domain>` (subdomain — wired in middleware, activated once a custom domain is connected).
- **Roles:** `super_admin` (platform), `owner` (company), `staff` (company-scoped), plus public `customer` bookings (no login required to book).

## Phases

### Phase 1 — Foundation (THIS TURN)
1. Enable Lovable Cloud.
2. Database schema + RLS:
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
5. Public route `/u/$slug` rendered with the Stitch `home_que_booking_portfolio` design, fully dynamic from `companies` data.
6. Subdomain routing: a small request-side resolver in `__root.tsx` that maps `slug.host` → same page as `/u/$slug`.
7. Design system tokens lifted from the Stitch theme (typography, color, spacing) into `src/styles.css`.

### Phase 2 — User (Owner) Dashboard
- `/dashboard` (under `_authenticated/`)
- Edit company profile, theme, logo upload (Lovable Storage)
- Manage services CRUD
- Manage staff CRUD (invite by email)
- View/manage bookings (calendar + list)
- Gallery upload

### Phase 3 — Staff Dashboard
- `/staff` scoped to company memberships where role=staff
- See own assigned bookings, mark complete/no-show
- Personal availability

### Phase 4 — Public booking flow
- `/u/$slug/book` — service pick → staff pick → time slot → customer details → confirm
- Email notifications (Lovable Email)

### Phase 5 — Admin (Super Admin) Dashboard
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

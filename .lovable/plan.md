# Complete the SaaS + CMS layer

Four focused phases. Each ends with a working, reviewable surface. I'll ship them in order so the database changes land once per phase and the UI follows.

---

## Phase 1 — CMS editor

**Schema (one migration)**
- `pages`: add `seo_title`, `seo_description`, `og_image`, `status` (`draft|published|scheduled`), `published_at`, `scheduled_for`, `current_version_id`.
- `page_versions`: ensure `blocks jsonb`, `created_by`, `note`; add index on `(page_id, created_at desc)`.
- View `published_pages` joining `pages` + latest published `page_versions`.

**Server fns (`src/lib/pages.functions.ts`, `pages.public.functions.ts`)**
- `listPages`, `getPageDraft`, `savePageDraft` (writes new `page_versions` row, bumps `pages.updated_at`), `publishPage`, `schedulePage`, `revertToVersion`, `listVersions`.
- Public read uses `published_pages` view via publishable client. Scheduled→published promotion handled in `cron.reminders.ts` tick.

**Editor (`dashboard.pages.tsx` + new `dashboard.pages.$id.tsx`)**
- Two-pane: left = sortable block list (dnd-kit) using `src/cms/blocks/registry.ts`; right = live preview via `src/cms/renderer.tsx`.
- Block library drawer (Hero, RichText, Image, Gallery, CTA, FAQ, Form, Embed, Spacer).
- Inline block settings (per-block schema in registry).
- SEO panel: title/desc/og_image/slug/canonical.
- Media picker modal pulling `media_assets` with upload-to-bucket flow.
- Top bar: Save draft / Preview (token) / Publish / Schedule / Version history drawer.

---

## Phase 2 — Plan enforcement & quotas

**Schema**
- `plans`: ensure `features jsonb` (e.g. `{ staff_max, locations_max, pages_max, sms: true }`) and `monthly_quota` columns.
- `wallet_ledger`: add `kind` index; helper view `usage_current_period` (sum by company_id since current period start from `subscriptions`).
- DB fn `current_plan_for(company uuid) returns plans` and `check_quota(company uuid, key text, delta int)`.

**Server middleware (`src/lib/billing.functions.ts`)**
- `requirePlanFeature(key)` middleware composed after `requireSupabaseAuth`: loads active subscription, throws `PlanLimitError` with upgrade URL when the feature is off or quota exceeded.
- Apply to: `createStaff`, `createLocation`, `savePageDraft` (page count), SMS notification dispatch.

**UI**
- `dashboard.billing.tsx`: usage bars (staff x/y, pages x/y, SMS x/y) from `usage_current_period`.
- Reusable `<UpgradeGate feature="…" />` component for client-side hide/disable.
- Toast + modal handler that catches `PlanLimitError` → "Upgrade plan" CTA.

---

## Phase 3 — Org invitations & seat management

**Schema**
- New table `company_invitations` (`company_id`, `email`, `role`, `token`, `invited_by`, `expires_at`, `accepted_at`). GRANTs + RLS (company members can manage; invitee reads by token).
- `company_members`: add `role` if missing (`owner|admin|member`), `seat_active boolean`.

**Server fns (`src/lib/invitations.functions.ts`)**
- `inviteMember(email, role)` — checks seat quota from plan, inserts row, sends email via existing `notifications.server.ts`.
- `acceptInvitation(token)` — validates, attaches `auth.uid()` to `company_members`.
- `revokeInvitation`, `removeMember`, `changeMemberRole`.

**UI**
- `dashboard.team.tsx` (new route): members table + pending invites + invite dialog.
- Public route `invite.$token.tsx`: accept flow; if signed out, redirect to `/auth` then back.

---

## Phase 4 — Super-admin console

**Schema**
- `admin_metrics_daily` materialized view (signups, active companies, MRR proxy, bookings).
- Audit log already exists — surface it.

**Server fns (`src/lib/admin.functions.ts`)**
- All gated by `has_role('super_admin')` check inside handler.
- `getGlobalMetrics`, `listTenants(filters)`, `getTenant(id)`, `impersonateTenant(id)` (issues short-lived session cookie scoping queries to that company via context), `listAuditLog(filters)`.

**UI under `_authenticated/admin.*`**
- `admin.index.tsx`: KPI grid + 30-day charts (recharts).
- `admin.tenants.tsx`: searchable table, row → drawer with members, subscription, recent bookings, "View as tenant" button.
- `admin.audit.tsx`: filterable log viewer.
- Impersonation banner component shown app-wide when active.

---

## Technical notes

- All new public-schema tables follow the GRANT → RLS → POLICY order.
- New server fns live in `*.functions.ts` (client-reachable); `supabaseAdmin` only loaded inside handlers via dynamic import, and only after a role check.
- New deps: `@dnd-kit/core @dnd-kit/sortable` (Phase 1), `recharts` already present, no others required.
- Each phase is self-contained — you can stop after any phase and the app stays consistent.

---

## What I need from you

1. **Confirm phase order** (1 → 4) or reorder.
2. **Phase 1 only first?** Recommended — it's the biggest single chunk (~10–15 files + migration). I'll deliver it, you review, then I move to Phase 2.
3. Any block types you specifically want in the CMS library beyond the list above?

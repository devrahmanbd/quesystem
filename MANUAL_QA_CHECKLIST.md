# Manual QA Checklist

End-to-end manual verification of every persona, surface, and cross-tenant flow.
Tick each box after verifying in the live preview or a staging URL.

> Legend — **A** = `tenant-a`, **B** = `tenant-b`. Default password: `Test1234!`.

---

## 1. Visitor (anonymous, no account)

### 1.1 Marketing surfaces
- [ ] `/` landing renders without console errors
- [ ] Cookie consent banner appears on first visit and persists choice
- [ ] `/pricing` shows all plan tiers and CTA buttons
- [ ] `/about`, `/contact`, `/security`, `/status`, `/help`, `/support` all 200
- [ ] All 9 `/platform/*` pages load with FAQ + JSON-LD
- [ ] All `/solutions/*` pages load with FAQ + JSON-LD
- [ ] `/blog` lists posts; `/blog/<slug>` opens
- [ ] `/docs` index + at least 3 doc pages open; ⌘K command palette works
- [ ] `/legal/<terms|privacy|cookies>` open

### 1.2 SEO / crawler
- [ ] `/robots.txt` reachable and references sitemap
- [ ] `/sitemap.xml` valid and includes platform, solutions, blog, docs URLs
- [ ] Each marketing page has unique `<title>`, meta description, canonical, OG image
- [ ] No `noindex` on public marketing pages
- [ ] Googlebot UA returns same HTML (test via curl with UA header)

### 1.3 Public tenant surfaces
- [ ] `/u/tenant-a` loads tenant A's branded site
- [ ] `/u/tenant-b` loads tenant B's branded site with different colors/fonts
- [ ] Switching between A and B does not leak the other's branding
- [ ] Tenant page links/menus only reference their own tenant slug

---

## 2. Guest booking (no signup)

- [ ] `/u/tenant-a/book` lists services
- [ ] Select service → date picker shows available days
- [ ] Pick a slot → contact form appears
- [ ] Submit with name + email + phone → confirmation page shows booking token
- [ ] Confirmation email arrives (check inbox / notification log)
- [ ] Visiting `/u/tenant-a/booking/<token>` shows booking status
- [ ] Cancel from token page → status flips to cancelled, email sent
- [ ] Same booking attempted on `/u/tenant-b/book` works independently
- [ ] Guest booking on B does NOT appear under `/u/tenant-a/account`

---

## 3. Customer (signed-up, cross-tenant)

### 3.1 Tenant signup
- [ ] Sign up on `/u/tenant-a/login` (new email)
- [ ] Email verification link works
- [ ] After login, `/u/tenant-a/account` lists customer's bookings
- [ ] Book a service on tenant A — appears in `/u/tenant-a/account/bookings`

### 3.2 Cross-tenant signup with same account
- [ ] While signed in, visit `/u/tenant-b/login`
- [ ] App auto-binds the existing QUE account to tenant B (no duplicate signup)
- [ ] Book on tenant B — appears in `/u/tenant-b/account/bookings` only
- [ ] `/u/tenant-a/account/bookings` does NOT show the tenant-B booking
- [ ] Reviews left on B do not appear on A

### 3.3 Customer auth recovery
- [ ] "Forgot password" sends reset email
- [ ] Reset link sets new password
- [ ] Magic link login works
- [ ] OTP login works
- [ ] Account lockout after 3 failed attempts forces magic-link/OTP

---

## 4. Tenant Owner (admin of their own tenant)

### 4.1 Dashboard core
- [ ] `/dashboard` loads with KPIs
- [ ] `/dashboard/bookings` lists own bookings only
- [ ] Status update (confirm / complete / cancel / no-show) persists
- [ ] `/dashboard/calendar` renders bookings + holidays + overrides
- [ ] `/dashboard/services` create / edit / delete service
- [ ] `/dashboard/staff` invite + edit staff member
- [ ] `/dashboard/staff-overrides` add date-specific override
- [ ] `/dashboard/locations` add a location
- [ ] `/dashboard/coupons` create coupon, validate on booking
- [ ] `/dashboard/inbox`, `/dashboard/notifications`, `/dashboard/tickets`, `/dashboard/support` all load
- [ ] `/dashboard/gallery` upload image (WebP optimization runs)
- [ ] `/dashboard/reviews` moderate review
- [ ] `/dashboard/leads` and `/dashboard/forms` create + submit form, lead captured
- [ ] `/dashboard/newsletter` add subscriber, send broadcast
- [ ] `/dashboard/meetings` create meeting with Google Meet/Zoom link

### 4.2 Site, branding & builder
- [ ] `/dashboard/branding` change brand color → reflects on `/u/<slug>` after refresh
- [ ] `/dashboard/pages` create/edit/publish a page (version history works)
- [ ] `/dashboard/cms` create blog post, schedule publish, verify it appears
- [ ] `/dashboard/builder` open a site, drag widget, save, publish
- [ ] Published builder page renders at `/u/<slug>/<pageSlug>`
- [ ] `/dashboard/embed` copy embed snippet, paste on test page, iframe mounts
- [ ] SEO panel sets title/desc/OG, re-render shows updated metadata

### 4.3 Integrations & calendar
- [ ] `/dashboard/integrations` shows providers
- [ ] Connect Google Calendar (OAuth round trip) — status badge turns green
- [ ] Disconnect works, status clears
- [ ] Outlook / Microsoft connector works (if enabled)
- [ ] CalDAV/iCal feed URL imports external events
- [ ] Outbound webhook test fires and shows delivery log
- [ ] Newsletter / Mailchimp / Zapier connection saves credentials per tenant

### 4.4 Billing & subscription
- [ ] `/dashboard/billing` shows current plan + quota usage
- [ ] Upgrade button redirects to Stripe Checkout (test mode)
- [ ] After checkout success, plan updates within 30s
- [ ] Customer portal button opens Stripe Billing portal
- [ ] Cancel subscription → plan reverts to free at period end
- [ ] Quota soft-lock kicks in when plan downgraded below current usage
- [ ] Trial banner appears for new tenants and counts down

### 4.5 Payments
- [ ] `/dashboard/payments` connect Stripe Connect (Express onboarding)
- [ ] Toggle BYO mode and enter own keys — persists
- [ ] Connect PayPal Partner — onboarding link opens
- [ ] Test booking with paid service redirects to Stripe Checkout
- [ ] Successful payment marks booking as paid; commission row written to `wallet_ledger`
- [ ] `/dashboard/wallet` shows ledger entries and payout history

---

## 5. Staff (limited role)

- [ ] Sign in as `staff-a@test.lovable.dev`
- [ ] `/staff` portal loads with assigned bookings
- [ ] Can update booking status within own scope
- [ ] CANNOT access `/dashboard/billing`, `/dashboard/branding`, `/dashboard/payments`
- [ ] CANNOT see tenant-B data anywhere
- [ ] Sidebar hides admin-only links

---

## 6. Super Admin (platform operator)

### 6.1 Tenants & plans
- [ ] `/dashboard/admin` lists all tenants with plan + status
- [ ] Suspend a tenant — public `/u/<slug>` returns 404 / suspended page
- [ ] Reactivate restores access
- [ ] Plan Matrix toggles a feature for a plan → tenant on that plan loses/gains the feature

### 6.2 Subscription builder
- [ ] Create new plan with custom quotas (storage, staff, customers, bookings/mo, locations)
- [ ] Plan appears on `/pricing`
- [ ] Assign existing tenant to new plan — quota panel reflects new limits
- [ ] Custom branding toggle removes "Powered by QUE" badge

### 6.3 CMS / Marketing
- [ ] `/dashboard/cms` super-admin can edit platform blog posts
- [ ] Regen jobs (`sitemap`, `robots`, `og-images`) trigger and complete
- [ ] Testimonials manager — add testimonial, appears in landing slider

### 6.4 Permissions / SSO
- [ ] `/dashboard/admin/permissions` edit role permissions; effect is immediate
- [ ] Custom roles created on a tenant work for that tenant only
- [ ] `/dashboard/admin/sso` upload SAML metadata, test login
- [ ] SCIM endpoint provisions a user (curl with bearer token)

### 6.5 System / Ops
- [ ] `/dashboard/admin/system` queue a deploy job — progress panel streams logs
- [ ] Failed deploy auto-rolls back; symlink points to previous release
- [ ] Trigger backup → entry appears in `backup_runs` with checksum
- [ ] Restore from backup — restore UI shows preview, confirm step required
- [ ] `/dashboard/admin/db-health` shows live slow-query / hotspot panel
- [ ] Observability panel embeds Grafana + Prometheus + Sentry status
- [ ] Audit log records deploy, rollback, backup, restore, plan changes

### 6.6 Platform settings
- [ ] Update SMTP from / host / port via admin settings — emails send
- [ ] Rotate Stripe / OAuth keys — server picks up within 10s (settings cache)
- [ ] Toggle GTM container ID — script appears in `<head>` site-wide
- [ ] Rate-limit settings change reflects on `/api/public/track`

---

## 7. Embed SDK / 3rd-party integration

- [ ] `/api/public/embed/tenant-a.js` returns JS with cache headers
- [ ] Inline embed on a test HTML file mounts an iframe
- [ ] Popup mode opens modal on data-`que-popup` click
- [ ] Floating mode renders FAB bottom-right
- [ ] Embedding both A and B on one host page works independently
- [ ] Host origin shows NO `sb-*` / supabase cookies (cookie-jar isolation)
- [ ] Booking completed inside iframe sends `postMessage` height updates
- [ ] Booking from embed appears in tenant's dashboard

---

## 8. API / Server-to-server

- [ ] `/api/public/healthz` returns JSON 200 without cookies
- [ ] `/api/public/metrics` requires `PROJECT_NAME` header / secret
- [ ] `/api/public/track` accepts CORS preflight + POST
- [ ] `/api/public/newsletter/subscribe` adds subscriber, double opt-in email sent
- [ ] `/api/public/marketing/lead` captures lead with UTM params
- [ ] `/api/public/scim/v2/Users` rejects unauthenticated calls
- [ ] `/api/public/webhook/stripe` rejects unsigned and forged signatures
- [ ] `/api/public/cron/reminders` requires `NOTIFICATIONS_CRON_SECRET`
- [ ] `/api/public/cron/webhooks` and `/cron/workflows` similarly secured
- [ ] OAuth callbacks (`/api/public/oauth/google/callback`, `/microsoft/callback`) work

---

## 9. Cross-tenant security

- [ ] Tenant A owner CANNOT see tenant B bookings via any URL or API
- [ ] Direct GET on `/dashboard/bookings` as A never returns B rows
- [ ] Tampering with `company_id` query param does not bypass RLS
- [ ] SCIM users on tenant A do not appear in tenant B
- [ ] Cross-tenant customer (same email) has separate `customer_accounts` row per tenant
- [ ] Builder site published on A cannot be edited by B
- [ ] Custom domain on A serves A's site only

---

## 10. Bot / crawler / accessibility

- [ ] Googlebot, Bingbot UAs receive same HTML as visitors
- [ ] Lighthouse: Performance ≥ 80, A11y ≥ 95, SEO ≥ 95 on `/`, `/pricing`, `/u/tenant-a`
- [ ] Skip-link works on every page
- [ ] All form inputs have associated labels
- [ ] Color contrast passes on both light and dark tenants
- [ ] Keyboard-only navigation reaches every primary CTA

---

## 11. Notifications & email

- [ ] Booking confirmation email arrives within 30s
- [ ] Cancellation email arrives
- [ ] 24h reminder cron sends reminders (manually invoke endpoint)
- [ ] Drip sequence fires on schedule
- [ ] Waitlist auto-promotes when a slot frees
- [ ] Customer ticket email arrives at owner inbox
- [ ] Newsletter broadcast sends to all confirmed subscribers

---

## 12. Failure / recovery scenarios

- [ ] Take server offline mid-deploy → auto-rollback succeeds
- [ ] Stripe webhook secret rotation — old signatures rejected, new accepted
- [ ] SMTP misconfigured → notification_log marks failure, retries
- [ ] DB connection limit hit → graceful 503 on public surfaces, not 500
- [ ] Backup restore on staging matches production checksum
- [ ] Rate limit hit on `/api/public/track` returns 429 with `Retry-After`

---

## Sign-off

- [ ] All checkboxes above ticked
- [ ] No console errors on any tested page
- [ ] No unexpected 4xx/5xx in network tab
- [ ] Tester name + date recorded below

> Tester: ___________________  Date: ___________________

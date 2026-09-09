# Production Live Verification Checklist

Use this operational checklist immediately following a deployment to verify that all customer, merchant, payment, and scheduling workflows are functioning properly in production.

---

## 1. Environment & Infrastructure Sanity

- [ ] **Health Endpoint:** Verify `GET /api/public/healthz` returns HTTP `200 OK` with `{ status: "ok" }`.
- [ ] **Database Connectivity:** Verify PostgreSQL/Supabase queries execute without connection pooling or timeout errors.
- [ ] **Environment Variables:**
  - `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` configured and matching production project.
  - `SUPABASE_SERVICE_ROLE_KEY` present only on server runtime, never leaked to client bundles.
  - `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` active (live mode keys).
  - `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` (or `LOCAL_SMS_GATEWAY_URL`) configured for SMS.
- [ ] **HTTPS / SSL Certificate:** Verify valid TLS certificate on primary domain and Apex redirect (e.g. `yourdomain.com` $\rightarrow$ `https://yourdomain.com`).

---

## 2. Public Storefront & Flagship Surface

- [ ] **Flagship Home (`/`):**
  - Page loads in $< 1.5$s with zero layout shift (CLS $< 0.05$).
  - Fonts (Sora for headings, Manrope for body, JetBrains Mono for data) load cleanly without FOUT.
  - No broken images, missing SVG icons, or JavaScript console errors.
- [ ] **SEO & Metadata Hygiene:**
  - View Page Source: Canonical tag `<link rel="canonical" href="...">` is present and absolute.
  - Structured Data: `<script type="application/ld+json">` outputs valid `Organization` / `WebSite` schema without duplicates.
  - `GET /sitemap.xml` returns valid XML sitemap.
  - `GET /robots.txt` returns valid crawl directives allowing public indexation.
- [ ] **404 Defensive Routing:**
  - Request a non-existent URL (e.g. `/this-page-does-not-exist-12345`).
  - Response returns honest HTTP `404 Not Found` with branded fallback layout.

---

## 3. Merchant Onboarding & Dashboard Operations

- [ ] **Sign-Up & Sign-In Flow:**
  - Register a new test merchant account or log in via email magic link / password.
  - Verify redirect to `/dashboard` or `/dashboard/onboarding`.
- [ ] **Onboarding Wizard (`/dashboard/onboarding`):**
  - Step 1 (Workspace): Create company name and slug (e.g. `atelier-studio`).
  - Step 2 (First Service): Enter service name, duration (e.g. 30 min), and price.
  - Step 3 (First Staff): Enter staff display name.
  - Step 4 (Launch Card): Verify **Direct Booking Link** (`/u/atelier-studio/book`) and embed code are displayed.
  - Click "Copy Link" $\rightarrow$ Verify toast notification confirms clipboard copy.
- [ ] **Dashboard Core Surfaces:**
  - Bookings List (`/dashboard/bookings`): Loads without errors.
  - Services Menu (`/dashboard/services`): Created service appears active.
  - Staff Roster (`/dashboard/staff`): Assigned staff member appears.
  - In-Memory Cache Purge: Update a service title or company setting $\rightarrow$ verify update takes effect immediately on public page.

---

## 4. End-Customer Booking Experience (End-to-End Smoke)

- [ ] **Public Booking Page (`/u/{slug}/book`):**
  - Open in an incognito / private browser window (unauthenticated).
  - Verify calendar renders with available date slots in visitor's auto-detected local timezone.
  - Select an available date and time slot.
- [ ] **Client Intake Form:**
  - Enter test customer details:
    - Name: `Test Booker`
    - Email: your active email to verify receipt
    - Phone: your test mobile number (E.164 format e.g. `+1...`)
- [ ] **Slot Reservation & Anti-Collision:**
  - Open a second private window simultaneously for the same slot.
  - Complete booking in Window 1 $\rightarrow$ Verify Window 2 immediately marks that slot unavailable (double-booking prevented).
- [ ] **Confirmation Screen:**
  - Displays booking reference ID, event summary, and host details.
  - Click "Add to Calendar" / download `.ics` $\rightarrow$ verify file imports into Google Calendar / Apple Calendar.

---

## 5. Payments & Invoicing (If Paid Services Configured)

- [ ] **Stripe Elements Mount:** Payment sheet mounts securely over HTTPS without mixed-content warnings.
- [ ] **Apple Pay / Google Pay:** Native wallet button renders if supported by device/browser.
- [ ] **Transaction Completion:**
  - Submit test payment.
  - Verify Stripe dashboard receives `payment_intent.succeeded`.
  - Booking status transitions to `confirmed`.
- [ ] **Carding Defense Protection:**
  - Verify rapid failed attempts trigger rate limiting without taking down legitimate traffic.

---

## 6. Notifications & Carrier Telephony

- [ ] **Customer Email Confirmation:**
  - Check inbox for confirmation email within 60 seconds.
  - Verify cancellation and reschedule links in email work properly.
- [ ] **Merchant Notification:**
  - Check merchant dashboard notifications (`/dashboard/inbox` or notifications bell).
  - Verify new booking alert displays with customer name and timestamp.
- [ ] **SMS Confirmation (If Twilio / Local SMS Active):**
  - Verify SMS delivery to test phone.
  - If SMS unconfigured, verify system degrades gracefully to email without throwing 500 errors.

---

## 7. Performance, Security & Cache Verification

- [ ] **In-Memory ETag Cache Check:**
  - Open browser DevTools Network tab.
  - Visit `/u/{slug}` $\rightarrow$ First load returns `200 OK` with an `ETag` header.
  - Refresh the page $\rightarrow$ Second load returns `304 Not Modified` with zero database lag.
- [ ] **Content Publishing Invalidation:**
  - In `/dashboard/pages`, edit and publish a change.
  - Reload public page $\rightarrow$ Verify updated content displays immediately.
- [ ] **Mobile Responsiveness (390px Viewport):**
  - Toggle mobile emulation (iPhone 14/15, 390px width).
  - Confirm horizontal scroll is locked (`overflow-x: hidden`).
  - Verify booking buttons and calendar controls are fully tap-friendly ($\ge 44\text{px}$ touch targets).
- [ ] **Zero DevTools Errors:**
  - Verify zero uncaught JavaScript exceptions, 404 asset failures, or Content Security Policy (CSP) violations.

---

## 8. Incident Response Quick-Check

| Symptom | Primary Diagnostic | Immediate Action |
|---|---|---|
| Public page returns 500 | Check server logs (`journalctl -u que` or Docker logs) | Verify `SUPABASE_URL` & DB connection pool limits |
| Slots not showing | Check staff availability & weekly schedule in `/dashboard` | Ensure buffer times and working hours don't conflict |
| Stale page content | Check in-memory cache | Publish an edit in `/dashboard/pages` to trigger `purgePublicTenantCache` |
| Stripe payment fails | Check Stripe Webhook logs | Verify webhook signing secret `STRIPE_WEBHOOK_SECRET` matches endpoint |

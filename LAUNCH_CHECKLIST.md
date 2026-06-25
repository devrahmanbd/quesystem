# Launch Checklist

Comprehensive pre-launch checklist for the Que SaaS booking platform.

---

## 1. Environment & Secrets

- [ ] `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` set
- [ ] `STRIPE_SECRET_KEY` (live mode) configured
- [ ] `STRIPE_WEBHOOK_SECRET` set and webhook endpoint registered in Stripe
- [ ] `LOVABLE_API_KEY` present for AI features
- [ ] `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` set for Calendar
- [ ] Resend / Twilio / UltraMsg API keys configured per tenant where used
- [ ] All preview secrets mirrored to production environment

## 2. Database & Migrations

- [ ] All migrations applied cleanly on prod
- [ ] RLS enabled on every `public.*` table
- [ ] `GRANT` statements present for `authenticated` / `anon` / `service_role`
- [ ] Indexes on hot paths: bookings (company_id, starts_at), form_submissions, analytics_events
- [ ] `pg_cron` jobs scheduled: reminders, abandoned checkouts, scheduled page promotion
- [ ] Backups verified (point-in-time recovery enabled)
- [ ] Seed/demo data removed or scoped behind feature flag

## 3. Authentication

- [ ] Email confirmation enabled for production
- [ ] Google OAuth provider configured with prod redirect URIs
- [ ] Password reset email template branded
- [ ] Super admin account credentials rotated from defaults in `CREDS.md`
- [ ] `has_role` function tested for `super_admin`, `admin`, `staff`, `customer`
- [ ] Session timeout reasonable (default Supabase 1h access / 7d refresh)

## 4. Payments (Stripe)

- [ ] Live mode keys swapped in
- [ ] Webhook endpoint `https://<domain>/api/public/webhook.stripe` verified
- [ ] `checkout.session.completed` + `charge.refunded` events subscribed
- [ ] Test booking → checkout → wallet ledger entry end-to-end
- [ ] Coupon validation tested (expired, max uses, percent vs fixed)
- [ ] Tax / invoicing configured in Stripe Dashboard

## 5. Notifications

- [ ] Email sender domain verified (SPF, DKIM, DMARC)
- [ ] SMS sender ID / phone number provisioned
- [ ] WhatsApp instance authorized (UltraMsg)
- [ ] Templates reviewed for variable interpolation (`{{customer_name}}`, etc.)
- [ ] 24h reminder cron firing (`/api/public/cron/reminders`)
- [ ] Notification log retention policy set

## 6. SEO & Metadata

- [ ] Root route has unique `title`, `description`, `og:*`, `twitter:*`
- [ ] Every public route (`/`, `/u/$slug`, `/u/$slug/book`, blog/legal) has own head metadata
- [ ] `og:image` set on hero/leaf routes (1200x630)
- [ ] Favicon + apple-touch-icon + manifest in `__root.tsx`
- [ ] `robots.txt` allows crawl, references sitemap
- [ ] `/sitemap.xml` returns all public tenant pages + posts
- [ ] Canonical URLs set
- [ ] Structured data (JSON-LD) for LocalBusiness / Service

## 7. Performance

- [ ] Lighthouse score ≥ 90 on landing + booking page (mobile)
- [ ] Images lazy-loaded, served via responsive `srcset`
- [ ] Fonts preloaded (Space Grotesk, DM Sans)
- [ ] Bundle analyzed — no >300KB chunks
- [ ] Brotli/gzip enabled at edge
- [ ] Critical queries use indexes (check `supabase--slow_queries`)

## 8. Security

- [ ] `security--run_security_scan` clean, zero critical findings
- [ ] No secrets in client bundle (grep `VITE_` and `process.env` usage)
- [ ] CORS locked down on `/api/public/*` endpoints that don't need cross-origin
- [ ] Webhook signature verification (Stripe HMAC) in place
- [ ] Rate limiting on auth + form submission endpoints
- [ ] User input validated with Zod on every server function
- [ ] Custom CSS sanitized before injection (branding)
- [ ] Service role key never imported at module scope in `.functions.ts`

## 9. Observability

- [ ] Sentry DSN configured in Super Admin → Observability
- [ ] Grafana dashboard URL embedded
- [ ] Prometheus scrape token set; `/api/public/metrics` reachable
- [ ] `ErrorTracker` capturing client errors to `platform_errors`
- [ ] `/api/public/healthz` returns 200
- [ ] Uptime monitor (UptimeRobot / BetterStack) pinging health endpoint
- [ ] Alert routing configured (critical → on-call)

## 10. Multi-tenancy

- [ ] Custom domain resolution tested (`resolveTenantByRequestHost`)
- [ ] Tenant suspension flow blocks public + dashboard access
- [ ] Plan quotas enforced (max_forms, max_submissions, max_pages, max_locations)
- [ ] Branding overrides isolated per tenant (no CSS bleed)
- [ ] Embed widget tested on third-party site

## 11. Content & Legal

- [ ] Terms of Service published at `/legal/terms`
- [ ] Privacy Policy published at `/legal/privacy`
- [ ] Cookie banner / consent if targeting EU
- [ ] GDPR data export + deletion flow documented
- [ ] DPA template available for enterprise customers
- [ ] Contact / support email monitored

## 12. End-to-End Testing

- [ ] Playwright suite green on CI
- [ ] Manual smoke test:
  - [ ] Sign up → onboard company → create service → publish page
  - [ ] Customer books → pays → receives confirmation
  - [ ] Customer cancels → refund → wallet ledger updated
  - [ ] Staff connects Google Calendar → event syncs
  - [ ] Customer leaves review → owner replies → appears on public page
  - [ ] Lead form submission → appears in `/dashboard/leads`
  - [ ] Super admin suspends tenant → public site shows suspended state

## 13. Backup & Recovery

- [ ] Daily DB backup verified
- [ ] Storage bucket (`media`) backed up
- [ ] Disaster recovery runbook written
- [ ] Restore procedure tested in staging within last 30 days

## 14. Operations

- [ ] On-call rotation defined
- [ ] Incident response template ready
- [ ] Status page (e.g., status.yourdomain.com) live
- [ ] Customer support inbox / Intercom configured
- [ ] Changelog / release notes process in place

## 15. Launch Day

- [ ] DNS TTL lowered 24h before cutover
- [ ] Custom domain connected and SSL active
- [ ] `publish_settings` set to `public`
- [ ] "Edit with Lovable" badge hidden (if on paid plan)
- [ ] Marketing site live, analytics tracking confirmed
- [ ] Announcement scheduled (email, social, Product Hunt)
- [ ] Team briefed on rollback procedure

---

**Sign-off:**

- Engineering: _______________  Date: _______
- Product:     _______________  Date: _______
- Security:    _______________  Date: _______

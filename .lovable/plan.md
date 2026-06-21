
# QUE → TypeScript Port Roadmap

Source: `devrahmanbd/que` (Apache-2.0). Target: this TanStack Start + React 19 + TypeScript + Lovable Cloud (Supabase) project.

The PHP codebase is ~200k file entries. A literal file-for-file port is neither possible nor useful — PHP/CodeIgniter routing, Blade-like views, and MySQL schemas don't map 1:1 to React/Postgres/RLS. The faithful equivalent is **feature parity**: every behavior in `FEATURE.md` works the same way for end users, built natively on this stack.

## Phase 0 — License & attribution (1 step, immediate)
- Add `LICENSE` (Apache-2.0) at repo root.
- Add `NOTICE` crediting `devrahmanbd/que` (required by Apache-2.0 §4).
- Add `THIRD_PARTY.md` documenting which subsystems are ported.

## Phase 1 — Booking engine parity
- Pre/post buffer minutes on services.
- Group bookings (capacity + per-slot headcount).
- Recurring services (daily/weekly/monthly rules).
- Cancellation window enforcement (server-side).
- Slot generator server fn: business hours × staff availability × bookings × buffers × holidays.
- Customer-facing booking page polish + confirmation states.

## Phase 2 — Embeddable booking widget
- `/api/public/embed/$companySlug.js` — small loader script.
- `/embed/$companySlug` iframe route with postMessage resize.
- Snippet generator in dashboard.

## Phase 3 — White-labeling & tenant routing
- Per-company logo, favicon, brand colors (OKLCH tokens), typography pair.
- Subdomain detection middleware + custom domain mapping table.
- Multi-template landing pages (Modern / Corporate / Aesthetic) selectable per tenant.
- Custom CSS injection field (sanitized).

## Phase 4 — Notifications
- Email via Resend (booking confirm, reminder, cancellation, staff notify).
- SMS via Twilio.
- WhatsApp via UltraMsg.
- Cron worker (pg_cron → `/api/public/cron/reminders`) for T-24h / T-1h reminders.
- Per-company channel toggles + templates.

## Phase 5 — Payments & money
- Stripe deposits (fixed or %), full payment on booking.
- Coupon engine (code, % or fixed, usage caps, expiry).
- Wallet ledger table (earnings, payouts, refunds).
- Razorpay / Paystack / PayPal / MercadoPago providers behind a common interface (Stripe first, others stubbed).

## Phase 6 — Calendar sync
- Google OAuth per staff member.
- Two-way sync worker: pull busy blocks → staff_availability; push bookings → Google events.

## Phase 7 — Reviews & ratings
- `reviews` table (service_id, staff_id, booking_id, rating, body).
- Post-booking review email + public review submit page.
- Aggregate rating display on service/staff cards.

## Phase 8 — Operations
- Multi-location (`locations` table; service & staff scoped per location).
- Holidays (company-wide) + staff time-off.
- Auto-generated QR business card per company.
- Staff portal polish (own schedule, payouts, performance).

## Phase 9 — Admin & global
- Subscription plans for tenants (Stripe-backed), trial periods, expiry jobs.
- REST API (`/api/public/v1/*`) with API-key auth per company.
- Auto-login token endpoint (HMAC-signed) for CRM hand-off.
- i18n (i18next) + locale switcher.
- Google Analytics tag per company.
- Social login: Google (already configured), Facebook (requires connected Supabase project — flagged, not blocked).

## Phase 10 — Bug pass
- Walk QUE's `BUG.md` and validate each item in the ported app.

## Technical notes (for engineer reference)

- **Architecture**: TanStack Start (Cloudflare Workers SSR) + React 19 + Tailwind v4 + shadcn/ui + Lovable Cloud (Supabase Postgres + Auth + Storage). All server logic in `createServerFn` (auth'd via `requireSupabaseAuth`) or `/api/public/*` server routes (webhooks/embeds/cron).
- **Data model**: extend existing tables (`companies`, `services`, `staff_members`, `bookings`) with new columns rather than parallel tables. Add: `locations`, `coupons`, `wallet_ledger`, `reviews`, `notification_templates`, `subscription_plans`, `tenant_subscriptions`, `calendar_tokens`, `api_keys`, `custom_domains`.
- **No PHP runtime, no MySQL**: Cloudflare Workers cannot run PHP. Postgres + RLS replaces the PHP/MySQL access layer; RLS policies enforce per-tenant isolation that PHP did in code.
- **Workers-incompatible PHP deps** (Twilio PHP SDK, GuzzleHTTP, etc.) → replaced by `fetch`-based calls to provider REST APIs from server functions.
- **Cron**: pg_cron in Supabase hits `/api/public/cron/*` routes (HMAC-verified).
- **Each phase ships independently** with its own migration + UI; nothing is half-wired between phases.

## Estimate

Each phase is roughly 1–3 chat turns of focused work. Total ~25–35 turns to reach feature parity. We do **not** attempt multiple phases per turn — that's how regressions sneak in.

## Recommended start

Phase 0 + Phase 1 in the next turn (license/attribution is mandatory; booking engine is the product's core and extends what's already built).

After you approve this plan, reply "go" and I'll execute Phase 0 + Phase 1.

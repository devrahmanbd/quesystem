# Known Bugs & Issues

Tracked during the end-to-end walkthrough (owner → staff → user → admin).

## 🔴 Open

### B-006 — `anon` still holds a leftover `SELECT` grant on `public.profiles` (and `public.permissions`)
- **Severity:** P0 (limited — the permissive `using (true)` policy was already replaced with an authenticated-only policy, so rows are not readable in practice).
- **Origin:** migration `20260621123443` ran `grant select on public.profiles to anon;`.
- **Blocked by:** the database migration tool is disabled in this project's tool approval settings, so the `REVOKE` cannot be applied.
- **Fix to apply once enabled:**
  ```sql
  REVOKE SELECT ON public.profiles FROM anon;
  REVOKE SELECT ON public.permissions FROM anon;
  ```
- **Verify:** signed-out `select` on `profiles` / `permissions` must return a permission error, and dashboards for authenticated users must still load.

## ✅ Fixed / verified this session (audit pass)

### Supply chain
- `seroval` / `seroval-plugins` pinned to `^1.5.6` via `package.json` overrides, closing GHSA-mv8w-475r-vwqw (`fromJSON()` Promise resolver type confusion, vulnerable `<= 1.5.2`) pulled in transitively by `@tanstack/react-router`, `@tanstack/react-start`, and `@tanstack/router-plugin`. Dev server verified booting after the bump.

### P0/P1
- Deleted `src/lib/smtp.functions.ts` — `sendSmtpEmail` was an unauthenticated, unrated-limited open email relay with zero callers.
- `profiles` read policy replaced with an authenticated-only policy (grant revoke still pending, see B-006).
- `src/lib/forms.public.functions.ts` — monthly submission-quota window now computed with `Date.UTC` instead of local time.
- `src/lib/marketing-config.public.functions.ts` — errors are logged instead of silently swallowed when falling back to static config.

### P2–P4
- `src/routes/api/public/webhook.stripe.ts` — booking ownership is now derived from the database rather than trusted Stripe metadata; ids, fee, and provider are validated.
- `src/lib/pages.public.functions.ts` — `signMedia()` rejects unsafe/traversing storage keys.
- `src/routes/_authenticated/route.tsx` — added an `errorComponent` for the dashboard subtree.
- `src/routes/docs.index.tsx`, `src/routes/u.$slug.tsx` — added `head()` metadata (title, description, OG/Twitter).

### Known, accepted
- `booking.functions.ts` vs `bookings.functions.ts` naming is confusing but functional; rename deferred.
- Dashboard route guarding in `_authenticated/route.tsx` is UX-only; real enforcement stays in per-server-function auth checks and RLS.

## ✅ Fixed / verified this session

### Auth & shell
- Signup stuck on "check your inbox" → redirect to `/dashboard` when a session is returned (`src/routes/auth.tsx`).
- Duplicate `DashboardShell` on `/dashboard` → removed.
- Email auto-confirm enabled to streamline test signups.

### RLS & data API
- `has_role` / `is_company_member` now executable by `anon`/`authenticated` so public-page RLS evaluates.
- `bookings` INSERT policy added for `anon`.
- `createPublicBooking` switched to `supabaseAdmin` (PostgREST `RETURNING` requires SELECT, which anon lacks).
- `bookings` SELECT policy added for `authenticated` matching `auth.jwt() ->> 'email'` so customers can read their own history.

### Public site
- `/u/$slug` converted to a layout with `<Outlet />` + `u.$slug.index.tsx` so `/book` and `/$pageSlug` render.
- Public page + booking flow verified end-to-end.

### Timezone (was B-001)
- `companies.timezone` column added (default `UTC`).
- `getAvailableSlots` now interprets `staff_availability` wall-clock in the company timezone via `Intl.DateTimeFormat` offset trick. Verified.
- **Note:** Pre-existing bookings keep their original UTC scheduled_at; new bookings are correct.

### Staff portal (was B-002)
- Linked `staff_members.user_id` for Alex Stylist → owner test account.
- Verified `/staff` shows queue, weekly availability editor, profile form.
- Booking status update (`pending → confirmed`) persists.

### Admin (was B-003)
- Granted `super_admin` role to owner test account.
- `/admin` renders the Phase-5 placeholder.

### Customer "my bookings" (was B-004)
- New route `/account/bookings` (auth-required) lists every booking placed with the signed-in user's email — across all companies.
- New server fn `listMyCustomerBookings` (uses verified JWT email, RLS-scoped via new SELECT policy).

### Page CRUD + form submissions (was B-005)
- New `form` CMS block (registry + renderer + dashboard editor with field repeater).
- New `form_submissions` table with RLS (anon INSERT, members SELECT/UPDATE/DELETE), GRANTs, and `updated_at` trigger.
- Public submit server fn `submitForm` (uses `supabaseAdmin` since anon lacks SELECT for `RETURNING`).
- New dashboard tab `/dashboard/inbox`: filters by status, mark new→read on open, capture reply notes, "Open in email" mailto helper, delete.
- Page CRUD (create / edit / publish / view / unpublish / delete) verified earlier this session.

## 🟡 Pre-existing security-linter warnings (not regressions)
- `has_role` / `is_company_member` are `SECURITY DEFINER` and intentionally executable by anon/authenticated so RLS policies can call them. Accepted.
- One `WITH CHECK (true)` INSERT policy on `form_submissions` — required for anonymous form submission. Accepted; input is validated server-side by `submitForm`.
- "Leaked password protection disabled" — user-facing auth setting, surface to user if desired.

# Known Bugs & Issues

Tracked during the end-to-end walkthrough (owner → staff → user → admin).

## 🔴 Open

### B-004 — Customer "my bookings" view
- **Status:** No signed-in customer journey exists yet (bookings are anonymous).
- **Decision needed:** keep guest-only, or add a customer account + history page.

### B-005 — Page CRUD + form submissions round-trip
- **Where:** `dashboard.pages.tsx` ↔ public `/u/$slug/$pageSlug` form blocks.
- **Status:** Not yet driven end-to-end. Schema + routes exist; needs a walkthrough turn.

## ✅ Fixed / verified this session

### Auth & shell
- Signup stuck on "check your inbox" → redirect to `/dashboard` when a session is returned (`src/routes/auth.tsx`).
- Duplicate `DashboardShell` on `/dashboard` → removed.
- Email auto-confirm enabled to streamline test signups.

### RLS & data API
- `has_role` / `is_company_member` now executable by `anon`/`authenticated` so public-page RLS evaluates.
- `bookings` INSERT policy added for `anon`.
- `createPublicBooking` switched to `supabaseAdmin` (PostgREST `RETURNING` requires SELECT, which anon lacks).

### Public site
- `/u/$slug` converted to a layout with `<Outlet />` + `u.$slug.index.tsx` so `/book` and `/$pageSlug` render.
- Public page + booking flow verified end-to-end (B-005 still pending the dashboard reply leg).

### Timezone (was B-001)
- `companies.timezone` column added (default `UTC`).
- `getAvailableSlots` now interprets `staff_availability` wall-clock in the company timezone via `Intl.DateTimeFormat` offset trick. Verified: Glow Studio set to `America/New_York`, 09:00–17:00 business hours render correctly across UTC offsets.
- **Note:** Pre-existing bookings (rows created before the fix) keep their original UTC scheduled_at and may display at the old time. New bookings are correct.

### Staff portal (was B-002)
- Linked `staff_members.user_id` for Alex Stylist → owner test account.
- Verified `/staff` shows queue, weekly availability editor, profile form.
- Booking status update (`pending → confirmed`) persists.

### Admin (was B-003)
- Granted `super_admin` role to owner test account.
- `/admin` renders the Phase-5 placeholder. Tenant management UI itself is roadmap, not a bug.

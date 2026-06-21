# Known Bugs & Issues

Tracked during the end-to-end walkthrough (owner → staff → user → admin).

## 🔴 Open

### B-001 — Timezone: availability slots rendered as UTC
- **Where:** `getAvailableSlots` in `src/lib/booking.functions.ts`
- **Symptom:** Business hours stored as local time (e.g. 09:00–17:00) are emitted as UTC, so a viewer in UTC+7 sees the first slot at 02:00.
- **Fix:** Treat `staff_availability.start_time/end_time` as wall-clock in the company's timezone (`companies.timezone`), build slot timestamps with that zone, then serialize as ISO.

### B-002 — Staff portal journey unverified
- **Where:** `src/routes/_authenticated/staff.tsx`
- **Symptom:** No test pass yet for a staff member viewing their own schedule / accepting bookings.
- **Next:** Create `staff@test.local`, attach to Glow Studio via `company_members` + `staff_members.user_id`, walk the page.

### B-003 — Admin (super_admin) journey unverified
- **Where:** `src/routes/_authenticated/admin.tsx`
- **Symptom:** No verification that `admin@test.local` with `super_admin` role can list/manage companies.
- **Next:** Seed role, load `/admin`.

### B-004 — User booking history unverified
- **Symptom:** Anonymous booking write works, but a signed-in customer revisiting their bookings is not yet covered.

### B-005 — Page CRUD (dashboard/pages) reply/forms loop unverified
- **Where:** `src/routes/_authenticated/dashboard.pages.tsx` + public form submissions on `/u/$slug/$pageSlug`.
- **Symptom:** User reported "form section, forms reply from user dashboard" — round trip not yet validated end-to-end.

## ✅ Fixed during walkthrough
- Auth signup stuck on "check your inbox" → redirects to `/dashboard` when session returned (`src/routes/auth.tsx`).
- Duplicate `DashboardShell` wrapping → removed in `dashboard.index.tsx`.
- `has_role` / `is_company_member` not executable by anon/auth → granted.
- Anonymous booking INSERT blocked by RLS → policy added.
- Booking insert returning empty row (PostgREST `RETURNING` blocked by SELECT RLS for anon) → `createPublicBooking` now uses `supabaseAdmin`.
- `/u/$slug` child routes not rendering → converted to layout with `<Outlet />` + `u.$slug.index.tsx`.

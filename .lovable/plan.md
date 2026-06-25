# Subsystem Alignment Fix — P0 → P3

Goal: connect features that were built in isolation. Each fix is a small, verifiable change — no rewrites.

## P0 — Broken core (do first)

**1. Builder → Public site rendering**
- Extend `u.$slug.index.tsx` + `u.$slug.$pageSlug.tsx` to look up `builder_documents` (by `company_id` + `slug`) and render via the CMS renderer when no `pages` row exists.
- Add a `published` flag check and fall back to the existing `pages`/`page_versions` lookup.

**2. Theme block schema ↔ renderer schema**
- In `src/lib/builder-themes.ts` (theme block factories) map `heading → hero` (or `richText` with heading variant), `text → richText`, `button → cta`. Output blocks must match keys in `src/cms/blocks/registry.ts`.
- Add a one-time normalizer in `src/lib/builder.functions.ts` (`normalizeBlocks`) used both when seeding a theme and when reading legacy docs.

**3. RBAC enforcement on dashboard routes**
- Add a `usePermissions` gate in each `_authenticated/dashboard.*.tsx` route's component (or wrap in `<Gate permission="…">`). Map each route to a permission key (bookings.view, services.manage, payments.manage, etc.).
- Centralize the route → permission map in `src/hooks/use-permissions.tsx`.

## P1

**4. Microsoft calendar push**
- In `src/lib/calendar.functions.ts` `pushBookingToCalendar`, branch on `provider === 'microsoft'` and call the existing `calendar-msft.server.ts` helpers (same shape as Google branch).

**5. Bookings ↔ customer_accounts**
- Migration: add `customer_account_id uuid` to `bookings` referencing `customer_accounts(id)`, nullable, indexed.
- Backfill by `(company_id, email)`. On new booking insert (in booking server fn), resolve & set it when the booker is signed in.

**6. SMTP path used for notifications**
- In `src/lib/notifications.server.ts`, when tenant or platform has SMTP configured (via `getPlatformSetting` / `company_secrets`), call `sendSmtpEmail` from `src/lib/smtp.functions.ts` instead of Resend.

**7. Quota enforcement**
- In `staff.functions.ts`, `locations.functions.ts`, `media.functions.ts`, `newsletter.functions.ts` create handlers, call `enforceQuota(company_id, key)` from `quota.functions.ts` before insert; throw on overage.

## P2

**8. `template_key` honored by renderer**
- In `u.$slug.index.tsx`, if `companies.template_key` is set and no page exists, render the matching template from `builder_templates`.

**9. BrandStyle on sub-pages**
- Wrap `u.$slug.$pageSlug.tsx` content in `<BrandStyle company={…}>` (same as index).

**10. Form submission fan-out**
- In `forms.functions.ts` `submitForm`, after inserting `form_submissions`, also insert into `marketing_leads` (always) and `newsletter_subscribers` (if a consent checkbox field is true).

**11. Onboarding wizard hand-off**
- Extend `dashboard.onboarding.tsx` final step to: create a default builder site from the chosen template, seed branding (already), create a default `seo_meta` row.

## P3

**12. Workflow dispatcher coverage**
- Add `dispatchWorkflows(trigger, payload)` calls in `forms.functions.ts` (form_submitted) and `newsletter.functions.ts` (newsletter_subscribed). Existing booking dispatcher stays.

**13. CMS posts → seo_meta**
- In `cms.functions.ts` upsert, write/update an `seo_meta` row keyed by `(target_type='cms_post', target_id=post.id)`.

**14. OAuth & SMTP config via `getPlatformSetting`**
- Replace `process.env.GOOGLE_*`, `MICROSOFT_*`, `SMTP_*` reads inside server fns with `getPlatformSetting('...')` fallback to env. Keeps env as default but lets admins override per platform.

**15. CMS ↔ Pages ↔ Builder bridge**
- Add a thin `content_index` view (SQL view) unioning `cms_posts`, `pages`, `builder_documents` by `(company_id, slug, kind)`. Used by dashboard search and slug-collision checks in all three editors.

## Execution Order

P0 (3 fixes) → migration for P1.5 + P1 code → P2 → P3. Each fix lands in one or two files; I'll verify with the build between batches.

## Notes

- No new tables except #15 view and the `bookings.customer_account_id` column.
- All edits stay within existing files; no architectural rewrites.
- I'll batch parallel file reads/edits per fix.

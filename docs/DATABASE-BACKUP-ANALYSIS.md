# Database Backup vs. Codebase Analysis

**Snapshot analysed:** `database.backup` (PostgreSQL custom-format dump, produced by PostgreSQL 17.6)
**Method:** restored into two disposable local PostgreSQL 17.9 databases (`snap` without ACLs, `snap2` with ACLs preserved), then diffed against `supabase/migrations/*` and all `src/**` table/RPC references.
**No application code, live data, or migrations were changed while producing this report.**

---

## 1. Restore result

`pg_restore` exits with status 1 in the sandbox. Every error is an environment limitation, not backup corruption:

| Missing in sandbox | Effect on analysis |
| --- | --- |
| `pg_cron` extension + `cron` schema | `cron.job` rows could not be restored (read directly from the dump text instead) |
| `supabase_vault` extension + `vault.secrets` | vault rows unavailable |
| `vector` extension | no `vector`/`halfvec` columns exist in the snapshot anyway, so nothing was lost |

Extensions present in the snapshot: `citext`, `pg_stat_statements`, `pgcrypto`, `plpgsql`, `uuid-ossp`.

## 2. What the snapshot contains

| Object | Count |
| --- | --- |
| `public` tables | 145 |
| `public` views | 3 (`db_query_hotspots`, `published_pages`, `published_posts`) |
| `public` functions | 142 distinct names / 154 overloads |
| `public` non-internal triggers | 101 |
| Tables with RLS disabled | 0 |
| `auth.users` rows | 6 |
| `storage.objects` rows | 0 |
| Storage buckets | 1 (`database_export_11_09_26`) |

Data volume is a small seed/dev set: 22 tables hold rows (largest: `role_permissions` 84, `permissions` 48, `platform_settings` 27, `cms_posts` 8, `profiles` 6), and 123 `public` tables are empty.

## 3. Confirmed gaps (code expects something the snapshot does not have)

### 3.1 Blocking — will fail at runtime

1. **`media` storage bucket does not exist.** The snapshot has only `database_export_11_09_26`. All media code paths target a `media` bucket — `src/lib/media.functions.ts` (upload/delete/signed URLs) and `src/lib/pages.public.functions.ts:53-56` (`createSignedUrl`). Twelve `storage.objects` policies referencing the `media` bucket and its `cms/` prefix did restore, so only the bucket row itself is missing.
2. **`webhook_deliveries.dead_lettered_at` column is missing.** Actual columns: `id, webhook_id, event, payload, status_code, response_body, attempts, next_retry_at, delivered_at, error, created_at`. `src/lib/webhook-retry.server.ts:91-92, 229, 276-277, 329` reads and writes `dead_lettered_at`. (The sibling table `customer_webhook_deliveries` does have it — the column was added to the wrong table.)
3. **Enum `tenant_domain_cert_status` lacks `revoked`.** Values: `none, pending, issued, renew_failed`. `src/lib/domain-health.server.ts:155` writes `cert_status: "revoked"` → insert/update fails. `supabase/migrations/20260818000006_phase20_custom_domains.sql:29-42` intends `revoked` to be valid, so that migration's constraint/enum step did not land. Note `tenant_domain_status` (the domain status enum) *does* include `revoked`.
4. **Enum `app_role` lacks `admin`.** Values: `super_admin, owner, staff, workspace_admin, content_editor, marketing_manager`. `company_members.role` and `user_roles.role` are both `app_role`. `src/lib/integrations.functions.ts:23` authorises on role `"admin"` or `"owner"` — the `"admin"` branch can never match, so that guard silently narrows to owners only.
5. **Two tables referenced in code do not exist:**
   - `customers` — `src/lib/erasure.server.ts:287` (GDPR erasure sweep). The snapshot has no `customers` table; the likely intended target is the existing customer table used elsewhere.
   - `webhook_delivery_attempts` — `src/lib/admin.security-ops.functions.ts:163` and `src/routes/api/public/metrics.ts:197`. Both use `as never` casts, so TypeScript never caught it.
6. **View `role_assignments_view` is missing and cannot be created as written.** `supabase/migrations/20260819000012_security_superadmin_fix.sql:144-154` selects `ur.created_at`, but `public.user_roles` has only `id, user_id, role`. Re-running the migration fails with `column ur.created_at does not exist`.

### 3.2 Admin screens blocked by missing grants + missing policies

These tables have **RLS enabled, zero policies, and no `SELECT` grant to `authenticated`**, yet are queried through `context.supabase` (the signed-in user's identity, so RLS and grants both apply):

`abuse_reports`, `tenant_blocklists`, `api_keys`, `payment_disputes` — used by `src/lib/admin.moderation.functions.ts:89-120` and `src/lib/admin.security-ops.functions.ts:118-138`.

Result: super-admin moderation and security-ops dashboards return permission errors even for a legitimate super admin. Either add super-admin `SELECT` policies plus grants, or switch those specific reads to the admin client *after* `assertSuperAdmin` has passed.

Full list of tables with RLS on but no policies (15): `api_keys`, `booking_cancellation_delivery_controls`, `carding_velocity_config`, `company_settings`, `governed_developer_key_events`, `governed_developer_keys`, `inbound_webhook_events`, `invite_tokens`, `oauth_state`, `payment_attempts`, `payment_disputes`, `rate_limits`, `sso_configs`, `step_up_confirmations`, `user_sessions`. The remainder of these are only touched by `*.server.ts` service-role paths, where "no policy, no grant" is the correct deny-by-default posture — leave them as they are.

### 3.3 Scheduled jobs

`cron.job` in the dump has 3 active jobs:

| jobname | schedule | command |
| --- | --- | --- |
| `mark-abandoned-checkouts` | `*/5 * * * *` | `select public.mark_abandoned_checkouts()` |
| `que-rate-limit-cleanup` | `17 * * * *` | `SELECT public.cleanup_rate_limits(interval '2 days')` |
| `purge-trashed-pages` | `41 4 * * *` | `SELECT public.purge_trashed_pages()` |

**Missing:** `purge-stale-content-autosaves`, scheduled by `supabase/migrations/20260904091130_phase_c_post_ops_cron.sql:59`. Its guarded `PERFORM cron.schedule(...)` block was skipped, so `purge_stale_autosaves()` never runs and `cms_post_versions` autosaves accumulate forever. Scheduling requires `pg_cron` privileges.

### 3.4 Generated types are stale — this is the source of the admin/CMS type errors

`src/integrations/supabase/types.ts` declares 143 tables; **29 tables that exist in the database are absent from it**:

`api_key_abuse_log`, `api_key_usage`, `api_keys`, `backup_health_config`, `booking_cancellation_delivery_controls`, `booking_cancellation_work`, `carding_velocity_config`, `company_settings`, `customer_webhook_deliveries`, `customer_webhook_subscriptions`, `drill_results`, `embed_allowlist`, `embed_analytics`, `erasure_requests`, `integration_health_status`, `invite_tokens`, `mfa_secrets`, `oauth_tokens`, `partner_abuse_queue`, `partner_apps`, `partners`, `payment_attempts`, `payment_disputes`, `recovery_codes`, `security_events`, `sso_configs`, `step_up_confirmations`, `user_sessions`, `wal_archive_state`.

This is why 23 call sites use `from("x" as never)` — and why the two genuinely non-existent tables in §3.1(5) went unnoticed. Regenerating types is the highest-leverage single fix: it removes the casts and turns the remaining schema mismatches into compile errors.

## 4. Corrections to earlier assumptions

- **`media` is not a missing table** — it is a storage bucket (see §3.1(1)).
- **`published_pages` is not a missing table** — it is a restored view.
- **`api_key_usage` is not partitioned** in the snapshot (`relkind = 'r'`), so the earlier "missing `api_key_usage_2026_08` partition" is a non-issue; the flat table restored with its own sequence.
- **Storage access policies did restore** (12 `storage.objects` policies). The privileged gap is the bucket row, not the policies.

## 5. Remediation order

1. Regenerate `src/integrations/supabase/types.ts` from the live schema, then remove the `as never` casts and fix whatever compile errors surface.
2. Create the `media` storage bucket (private, with the existing policies) — nothing media-related works until then.
3. `ALTER TABLE public.webhook_deliveries ADD COLUMN dead_lettered_at timestamptz;`
4. `ALTER TYPE public.tenant_domain_cert_status ADD VALUE 'revoked';`
5. Decide the `admin` role question: either `ALTER TYPE public.app_role ADD VALUE 'admin'`, or change `src/lib/integrations.functions.ts:23` to the roles that actually exist (`workspace_admin`/`super_admin`). Changing the code is safer than widening the enum.
6. Point `erasure.server.ts` at the real customer table; create `webhook_delivery_attempts` or repoint those two reads at `webhook_deliveries`.
7. Fix `role_assignments_view`: either add `created_at` to `user_roles` or drop `role_assigned_at` from the view.
8. Add super-admin `SELECT` policies + grants for `abuse_reports`, `tenant_blocklists`, `api_keys`, `payment_disputes`, or move those reads to the admin client behind `assertSuperAdmin`.
9. Schedule `purge-stale-content-autosaves` (needs `pg_cron` privileges).
10. Seed the empty configuration tables the app reads on first paint: `company_settings`, `content_settings`, `seo_settings`, `feature_flags`, `notification_templates`, `nav_menus`, `custom_roles`.

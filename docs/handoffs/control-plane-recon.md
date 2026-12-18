# QUE Platform Control Plane — Wave 1 recon + foundations

- Date: 2026-12-19. Branch: `muse/platform-control-plane` from `origin/main`
  `12078d38` (merge PR #81 observability walkthrough; before it #80 part-2
  role security audit, #79 residual UI, #78 legacy MFA retirement).
- Open PRs at recon time: **0** (GitHub API, token used server-side only).
- Migrations in repo: **206** `.sql` files, latest
  `20261218160000_part2_role_security_hardening.sql`. Production ledger is
  206 per the owner brief — but do not assume set-equality without the
  ledger check at deploy time; nothing in this wave applies migrations.
- Scope guardrails honoured: no production deploy/mutation, no secrets
  changes, Stripe/booking payments stay parked/fail-closed, no infra
  config changes, Codex-owned files (`docs/handoffs/codex.md`) read-only.

## What exists today, structurally

- `/root` (`src/routes/_authenticated/root.tsx`, 1,931 lines) is the only
  live platform console: one route, 11 tabs via `?tab=` — tenants, support,
  plans, matrix, commission, payouts, testimonials, settings, audit,
  observability, backups. Gate: `checkIsAdmin` (role + email allowlist +
  AAL2, `mfaRequired` probe for step-up direction).
- `src/components/root-shell.tsx` wraps it with grouped nav
  (Control/Commercial/Governance/Operations) but the nav is partly
  decorative: "Command center" and "Tenants" both go to `tab=tenants`;
  "Access & security" and "System settings" both go to `tab=settings`;
  support/matrix/commission/testimonials tabs have no nav entry; the
  header "Healthy" pill and "Production boundary active" are hardcoded,
  not measured. `UsersRound` is imported unused.
- Legacy `/admin/*` child routes (system, db-health, dr, embed,
  experiments, experiments-config, hardening-gate, integrations,
  moderation, partner-ecosystem, retention, security, security-overview,
  sso, webhooks, erasure) are children of `admin.tsx`, whose `beforeLoad`
  redirects authenticated users to `/root` and which renders no `<Outlet>`
  — they are unreachable dead routes. Sole exception:
  `admin_.permissions.tsx` (layout escape, live). Their server functions
  are mostly live and AAL2-gated; the pages are not reachable.
- Lists fetch everything and slice client-side (`listTenants` no limit +
  `usePagination`/`TablePager`); `listAuditLog`/`listPlatformErrors` cap
  at 100 with no filters or pagination. Tenant plan cell bug is documented
  in-place: `listTenants` returns subscriptions as an object, the panel
  only reads the array shape, so current plan never displays.

## Security boundary — the Wave 1 finding

The 47 enumerated super-admin functions (auth-ingress test) carry
auth + active-session + AAL2 middleware, but the in-handler role check was
hand-rolled per module and only `admin.functions.ts` also enforced the
email allowlist. Worse, several live super-admin surfaces had **no AAL2
and no allowlist at all** (has_role only):

| Module | Functions | AAL2 before Wave 1 |
|---|---|---|
| `platform-settings.functions.ts` | list/upsert/delete/seed/testAi (service-role writes, secret values masked on read) | **none — fixed in Wave 1** |
| `system-updates.functions.ts` | enqueue update/rollback/backup/restore, deploy audit (11 fns) | none |
| `ai/gateway.functions.ts` | gateway models, company credits/keys (12 fns) | none |
| `ai/conversation.functions.ts` | support sessions/takeover/notes (11 fns) | none |
| `tickets.functions.ts` | support ticket list/update/recovery email | none |
| `time-machine.functions.ts` | snapshots/vault metrics (backups tab) | none |
| `observability.functions.ts`, `backup.functions.ts`, `admin.security-ops`, `admin.erasure`, `payments-accounts` (commission/payout), `retention`, `experiments*`, `admin.moderation/partner/security` | various | AAL2 yes, allowlist no |

DB layer is stronger than the app layer here: migration
`20261216100000` denies AAL1 super-admin Data API access (two boolean
discovery RPCs excepted), so direct PostgREST is covered; the gap is
server functions using the caller's client at AAL1 or a non-allowlisted
super_admin row. Wave 1 fixes the pattern and the worst module
(platform settings); migrating the rest is Wave 2 work, module by module,
each with its middleware chain added to the auth-ingress pin list.

## Module inventory

Status key: implemented = usable end-to-end today; partial = real backend
or UI but incomplete/unreachable/unpaginated; missing = no surface.

### Overview — missing
No platform overview/command center. Default tab is Tenants; shell
"Command center" is a duplicate Tenants link; health pill is hardcoded.
No aggregate stats function exists (tenant/user/booking counts, error
rate, backup freshness). Needs: one read-only aggregate server fn over
existing tables (companies, bookings, platform_errors, backup_runs,
support_tickets/conversation_sessions) with honest unavailable states —
no fabricated revenue (no settlement source; Stripe parked).

### Tenants — partial
Implemented: `listTenants`, `setTenantSuspension` (reason), `setTenantPlan`
(upsert subscription), audit rows. Missing: search/filter/server
pagination, tenant detail (owner, members, locations, usage vs plan,
bookings, wallet, domains), create/delete tenant, impersonation policy
(deliberately absent — needs owner decision, not a default), plan cell
display bug above. Schema: `companies` has suspension + `quota_locked_at`
+ `payments_enabled`/`kyc_status`; no tenant lifecycle status beyond
suspended/published.

### Users & Teams — missing (backend fragments)
No user list/detail surface. Fragments: `adminRevokeUserSessions`
(wired, tested, no UI — its own comment names the missing surface),
`user_roles`, `company_members` (role), `staff_members`,
`customer_accounts`, `profiles` (display only), team invitations
(`team-invitations.functions.ts` issue/accept via RPCs, owner-scoped),
SCIM admin (`scim-admin.server.ts`, auth.admin list/create/ban).
Auth users live in GoTrue, not a public table — a users module needs a
service-role list/detail fn with strict projection (no credential
columns; part-2 audit just hardened those) + role grant/revoke with
audit + self-target refusal, mirroring `adminRevokeUserSessions`.

### Plans — implemented (with caveats)
`listAllPlans`/`upsertPlan`/`deletePlan` + Plans panel + `plan-matrix.tsx`
(feature catalog over plan columns + `features` jsonb). Caveats: delete
is hard delete (FK from subscriptions presumably blocks in-use plans —
verify error UX), no plan versioning/grandfathering, matrix `num:` cells
coerce quotas to 0/≥1 losing exact values on toggle, `stripe_price_id`
present but Stripe parked. Public `listPlans` is unauthenticated by
design (pricing page).

### Subscriptions — partial
Only `setTenantPlan` (status forced `active`, upsert on company_id) and
tenant-own `getMySubscription`. No admin list/detail, no status lifecycle
(trial/past_due/cancelled), no period/trial editing, no history.
`subscriptions` columns exist for all of it (`status`,
`current_period_start/end`, `trial_ends_at`, `cancel_at_period_end`,
stripe ids). No subscription_events/history table — plan changes are
only in `audit_log` metadata.

### Promotions — missing at platform level
`coupons` is tenant-scoped (`company_id` NOT NULL shape; tenant CRUD in
`payments.functions.ts` validate/redeem/list/upsert/delete). No platform
promotions (plan discounts, trial extensions, promo codes for QUE
billing), no `coupon_redemptions` table. Platform promos should not
reuse tenant coupons; needs its own table + redemption ledger if built.

### Finance — partial, parked by decision
Commission settings (`platform_payment_settings`) + payouts list/record
(`payouts` + non-transactional `wallet_ledger` insert, documented in
code) + `wallet-balance.server.ts` balance semantics (earning net,
refund/domain/payout counted, `adjustment` gated/undefined). No admin
wallet/ledger browser, no per-tenant finance view, no revenue reporting
(no settlement source — must stay honestly unavailable). Stripe parked:
`openBillingPortal`/checkout fail closed. Control plane must not enable
payments; finance wave = read-only ledger/payout reconciliation +
atomic payout RPC proposal only.

### Activity / Audit — partial
`listAuditLog` = latest 100, no filters/search/pagination/export, no
actor resolution. Writers were inconsistent: admin mutations inserted
audit rows ignoring insert errors; content audit
(`audit.server.ts` `recordContentAudit`) is fail-closed with a closed
vocabulary. Wave 1 adds `recordAdminAudit` fail-closed for control
plane. `audit_log` has no company_id/reason/before/after columns
(metadata convention). No tamper-evidence on audit_log (security_events
has chain_hash; audit_log does not).

### Security — partial
Strong fragments, no unified surface: `admin.security-ops.functions.ts`
(counts + recent security_events/abuse/blocklists), `admin.security`
listSecurityEvents, moderation (abuse reports/blocklist), erasure
(`admin.erasure` request/confirm/execute + `erasure_requests`),
permissions matrix (`/admin/permissions` live, role_permissions +
custom roles), `security-events.server.ts` (closed vocabulary, chain
hash, retention). Pages mostly unreachable (dead /admin children).
Missing: security event browser with filters, session management UI,
MFA posture per admin, allowlist visibility.

### Support — partial
Support AI tab is real: `support-moderation-panel.tsx` over
`conversation_sessions`/`conversation_messages` (takeover, triage,
notes, realtime chime, RLHF export). Ticket systems exist twice:
`support_tickets` (platform) and `tenant_tickets` (per-company) via
`tickets.functions.ts`, with no control-plane UI. Support fns lack
AAL2/allowlist (above).

### Observability — implemented (narrow)
`observability-panel.tsx` + `observability.functions.ts`:
platform_observability settings (Sentry/Grafana/Prometheus/GTM),
platform_errors latest 100, 24h error metrics by level, client error
beacon with scrubbing. Missing: filters/pagination, error detail/grouping,
HTTP metrics surface in root (exists server-side from PR #81), alerting
state. `saveObservability` writes a scrape token via caller client —
check column-level grants before widening access.

### Infrastructure — partial / unreachable
`admin.system` (521 lines), `admin.db-health`, `admin.integrations`,
`admin.webhooks`, `admin.sso`, experiments, hardening-gate pages are
dead routes; backing fns (`system-updates`, `db-hotspots`,
`integration-health`, governed DR health) are live but several lack
AAL2/allowlist — `system-updates` can enqueue update/rollback/restore,
the highest-risk gap after platform settings. `feature_flags` table
exists with zero code references. No infra changes in this programme;
wave = gate + surface read-only status, never new deploy controls
without explicit owner approval.

### Backups / DR — partial, read-only by design
Backups tab = recorded evidence only (`backups-panel.tsx`,
time-machine snapshots/vault metrics); execution fns retired
(`backup.functions.ts` returns retired-operation), scripts run on host.
`backup_runs` table exists. Panel copy claims "No WAL archiving is
configured" — stale vs production WAL archiving (7-day retention per
ops memory); copy must be corrected from measured state, not asserted.
Missing: backup freshness/RPO from `backup_runs` + host timer evidence,
restore-drill history surface.

### Platform Settings — implemented, was under-gated
Settings tab: `platform_settings` CRUD + catalog + seed + AI connection
test + gateway panel. Wave 1 adds AAL2 + allowlist. Caveats: secret
values masked on read but writable; no audit rows on setting changes
(add in Wave 2 via `recordAdminAudit`, key name only, never value);
catalog vs DB drift possible; infra/bootstrap keys correctly excluded.

## Schema reference (exact names, from generated types)

- Tenancy: `companies(id, owner_id, slug, name, …, is_published,
  timezone, default_currency, is_suspended, suspended_at,
  suspended_reason, payments_enabled, kyc_status,
  default_payment_provider, quota_locked_at, custom_domain*)`,
  `company_members(id, company_id, user_id, role, created_at)`,
  `staff_members(id, company_id, user_id, display_name, title, bio,
  avatar_url, sort_order, location_id, is_active, …)`,
  `customer_accounts(id, user_id, company_id, email, display_name,
  phone, …)`, `locations(id, company_id, name, timezone, is_active, …)`.
- Identity/roles: `user_roles(id, user_id, role)`,
  `custom_roles(id, company_id, name, …)`,
  `user_custom_roles(user_id, custom_role_id, assigned_at)`,
  `permissions(key, category, description)`,
  `role_permissions(role, permission_key)`,
  `profiles(id, display_name, avatar_url, …)`. Auth users: GoTrue only.
- Commercial: `plans(id, code, name, price_cents, currency, features,
  max_*/allow_* quotas+flags, billing_interval, trial_days,
  stripe_price_id, is_active, sort_order, …)`,
  `subscriptions(id, company_id, plan_id, status, current_period_*,
  trial_ends_at, cancel_at_period_end, stripe_*)`,
  `coupons(id, company_id, code, discount_type, discount_value,
  max_uses, used_count, expires_at, is_active)`,
  `wallet_ledger(id, company_id, booking_id, kind, amount_cents,
  currency, provider, gross_cents, platform_fee_cents,
  net_to_tenant_cents, payout_id, payout_status, external_ref)`,
  `payouts(id, company_id, provider, amount_cents, commission_cents,
  net_cents, currency, status, paid_at, …)`,
  `platform_payment_settings(id, provider, commission_bps,
  commission_flat_cents, min_fee_cents, enabled)`,
  `payment_accounts(id, company_id, provider, mode, account_id,
  credentials, charges_enabled, payouts_enabled, …)` — credentials
  column: never project into control-plane lists.
- Governance: `audit_log(id, actor_id, action, target_type, target_id,
  metadata, created_at)`, `security_events(id, tenant_id, event, actor,
  severity, payload, ip, user_agent, correlation, chain_hash,
  created_at)`, `platform_errors(id, occurred_at, level, source,
  message, stack, url, user_id, company_id, context)`,
  `erasure_requests(id, tenant_id, request_type, subject_email,
  subject_id, status, confirm_token*, requested/confirmed/completed_at,
  rows_affected, tables_touched, notes)`, `abuse_reports`,
  `tenant_blocklists`.
- Support: `conversation_sessions(id, company_id, channel, status,
  priority, agent_paused, takeover_by, internal_notes, …)`,
  `conversation_messages(id, session_id, company_id, role, sender_id,
  content, …)`, `support_tickets(id, user_id, contact_email, subject,
  message, category, status, priority, assigned_to, admin_notes, …)`,
  `tenant_tickets(id, company_id, created_by, assigned_to, subject,
  body, status, priority, customer_email, …)`.
- Platform: `platform_settings(key, value, is_secret, category,
  description, updated_by, …)`, `platform_observability(id boolean PK,
  sentry_*, grafana_*, prometheus_*, tracking_enabled, gtm_container_id,
  updated_by)`, `backup_runs(id, stamp, status, bytes, sha256,
  object_key, destinations, error_message)`, `feature_flags(id, key,
  value, company_id)`, `experiments(id, key, enabled, variants)`,
  `system_updates(id, target_tag, status, requested_by, kind, …)`,
  `integration_health_status`, `job_queue`.
- 148 tables total in generated types. No `coupon_redemptions`, no
  `subscription_events`, no platform-promo, no admin-notes/impersonation
  tables.

## Proposed migrations (additive, production-safe; none in Wave 1)

All: `IF NOT EXISTS` where applicable, no destructive alters, RLS
super-admin-only or service-role-only, applied only under explicit
release approval with ledger set-equality check. Names are proposals
with placeholder timestamps to assign at authoring time.

1. `*_control_plane_audit_indexes.sql` — indexes on
   `audit_log(created_at DESC)`, `audit_log(actor_id, created_at DESC)`,
   `audit_log(target_type, target_id)`, `security_events(created_at
   DESC)`, `platform_errors(occurred_at DESC)`, `companies(created_at
   DESC)` if absent. Read-path only; zero behaviour change.
2. `*_subscription_events.sql` — append-only `subscription_events(id,
   company_id, subscription_id, actor_id, event, from_plan_id,
   to_plan_id, from_status, to_status, reason, metadata, created_at)`,
   service/super-admin write via RPC only. Backfill: none (history
   starts at apply; audit_log keeps prior record).
3. `*_admin_mutation_rpcs.sql` — SECURITY DEFINER RPCs that make
   mutation+audit atomic for the highest-risk writes first:
   tenant suspension, tenant plan change, payout record (+wallet
   ledger). Authorization inside the boundary (super_admin + AAL2
   claim check), no EXECUTE to anon, authenticated only. This is the
   transactional-audit end state; `recordAdminAudit` is the interim.
4. `*_platform_promotions.sql` — only if owner approves promotions:
   `platform_promotions` + `platform_promotion_redemptions`, distinct
   from tenant `coupons`. Do not build speculatively.
5. `*_support_ticket_indexes.sql` — status/priority/created indexes for
   `support_tickets` + `tenant_tickets` if the support wave lands.
6. Explicitly NOT proposed: impersonation tables, feature-flag
   expansion, wallet `adjustment` semantics, anything enabling
   Stripe/payments, audit_log column surgery (metadata convention is
   sufficient; add generated columns only if query patterns demand).

## Server-function module plan

New code lives under `src/lib/control-plane/` (Wave 1: `super-admin.server.ts`,
`admin-audit.server.ts`, `pagination.ts`). Per-module files as waves land:
`overview.functions.ts`, `tenants.functions.ts`, `users.functions.ts`,
`subscriptions.functions.ts`, `finance.functions.ts` (read-only),
`activity.functions.ts`, `security.functions.ts`, `support.functions.ts`.
Existing modules migrate in place (observability, platform-settings,
payments-accounts, admin.*) rather than being duplicated. Every module:
middleware `[requireSupabaseAuth, requireActiveSession, requireAal2]` +
`assertSuperAdmin(context)` + `pageInputSchema` lists + `recordAdminAudit`
on mutations + entry in the auth-ingress AAL2 pin list. UI: keep `/root`
tab shell short-term, fix shell nav to real tabs only (remove duplicate
labels, add support/matrix/commission, replace hardcoded Healthy with
measured state or remove it); split root.tsx panels into
`src/components/admin/*` as each module is touched. Dead `/admin/*`
routes: delete or resurrect per module — never leave both.

## Security boundary plan

Common boundary = auth + active session + AAL2 middleware +
`assertSuperAdmin` (role + allowlist). Wave order: (1) done —
admin.functions + platform-settings; (2) system-updates, gateway,
conversation/support, tickets, time-machine (add AAL2 + allowlist);
(3) observability, backup, security-ops, erasure, moderation, partner,
retention, experiments, payments-accounts commission/payout (allowlist
only); (4) permissions.functions super-admin paths. Each step updates
the 47-function pin count deliberately. `checkIsAdmin` stays the only
AAL1-reachable probe. Client copy of allowlist in `auth.tsx` is routing
only. No new service-role usage without strict projection; never return
`payment_accounts.credentials`, secret setting values, or credential
columns. Money/role mutations graduate to atomic RPCs (migration 3).

## Risks

- Allowlist tightening can lock out a legitimate super_admin whose email
  is not listed — that is the intent, but each wave must name the
  affected surface; root UI already required allowlist, so Wave 1
  changes no reachable-UI behaviour. API-only callers of
  platform-settings at AAL1 will now get 403/step-up — intended.
- Fail-closed audit: if `audit_log` insert is denied by RLS for the
  caller client, admin mutations now report failure after applying.
  Verify on staging/disposable stack before release; atomic RPCs remove
  the class.
- Root.tsx is a 1,931-line single file; parallel waves editing it will
  conflict — sequence panel extraction first in Wave 2.
- Dead /admin routes + live backing fns invite "it exists" claims;
  treat pages as missing until reachable and screenshot-verified.
- Stale copy (WAL claim, Healthy pill) misleads operators; measured or
  removed, never asserted.
- Production ledger 206 vs repo 206 is a count, not set-equality proof.

## Wave 1 foundations committed

- `src/lib/control-plane/super-admin.server.ts` — allowlist (single
  source), `getSuperAdminAccess` probe, `assertSuperAdmin` (AAL2 +
  role + allowlist, fail-closed).
- `src/lib/control-plane/admin-audit.server.ts` — `recordAdminAudit`
  fail-closed, action-name validation, secret-key redaction.
- `src/lib/control-plane/pagination.ts` — `pageInputSchema` (page/
  pageSize≤100/search), `pageRange`, `paginatedResult`, `ilikePattern`.
- Wiring: `admin.functions.ts` uses common guard + audit (local
  whitelist/assertAdmin deleted); `platform-settings.functions.ts`
  gains AAL2 middleware + common guard on all 5 functions.
- `tests/unit/control-plane-foundations.test.ts` — 12 tests.
- Nav: deliberately unchanged — no dead nav added, duplicates flagged
  above for Wave 2 shell fix with real destinations only.


---

# QUE Platform Control Plane — final state (Wave 5, 2026-12-19)

Branch `muse/platform-control-plane`, synced with `origin/main`
`584bd06a` (PR #82 Stitch docs, docs-only; merge clean, no conflicts).
Production remains `12078d38` until owner release approval + migration
apply window. Nothing in this programme deployed to production,
mutated production data, changed secrets/infra, or enabled
Stripe/booking payments (parked, fail-closed).

## What shipped (15 modules in `/root?tab=`)

Control: Overview, Tenants, Users & Teams. Commercial: Plans &
Entitlements (incl. plan matrix + version history), Subscriptions &
Billing, Promotions & Coupons, Finance & Reconciliation, Testimonials.
Governance: Activity & Audit, Security & Access, Support & Customers
(tickets + AI sessions). Operations: Observability & Incidents,
Infrastructure & Health, Backups & DR, Platform Settings.
Nav registry: `src/components/admin/root-nav.ts` (legacy tab aliases
preserved). Every control-plane server function: auth + active session
+ AAL2 middleware + `assertSuperAdmin` (super_admin role AND code
allowlist in `src/lib/control-plane/super-admin.server.ts`);
auth-ingress AAL2 pins: 128. Mutations are reason-required and audited
fail-closed (`recordAdminAudit`); tenant suspension/plan, subscription
status, entitlement overrides/onboarding, promotion redemption and
ledger recording are atomic RPCs (mutation + event + audit in one
transaction).

## Migrations (authored, NOT applied to production)

Apply in filename order, only under explicit release approval:
`20261219010000` admin search indexes ·
`20261219020000` subscription_events + plan_versions ·
`20261219030000` platform_promotions + redemptions + redeem RPC ·
`20261219040000` platform_financial_ledger (immutable, reversal-only) ·
`20261219050000` admin mutation RPCs ·
`20261219060000` support_ticket_notes ·
`20261219070000` tenant_entitlement_overrides + onboarding records ·
`20261219080000` platform_incidents + notes.
All additive; no destructive alters; RLS super-admin/service-role only;
no EXECUTE to anon on mutation RPCs.

### Deploy-window apply instructions (release approval required)

1. Verified backup + isolated restore check first (existing runbook).
2. Ledger set-equality BEFORE applying: production ledger versions vs
   repo `supabase/migrations/*.sql` filename prefixes must differ by
   exactly the eight `20261219*` files above (repo total 214). If the
   diff is anything else, stop — do not blind-replay.
3. Apply the eight in order in one window; record each in the ledger
   as applied (never apply code first: panels degrade to honest
   `unavailable` states pre-migration, but RPC-backed mutations need
   the schema).
4. Post-apply verification queries (expect: ledger count 214, last
   version `20261219080000`, all eight tables present, RPCs present
   with no anon EXECUTE):

   ```sql
   select count(*), max(version) from supabase_migrations.schema_migrations;
   select table_name from information_schema.tables
    where table_schema='public' and table_name in
    ('plan_versions','subscription_events','platform_promotions',
     'platform_promotion_redemptions','platform_financial_ledger',
     'support_ticket_notes','tenant_entitlement_overrides',
     'tenant_onboarding_records','platform_incidents',
     'platform_incident_notes') order by 1;
   select proname, has_function_privilege('anon', oid, 'EXECUTE') as anon_exec
     from pg_proc where pronamespace='public'::regnamespace and proname in
    ('redeem_platform_promotion','record_platform_ledger_entry',
     'admin_set_tenant_suspension','admin_set_tenant_plan',
     'admin_set_subscription_status','admin_grant_entitlement_override',
     'admin_revoke_entitlement_override','admin_upsert_tenant_onboarding');
   ```

5. Deploy the merged main build, then smoke `/root` as the allowlisted
   AAL2 super admin (all 15 tabs), AAL1 step-up denial, and one
   audited mutation readback in `audit_log`.
6. Rollback: code rollback is safe (panels degrade); the migrations
   are additive and need no down-migration for a code rollback. Do
   not drop the new tables to roll back — they may hold audit/event
   history from the window.

## Wave 5 disposable verification (loopback only)

Disposable Supabase + app (phase01 harness, ports 3422/57421):
full chain applied, ledger 214/214, last `20261219080000`.
Seeded super admin `admin@qubickle.com` enrolled TOTP in the
disposable DB (AAL2); tenants/users/plans/subscriptions/promotion/
support/incident/ledger data seeded and walked in the UI with DB
readbacks: overview aggregates; tenant search/detail/suspend/
unsuspend/plan (snapshot 2900)/override/onboarding; user
detail/membership add+role change/suspend/reactivate/revoke
sessions/erasure start/membership remove; plan create, pricing
change → version 2 (1234→2345, grandfathering notice), archive/
activate; subscription past_due→active via RPC with
`subscription_events`; promotion create, redeem, per-tenant limit
rejection, idempotent replay (same key → `idempotent_replay:true`,
redemption count unchanged); finance USD+CAD ledger entries,
reconciliation, immutability (UPDATE/DELETE rejected by guard);
activity search + detail; security AAL1 step-up denial, non-admin
403, merchant conversation own-company takeover allowed /
other-company denied with no state change; support assign/note/
resolve; incident open→investigating→resolved with append-only
history; infrastructure/backups/settings truthful measured/
unavailable states. Audit log readback: 28+ rows across all
mutation actions. Screenshots: `docs/evidence/control-plane-wave5/`
(15 tabs desktop, 5 mobile; all tabs also verified mobile 390px,
zero horizontal overflow, zero console errors).

Defects found in Wave 5 and fixed at cause:
1. Sidebar health/sign-out card overlapped Operations nav (absolute
   positioning) — flex column, nav scrolls, footer in flow.
2. Mobile admin tables squeezed/clipped — `min-w-[720px]` inside
   existing `overflow-x-auto` wrappers.
3. User detail unavailable: zod `.uuid()` rejects Postgres-valid
   seeded ids (44444444-…) → shared `idSchema` (uuid shape); and
   `security_events.actor` is jsonb `{user_id}` — filter is now
   `actor->>user_id` (also in Activity actor filter).
4. **Mutation failures masqueraded as success**: TanStack
   `useServerFn` resolves a thrown `Response` as a success value, so
   panels showed e.g. "Redemption recorded: undefined" on a 400
   limit error and "Plan saved" on a rejected pricing change. All
   control-plane business errors are now `Error` (auth boundary
   keeps Response 403); source-pin test prevents regression.
   Merchant support mutations likewise surface errors, and the
   merchant session list now includes owned companies (owner
   without a membership row saw no dialogues).

Checks: unit 4241 passed / 9 skipped; lint 0 errors / 46 warnings;
tsc 161 baseline errors, 0 in changed files; hardening 65/65;
`build:node` exit 0. Release Validation exact-head gate + merge
recorded in the PR / `docs/handoffs/muse.md`.

## Honest unavailable states / external dependencies

- Stripe/booking payments parked: no provider revenue, MRR/ARR,
  invoices, disputes, provider fees, cash/bank balance — all shown
  Unavailable, never estimated. Manual/beta subscriptions labelled.
- Email health / notification delivery: no provider feed in console.
- Host CPU/memory/disk and API latency: no signal reaches the
  console (Grafana/Loki links only when configured).
- Sentry/Grafana/Prometheus/GTM: unconfigured until owner sets them
  in Observability settings; scrape token absent by default.
- Backups: recorded `backup_runs` evidence only; no restore/deploy
  controls in the console by design.
- MFA factor counts for non-admin users: unknown (GoTrue admin API
  does not expose factor lists per user in this projection).
- Admin email change: unavailable by design (verified GoTrue
  double-confirm flow only). Super-admin assignment: reviewed
  code/DB operation, not a console action. Impersonation: absent
  by design (needs owner decision).
- AI gateway: unconfigured in disposable (`AI_GATEWAY_URL` unset);
  settings panel reports that truthfully.

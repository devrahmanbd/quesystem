# QUE Phase 01 production deploy checklist — refreshed 2026-12-16 (PR #63 integrated)

This checklist authorizes nothing by itself. Production deployment and
production migration application still require explicit owner release approval.
No step below has been executed against production by the closeout work.

## Pinned state at refresh

- Main: `3d4689741b773ddab87778f9287acc7e63656c92` (PR #63 merge commit; candidate
  `3c230c39c27738864e9dbb992ae9659ea0ac333d` qualified exact-head, then
  merged pinned; merge SHA requalified). Phase 01 release candidate:
  **GO** — Release Validation
  [49811729865](https://github.com/devrahmanbd/quesystem/actions/runs/49811729865)
  16/16 on the candidate and
  [49813696244](https://github.com/devrahmanbd/quesystem/actions/runs/49813696244)
  16/16 on main `3d468974` (war-game job not counted as evidence);
  gated Playwright 526 expected / 0 unexpected / 1 flaky / 0 skipped on
  both; Phase 01 acceptance three fresh-stack runs 10/0/0 with 10/10 DB
  readbacks on the candidate lineage and again on main; full migration
  replay 202/202 with ledger exactly matching the repo set on a fresh
  disposable Supabase (Postgres 17.6). PR #70 (E2E MFA-setup fix) is
  integrated into PR #63 and closed. Contract state:
  `docs/handoffs/contract-matrix.md`.
- Production: December 7 beta `3dc3dd6478d60c41bdbd2758b38c6bb438aa933c`,
  health OK, unchanged. Production deployment: **NO-GO** until the owner
  inputs and release window below are complete.
- Re-pin the exact target SHA and re-diff migrations at deploy time; this
  snapshot does not govern if main has moved.
- **PR #63 is merged.** Its three migrations are in the main chain and in
  the apply set below as items 20-22:
  `20261216100000_postgrest_super_admin_assurance` (DB-layer AAL2 for
  direct PostgREST super-admin access),
  `20261216110000_preserve_released_waitlist_location` (Recovery lock
  order: waitlist entry -> source booking FOR SHARE -> slot advisory lock
  -> released-slot row FOR UPDATE), and
  `20261216120000_lifecycle_operation_identity` (one operation ID names
  one booking+actor+payload; conflicting reuse is a deliberate
  `booking_*_operation_conflict` 23505, never a raw unique-index error or
  silent replay). The PostgREST hook + gateway verification in step 7 is
  acceptance-blocking.

## Already verified read-only (2026-12-16) — do not redo as discovery

- [x] Migration set recomputed from trees at integrated main: beta tree
      (`3dc3dd64`) 180 migrations, main 202, **22 unapplied** in filename
      order (listed in step 6); no beta migration was removed or renamed.
- [x] **Production has no QUE migration ledger**
      (`supabase_migrations.schema_migrations` does not exist; only Supabase
      platform-component tracking tables are present). The filename diff
      against the beta tree is the apply set; the ledger-baseline decision
      below governs how it is recorded.
- [x] F4.1 drift confirmed live: `anon` holds all 7 privileges on
      `companies`, `locations`, `services`, `staff_members`,
      `staff_time_off`; RLS enabled on all five. Migration
      `20261215140000` is the restoration; re-running the ACL query after
      apply (step 7) is the acceptance check (SELECT-only for anon).
- [x] Calendar feeds: **0 rows**. No legacy reconnection and no provider
      password rotation owed. `CALENDAR_FEED_ENCRYPTION_KEY` is required
      before the feature is used post-deploy (fail-closed), but blocks no
      existing data.
- [x] MFA: **0 legacy rows, 0 native factors**. Legacy table drop has zero
      user impact; super-admin enrollment happens fresh post-deploy.
- [x] Production checkout: HEAD `3dc3dd64`, exactly 15 untracked
      `.output.bak*` directories (Nov 18–30), zero modified tracked files.
      Inert; removal is optional owner-approved cleanup, not a deploy step.
- [x] Disk/backups healthy at verification: 68% used, 133 GB free; nightly
      dump landed with checksum sidecar; backup and WAL-prune timers active.
      (Re-check in the window; a backup that has never restored is not a
      rollback — step 2.)

## Owner inputs — the only pre-window decisions left

Each with a recommendation; none is decided by this file.

1. **Migration ledger** — Safe default recorded: baseline-establish a
   ledger for the 180 beta migrations inside the release window, verify
   count = 180, then apply and record the 22 through it (post-apply
   ledger count 202, final migration `20261216120000`). The procedure is
   prepared and validated on disposable stacks (fresh replay ledger
   exactly matched the repo set); it has **not** been executed on
   production. Alternative (filename diff + object verification only)
   leaves the same gap for the next deploy.
2. **SMTP sender + credentials** (Auth and app, placed by the owner from
   their own terminal / secure entry, never chat), then proven sends.
   Until an actual send with a provider message ID exists, production
   email is **unproven** and must not be claimed working. Affected
   capability: Auth recovery mail and application email. Not a hard
   dependency for booking operations; a hard dependency for claiming
   email-dependent flows.
3. **Channels** — safe default recorded: SMS and every optional channel
   stay **disabled** unless credentials are placed, the channel is
   explicitly enabled, and one real send is verified with a provider
   message ID. Credential presence alone enables nothing. A channel left
   off must record `suppressed / provider_disabled:<channel>` with zero
   network calls — prove that after deploy rather than assuming it.
   Affected capability while disabled: outbound notifications only
   (link-based confirmation remains); not a hard dependency for booking
   operations.
4. **`CALENDAR_FEED_ENCRYPTION_KEY`** provisioning (owner-placed). Safe
   default recorded: calendar feed stays **fail-closed** until the owner
   provisions the key. Production has **0 feed rows**, so nothing
   existing breaks; the key is a hard dependency only for first use of
   the feed feature.
5. **Google/Lovable broker** — safe default recorded: Google sign-in via
   the external Lovable broker is **not enabled unverified**; its token
   exchange is not auditable from this repo. Refresh-token-reuse
   residual documented: GoTrue v2.189 does not detect refresh-token
   reuse; exposure is bounded by session lifetime and explicit logout
   kills the refresh token. Affected capability: Google sign-in only;
   not a hard dependency for email/password auth or booking operations.
6. **Rollback trigger** — recorded: roll back on health failure, booking
   read/write regression, any tenant/role scope violation in smoke, or
   auth/session failure. Schema compatibility of the 22-migration set
   with the beta build is **not** verified, so rollback means restoring
   the verified pre-apply backup (step 2), not a code-only revert,
   unless compatibility is proven before apply.
7. **PR #63 disposition — DONE.** Merged to main `3d468974` after
   exact-head qualification; its three migrations are apply-set items
   20-22 and hook/gateway verification (step 7) is blocking. No
   disposition decision remains.

## Release window (explicit release approval required)

1. [ ] Pin target SHA (integrated main `3d4689741b773ddab87778f9287acc7e63656c92` or a later
       requalified descendant); confirm Release Validation green on that
       exact tree (war-game job pass is not counted as evidence). The
       pinned tree must contain all three `202612161*` migrations.
2. [ ] Encrypted production backup + checksum + **isolated restore
       verification** (restore into a disposable stack, read back row
       counts / health; record dump path, checksum, restore verdict).
3. [ ] Baseline the migration ledger for the 180 beta migrations, if the
       owner picks that option above; verify ledger count = 180 before
       applying anything new.
4. [ ] GoTrue production config (repo-stated `GOTRUE_*` mapping in
       `docs/auth-provider-config.md`); legacy MFA drop (zero rows);
       confirm native TOTP enrollment path for the first super admin.
5. [ ] Place `CALENDAR_FEED_ENCRYPTION_KEY` and SMTP/channel credentials
       (owner-placed, never chat) if the owner inputs above say so now;
       channels remain OFF until step 10 proves each enabled one.
6. [ ] Apply the 22 migrations in filename order, in transactions,
       recording each in the ledger if baselined:
       `20261207140000_admin_revoke_user_sessions`,
       `20261208100000_operator_booking_admission`,
       `20261208110000_scoped_manager_membership`,
       `20261208120000_manager_booking_schedule`,
       `20261208130000_manager_directory`,
       `20261208140000_manager_customers_availability`,
       `20261208150000_manager_operator_admission`,
       `20261212090000_notification_provider_secrets`,
       `20261212153000_manager_booking_filters`,
       `20261212160000_pr48_manager_scope_hardening` (data-affecting
       manager cleanup),
       `20261212161000_pr48_operator_booking_decisions`,
       `20261214120000_manager_booking_lifecycle`,
       `20261214121000_core_data_api_security` (rate_limits revocation +
       installs `public.enforce_active_session` as the PostgREST
       `pgrst.db_pre_request` hook),
       `20261215120000_location_scoped_scheduling`,
       `20261215130000_team_staff_invitation_issuance`,
       `20261215140000_core_public_catalog_grants` (F4.1),
       `20261215141000_calendar_feed_connection_envelopes` (F4.2),
       `20261215160000_manual_recovery_offer`,
       `20261215170000_booking_assignment_admission`,
       `20261216100000_postgrest_super_admin_assurance` (extends the hook
       to deny AAL1 super-admin Data API access; exempt boolean RPCs
       `/rpc/has_role` and `/rpc/current_session_active` only),
       `20261216110000_preserve_released_waitlist_location` (Recovery
       lock order + released-slot location preservation),
       `20261216120000_lifecycle_operation_identity` (operation-ID
       payload identity; conflicting reuse conflicts deliberately).
7. [ ] Post-apply verification (all read-only checks; record outputs):
       - Ledger: count = 202, last applied = `20261216120000`.
       - F4.1 ACL recheck — anon SELECT-only on the five catalog tables:
         `SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee='anon' AND table_name IN ('companies','locations','services','staff_members','staff_time_off') ORDER BY 1,2;`
         Expected: only `SELECT` rows.
       - Provider-secrets table service-role only (RLS on, no
         anon/authenticated grant or policy);
         `revoke_user_auth_sessions` service-role only;
         `rate_limits` no PUBLIC/anon/authenticated grants.
       - PostgREST pre-request hook setting:
         `SELECT setconfig FROM pg_db_role_setting s JOIN pg_roles r ON r.oid=s.setrole WHERE r.rolname='authenticator';`
         Expected: contains `pgrst.db_pre_request=public.enforce_active_session`.
         Then `NOTIFY pgrst, 'reload config';` if the setting was just
         installed, and confirm via the gateway (next bullet), not by the
         setting alone.
       - Gateway behaviour with real tokens (no token values recorded):
         revoked-session JWT replay → 403; valid session read → 200.
         AAL1 super-admin JWT direct PostgREST read (e.g. a super-admin
         RLS table) → 403 / `42501`
         "super-admin Data API access requires AAL2"; the exact
         `/rpc/has_role` and `/rpc/current_session_active` boolean
         discovery paths still answer at AAL1 (these two are what let an
         AAL1 super admin reach authenticator enrollment — PR #70 fix);
         AAL2 super-admin JWT (after TOTP step-up) → 200 on the same
         read; tenant isolation and service-role compatibility
         re-checked. This exact gateway behaviour is proven on disposable
         stacks (`postgrest-super-admin-assurance.local.mjs`); production
         must reproduce it, not assume it.
8. [ ] Deploy the pinned SHA behind the healthz gate; confirm
       `{"status":"ok","db":"ok"}`, homepage, and a booking read path.
9. [ ] Real-session smoke: Owner, Manager, Staff, and customer each see
       only their scope; operator booking born confirmed with location
       stamped; location manager reads zero rows from the six legacy
       tables; `/admin/permissions` reachable for the AAL2 super admin
       (PR #68) and denied/step-up-directed otherwise; team invitation
       issue → accept → replay denied.
10. [ ] Channel proof: one live send per enabled channel with `sent` audit
        row + provider message id; one still-disabled channel records
        `suppressed / provider_disabled:<channel>`, zero network calls.
        SMTP: one Auth recovery send and one app send proven, or email
        stays explicitly unproven.
11. [ ] Close-out evidence: deployed SHA, migrations applied (22, named),
        ledger state (202, last `20261216120000`), hook + gateway
        verification outputs, healthz, per-channel state
        (enabled+verified with message ID / still off), smoke results,
        anything left suppressed or known-finding by design.

Nothing before the release window changes production. Everything verifiable
without touching production is verified; what remains is owner inputs, then
one approved window.

# QUE Phase 01 production deploy checklist — refreshed 2026-12-16 (final closeout)

This checklist authorizes nothing by itself. Production deployment and
production migration application still require explicit owner release approval.
No step below has been executed against production by the closeout work.

## Pinned state at refresh

- Main: `3bd668202f80c02892c76438800f0d688234028d`. Phase 01 acceptance:
  **GO** (independent PASS on `70f48382`, then closeout leftovers merged:
  PR #66 invitation replay 13/13, PR #64 SQL contract signatures + semver
  audit fix, PR #67 `test:qa:sweep` 21/21, PR #68 `/admin/permissions`
  reachable). Contract state: `docs/handoffs/contract-matrix.md`.
- Production: December 7 beta `3dc3dd6478d60c41bdbd2758b38c6bb438aa933c`,
  health OK, unchanged. Production deployment: **NO-GO** until the owner
  inputs and release window below are complete.
- Re-pin the exact target SHA and re-diff migrations at deploy time; this
  snapshot does not govern if main has moved.
- **PR #63 (Codex, DB-layer AAL2) is a named remaining dependency, not
  merged.** Its migration `20261216100000_postgrest_super_admin_assurance.sql`
  is not in the main chain. If #63 merges before the release window, it joins
  the apply set as the 20th migration (after `20261215170000`) and the
  PostgREST hook verification in step 7 becomes acceptance-blocking. If it
  merges after the deploy, it applies as its own owner-approved change with
  the same verification. Do not apply it from an unmerged branch.

## Already verified read-only (2026-12-16) — do not redo as discovery

- [x] Migration set recomputed at final main: beta tree 180 migrations,
      main 199, **19 unapplied** in filename order (listed in step 6).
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

1. **Migration ledger** — Recommended: baseline-establish a ledger for the
   180 beta migrations inside the release window, then apply the 19 through
   it, so every future deploy has a ledger. Alternative (filename diff +
   object verification only) leaves the same gap for the next deploy.
2. **SMTP sender + credentials** (Auth and app, placed by the owner from
   their own terminal / secure entry, never chat), then proven sends.
   Needed before email-dependent flows can be claimed working.
3. **Channels** — channels ship **OFF**; credential presence alone enables
   nothing. Decide per channel (SMS first): place credentials, set the
   channel's explicit enable, one live send, audit row `sent` with provider
   message id. A channel left off must record
   `suppressed / provider_disabled:<channel>` with zero network calls —
   prove that after deploy rather than assuming it.
4. **`CALENDAR_FEED_ENCRYPTION_KEY`** provisioning (owner-placed). With zero
   existing feeds this can land with the window or before first use.
5. **Google/Lovable broker** decision and refresh-token-reuse residual
   disposition.
6. **Rollback trigger** — Recommended concrete form: roll back if healthz
   fails, a booking read/write path regresses, any role sees data outside
   its scope in smoke, or auth/session behaviour breaks. Code-only rollback
   only if the applied migration set is verified compatible with the beta
   build; otherwise restore the pre-apply backup. Agree this before the
   window, not during it.
7. **PR #63 disposition** — merge before the window (migration becomes the
   20th, hook verification blocking) or after (DB-layer AAL2 residual stays
   open in production until then; function-level `requireAal2` still
   enforced). Codex owns the PR; this checklist does not merge it.

## Release window (explicit release approval required)

1. [ ] Pin target SHA; confirm Release Validation green on that exact tree
       (war-game job pass is not counted as evidence). If PR #63 merged
       since this refresh, the pinned tree must contain
       `20261216100000` and the apply set below gains it as step 6 item 20.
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
6. [ ] Apply the 19 migrations in filename order, in transactions,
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
       `20261215170000_booking_assignment_admission`.
       Conditional 20th, only if PR #63 has merged:
       `20261216100000_postgrest_super_admin_assurance` (extends the hook
       to deny AAL1 super-admin Data API access).
7. [ ] Post-apply verification (all read-only checks; record outputs):
       - Ledger: count = 199 (or 200 with PR #63), last applied =
         `20261215170000` (or `20261216100000`).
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
         **If PR #63 applied:** AAL1 super-admin JWT direct PostgREST read
         (e.g. a super-admin RLS table) → 403 / `42501`
         "super-admin Data API access requires AAL2"; the exact
         `/rpc/has_role` and `/rpc/current_session_active` boolean paths
         still answer at AAL1; AAL2 super-admin JWT (after TOTP step-up)
         → 200 on the same read. **If PR #63 did not apply:** record the
         DB-layer AAL2 residual as still open — do not claim it closed.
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
11. [ ] Close-out evidence: deployed SHA, migrations applied (19 or 20,
        named), ledger state, hook verification outputs, healthz,
        per-channel state (enabled+verified / still off), smoke results,
        anything left suppressed or known-finding by design (incl. PR #63
        disposition if not applied).

Nothing before the release window changes production. Everything verifiable
without touching production is verified; what remains is owner inputs, then
one approved window.

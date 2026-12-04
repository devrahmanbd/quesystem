# QUE Core consolidation verification

Product tree under test: `e9bcd23b921c48e3903e26ef5c4e46a3be7538d0`. Base: `933a9cee09a342232c94de1c1b43c5614c08fc63`. Review: [draft PR #36](https://github.com/devrahmanbd/quesystem/pull/36).

## Source provenance

GitHub branch refs and PR heads were checked against the owner-pinned commits. The first-parent merge history, in order:

| Dependency | Exact source commit | Merge |
| --- | --- | --- |
| Staff/customer | `0a4f8a6b74625a7dd05b063b601092fd4dad3aa6` | `eb9a7943` |
| PR #30 | `bdff7a36a34e0af4b9e6d94beca0388524edaa26` | `e7cd9ca6` |
| PR #31 | `e4c8e57b20fe88f07ad96ad070c9d9ff9773a2cf` | `c4ae25ef` |
| PR #32 | `b2b3c05d7da8c9d2e79fac5b851840ea6cd070a6` | `db7578ef` |
| PR #33 | `1164b96ec685b2f9873f8db3deff50cbc6b309fa` | `664c8d98` |
| PR #34 | `84b2cad938680113654bb7d9ef3189e87980fa73` | `798860d0` |
| PR #35 | `a33ff5280c4936d99079405351acdeb5c4da8fcc` | `d8d7275d` |

Muse's handoff and scope files in the final tree match PR #35. A sibling handoff section from PR #30 is preserved as [historical grant evidence](muse-pr30-production-grant-record.md).

## Migration decisions

Staging has no `supabase_migrations.schema_migrations` table. The read-only staging catalog check corroborated the manual application record in Muse's handoff. It found `current_session_active()`, `enforce_active_session()`, and the expiry cleanup function using the corrected `expires_at` column. It did not find PR #34's session/invite functions or the consolidation's Q1 booking ownership lock. The staging PostgREST service points to `public.enforce_active_session`. No migration or service configuration was changed on staging or production.

- `20261204140000` and `20261204150000` retain Muse's byte-identical files. Unapplied account transactions and booking compatibility changes moved to `20261204160000` and `20261204170000`. The delegated-owner aggregate is `20261204180000`.
- The earlier Q1 and Muse sweep files were restored to their exact published contents. The new `20261204125000` supplies deny-only placeholder policies before the historical sweep on a clean replay, because the November owner guard already removed two policy names the sweep drops. It does nothing on a database that already has the final sweep policy.
- The follow-up booking migration retains both `customer_account` and `customer_session` audit actors and rechecks ownership under lock in the older Q1 mutations. On an environment that applied the account-page migration alone and already recorded `customer_account` events, the historical Q1 constraint can fail before the follow-up executes. A clean replay has no such intermediate traffic. An upgrade from that partial state still needs an approved order which retains existing audit events.

## Authorization and caller review

- Platform server functions, the Data API hook, account security, and invite acceptance use the same liveness predicate for session ownership, revocation, expiry and account bans. Authenticated Data API requests without a session claim are refused by the consolidated hook. Anonymous and service-role keys retain their non-session-bound paths. The hook must be installed by the environment, separate from applying migration files.
- Invite membership and token consumption stay in the PR #34 database transaction. PR #35's expiry cleanup is preserved. The superseded application implementation split token consumption and insertion into separate requests.
- P1's existing contract permits the direct company owner and a persisted `company_members.role = 'owner'` delegate. The server now calls an authenticated, session-checked RPC with the same authority. It returns only bounded counts by kind, urgent count and overdue count. The raw recovery-task RLS remains narrower. Staff, ordinary members, non-members and foreign-tenant owners are refused.
- The customer wallet keeps its required persisted link and consults unlink suppression. Booking admission, version and lifecycle transactions, both customer RPC families, operator and staff callers, and availability were reviewed against the migration definitions and the database tests below. Concurrent recovery sweeps now update a legacy notification token only while the entry is waiting and its token is null. Offer/notification creation still uses the existing atomic claim. Coverage for every entitlement and worker replay/reconciliation path, and for every direct API endpoint, remains incomplete.

## Executed checks

| Gate | Command and environment | Result |
| --- | --- | --- |
| Unit suite | `bun run test --maxWorkers=2`; Bun 1.3.14, Node 22.23.5, GNU tar 1.35, isolated loopback SMTP | Exit 0. 3,984 passed, 9 skipped. |
| TypeScript | `bash scripts/check-tsc-baseline.sh`; Node 22.23.5 | Exit 0. 176 known sites. The PR #35 import changes moved 52 sites. A source-line comparison confirmed each move preserved the diagnostic's source text, column and code. Final comparison had zero additions and removals. |
| Production build | `QUE_BUILD_TARGET=staging bun run build:production`; Node 22.23.5, disposable loopback Vite Supabase config | Exit 0. Browser configuration and Nitro SSR verification passed. |
| Scope guard | `SCOPE_DECLARATION=.scope/codex.json bun run check:scope` | Exit 2, zero scope violations. Human review required for `tests/e2e/rls-regression.spec.ts` and `tests/security/booking-operations-rls.local.sql`. |
| Complete migration replay | Lexical order; `PGOPTIONS='-c search_path=public,extensions' psql -X -h /tmp -p 55441 -U postgres -d que_core_verify -v ON_ERROR_STOP=1 -1` per file; PostgreSQL 18.2, official GoTrue 2.199.0 (78 auth migrations), local storage and pg_cron stubs | All 180 repository files passed. Local runner omitted the pg_cron extension install line because the stub supplies the migration dependencies. This run does not verify hosted pg_cron behavior. |
| PostgreSQL suites | `psql -X -h /tmp -p 55441 -U postgres -d que_core_verify -v ON_ERROR_STOP=1 -v p4_target_marker=p4-disposable -f tests/security/<suite>.local.sql`; same database | All 11 passed. Account-security transactions, customer-account booking, availability, booking lifecycle, booking operations RLS, cancellations, waitlist recovery, rollback, rate window, admission, and reschedule context. The reschedule suite reuses the historical whitelisted fixture identity on a clean replay to avoid duplicate email and keeps the real super-admin assertion. |
| PostgreSQL concurrency | `SECURITY_TEST_TARGET=local python3 tests/security/account-security-concurrency.local.py`, disposable DB name substituted with `que_core_verify` for the final run | Recovery and invitation: second transaction waited, then lost. Exactly one recovery code use and one membership were persisted. A separate two-connection test on the same migrated candidate waited behind unlink, then refused confirmation without a version increment or lifecycle event. |
| Real local Data API | Official GoTrue 2.199.0 and PostgREST 16.6 on loopback, `PGRST_DB_PRE_REQUEST=public.enforce_active_session`, two real GoTrue sign-ins for the same synthetic user | Both sessions initially passed. Revoking the other session returned one deletion, its original JWT was rejected with HTTP 403/42501, GoTrue denied refresh, and the current session still passed. SQL separately tested expired, banned and missing-session claims. |
| Full Phase 01 staging acceptance | `QUE_QA_PORT=39223 bun run test:e2e:phase01 --run-id authconsolidation1` and `... --run-id authconsolidation2`; same published candidate in isolated staging checkout, Node 22.23.3, Bun 1.4.3, Chromium 1194 | Exit 1 on both attempts. [Run 1](authconsolidation1/report.md): 4 passed, 4 failed, 0 skipped. [Run 2](authconsolidation2/report.md): 3 passed, 5 failed, 0 skipped. Operator and token reschedule transitions did not persist in either run. The owner availability test also failed in run 2. |


GitHub also reported failures on the candidate in the [launch gate](https://github.com/devrahmanbd/quesystem/actions/runs/47309214520/job/144959948948), [static security](https://github.com/devrahmanbd/quesystem/actions/runs/47309214629/job/144959949108), [E2E/RLS](https://github.com/devrahmanbd/quesystem/actions/runs/47309214629/job/144959948717), [quality](https://github.com/devrahmanbd/quesystem/actions/runs/47309214471/job/144959947800), [RBAC](https://github.com/devrahmanbd/quesystem/actions/runs/47309214306/job/144959947185), and [test](https://github.com/devrahmanbd/quesystem/actions/runs/47309214584/job/144959947805) jobs. These are independent of the local test receipt.

## Remaining gates and risks

- The two inherited RLS-related scope review flags require human review. The staging attempts failed. The consolidation PR remains open, deployment was outside the assignment, and branch and PR cleanup requires a successful merge.
- The legacy migration chain seeds an enabled super-admin with a known sample credential. Disposable catalog inspection confirmed the seeded identity still has the role, confirmed email and nonempty password hash. No live account state was probed and no credentials were rotated.
- AAL2 machinery exists without a global MFA mandate. Provider limits, secure email-change configuration, legacy custom MFA enrollment rollout, invitation/recovery-code product wiring, OAuth broker ownership and refresh-token reuse posture remain open. The local revocation proof above does not establish production Data API wiring or solve provider refresh reuse.
- Prior staging fixture history showed the unpaginated owner queue can omit a near-term fixture when more than 100 later bookings exist. A read-only census after the prior runs found 157 future bookings and the missing operator record outside the first 100 rows. The shared staging fixture tenant was on the free plan with 24 staff profiles for a limit of 2 and 173 current-month bookings for a limit of 50. Team profile creation and token rescheduling enforce those ceilings. Those counts explain why the shared tenant is unsuitable for qualification without a clean fixture namespace. The exact browser-side error response was not retained. Read-only SQL fingerprints for the deployed token mutation, offered-slot RPC, and shared slot evaluator matched the local replay.

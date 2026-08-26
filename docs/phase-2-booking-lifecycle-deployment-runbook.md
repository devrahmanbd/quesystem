# Phase 2 Booking Lifecycle: DevOps Deployment and Verification Runbook

**Owner:** DevOps with application-owner approval
**Repository:** `devrahmanbd/quesystem2`
**Scope:** The tenant-safe operator lifecycle candidate only
**Production action performed by this document:** None

## 1. Purpose and release boundary

This runbook deploys one narrow booking-operations change: a versioned operator transition command for `pending → confirmed/cancelled` and `confirmed → completed/cancelled/no_show`. It adds immutable lifecycle audit records, requires tenant membership plus an action-specific booking permission, and removes direct authenticated `UPDATE` and `DELETE` privileges on the `bookings` table. The application workbench calls the database command with an expected version and an operation UUID; it does not make provider, calendar, email, SMS, call, webhook, queue, or agent requests.[1] [2] [3]

> **Do not describe this release as full booking automation.** It deliberately excludes rescheduling, external delivery, retry orchestration, webhooks, SDK/MCP access, and QBX/agent activity. It also does not prove that every unrelated legacy booking mutation already follows this authority model.

| Included                                                                                                                                                                         | Explicitly excluded                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operator queue read, transition validation, optimistic concurrency, duplicate-operation handling, audit event creation, tenant/permission checks, and direct table-write removal | Public booking-admission redesign, rescheduling, reminder delivery, calendar synchronization, outbound confirmation/decline calls, email/SMS, webhooks, SDK/MCP, event queues, background workers, and autonomous actions |

## 2. Change inventory and deployment implication

| Layer       | Files and controls                                                                                                                                                                         | Deployment implication                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Database    | `20260827093000_booking_lifecycle_authority.sql` adds `bookings.operation_version`, `booking_lifecycle_events`, RLS policies, a queue predicate, and `transition_booking_for_operator`.[1] | This is a compatibility-sensitive migration because it revokes direct authenticated booking updates.  |
| Server      | `src/lib/bookings.functions.ts` calls the typed lifecycle RPC and maps bounded command failures.[2]                                                                                        | The new application artifact must be ready before database traffic is shifted.                        |
| UI          | `src/routes/_authenticated/dashboard.bookings.tsx` renders only allowed next states, passes the current version, and provides a failure/retry path.[3]                                     | Existing browser sessions should be refreshed after deployment to receive the RPC-based command path. |
| Safety test | `scripts/run-p2-booking-lifecycle-authority-local.sh` and `tests/security/booking-lifecycle-authority.local.sql` are rollback-only, disposable-target evidence.[4] [5]                     | **Never run this fixture against production.**                                                        |

## 3. Required approvals and preflight

DevOps should schedule this as a coordinated application-plus-database release. A database migration alone will revoke the old direct-update path; an old application artifact could therefore fail status changes after the migration. Conversely, the new server command requires the database function. Use a short maintenance or controlled deployment window in which the compatible application artifact and migration are released together.

| Preflight owner   | Required decision or evidence                                                                                                       | Stop condition                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Application owner | Approves the exact Git SHA, migration identifier, and feature scope.                                                                | The SHA is not pinned, or unrelated changes are included.             |
| Database owner    | Confirms a restorable backup/PITR checkpoint and a rehearsal on a restored non-production copy.                                     | No tested restore point, or the migration was not rehearsed.          |
| Security owner    | Reviews the RLS/function diff and confirms no service-role credential is embedded in the browser artifact.                          | Client identity or SQL function owner cannot be verified.             |
| DevOps            | Confirms the deployed runtime has the same environment class as the release build and that application health checks are available. | Build cannot be reproduced or health/rollback ownership is unclear.   |
| Operations owner  | Selects one non-sensitive controlled booking for a post-deploy, allowed-path smoke test.                                            | Testing would require a real customer record or outbound side effect. |

Before the window, check out the approved commit in a clean worktree and run the repository gates. Do not print environment values or copy production credentials into tickets, chat, shell history, or CI logs.

```bash
git fetch origin
git checkout --detach <APPROVED_GIT_SHA>
pnpm install --frozen-lockfile
pnpm test
pnpm run test:release:contracts
pnpm run build:production
git diff --check
```

The repository-wide TypeScript checker currently reports unrelated pre-existing diagnostics outside this Phase 2 change. Treat a **new** diagnostic in the Phase 2 files as a release blocker; do not suppress, ignore, or reclassify existing diagnostics as a clean TypeScript gate without separate remediation.

## 4. Ordered deployment procedure

### 4.1 Establish a recovery point

Create and verify a production backup or point-in-time-recovery marker according to the organization’s database procedure. Record the backup reference, time, database schema version, approved SHA, and on-call owners in the change record. The restore proof must be from an isolated environment; do not perform a destructive restore on the live Germany-host database.

### 4.2 Rehearse the migration on a restored, non-production copy

Apply the complete migration chain, including `20260827093000_booking_lifecycle_authority.sql`, to the restored copy using the approved migration mechanism. The schema must already contain the booking status enum, `companies`, `bookings`, `has_permission`, `has_role`, and `is_company_member` prerequisites used by the migration.[1]

Run the guarded local authority suite only on the disposable target. It refuses unless `SECURITY_TEST_TARGET=local` and a local Unix-socket target are supplied, then wraps all fixtures in `BEGIN`/`ROLLBACK`.[4] [5]

```bash
SECURITY_TEST_TARGET=local \
P2_LOCAL_DOCKER_HOST=unix:///path/to/approved-local-docker.sock \
P2_LOCAL_DB_CONTAINER=<DISPOSABLE_SUPABASE_DB_CONTAINER> \
pnpm run test:security:booking-lifecycle-local
```

The expected success marker is `P2_LOCAL_BOOKING_LIFECYCLE_AUTHORITY_OK`. A missing container, missing migration, non-local target, test error, timeout, or nonzero exit code is a **stop condition**, not a reason to redirect the test to production.

### 4.3 Build and prepare the compatible application artifact

Build the approved SHA before changing production. Confirm the artifact contains the bookings workbench and server RPC path associated with that SHA. Keep the existing application artifact available for investigation, but do not roll back to it after the direct-update grant has been revoked; the old status mutation path is intentionally incompatible with the new database authority model.[1] [2]

### 4.4 Apply the migration and deploy the compatible artifact as one controlled release

Place booking status changes in a controlled maintenance state if the platform supports it. Apply the migration with the organization’s normal ordered-migration process. Immediately verify the database contract in Section 5, then release the compatible application artifact and drain old application instances/session caches according to the hosting procedure. Do not split this into an unbounded database-first or application-first rollout.

If the deployment platform supports atomic release promotion, stage the new artifact and promote it only after the migration has completed and the contract checks pass. If it does not, keep the write surface under maintenance until both sides are compatible.

## 5. Database contract verification

Run these checks through an approved privileged administrative database session. They validate shape and policy existence; they do not replace the restored-copy authority test.

```sql
-- Schema and function presence
SELECT to_regclass('public.booking_lifecycle_events') AS lifecycle_events_table;

SELECT column_name, data_type, column_default, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'bookings'
  AND column_name = 'operation_version';

SELECT to_regprocedure(
  'public.transition_booking_for_operator(uuid,integer,public.booking_status,uuid)'
) AS transition_function;

-- RLS must be enabled on the new audit relation.
SELECT relname, relrowsecurity
FROM pg_class
WHERE oid = 'public.booking_lifecycle_events'::regclass;

-- Inspect policy and privilege state rather than assuming names from application code.
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('bookings', 'booking_lifecycle_events')
ORDER BY tablename, policyname;

SELECT grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'bookings'
  AND grantee = 'authenticated'
ORDER BY privilege_type;
```

The expected outcome is an `operation_version` integer with a default of `1`, an RLS-enabled lifecycle event table, the transition function with the stated signature, authenticated queue/event reads constrained by membership and permission, and no direct authenticated `UPDATE` or `DELETE` privilege on `bookings`.[1]

## 6. Post-deploy application and security checks

Use a dedicated internal test tenant and a booking that is safe to change. Do not use an actual customer’s booking simply to prove the release.

| Check                                                                   | Expected result                                                                                       | Escalation condition                                                                 |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Authenticated owner with booking permission opens `/dashboard/bookings` | Queue resolves within normal service time and the available actions match the current status.         | Queue has an unhandled error, exposes another tenant, or shows a forbidden action.   |
| Allowed `pending → confirmed` action                                    | One status update, version increment by one, and one lifecycle event.                                 | Multiple events, stale display, raw database errors, or unexpected external traffic. |
| Page refresh after allowed transition                                   | Updated status and version are visible.                                                               | State silently reverts or conflicts without a clear recovery message.                |
| Different-tenant user                                                   | Cannot read or transition the controlled booking.                                                     | Any cross-tenant booking detail, event, or mutation result appears.                  |
| User lacking action permission                                          | Action is unavailable or denied by the server command.                                                | Client hiding is the only control, or a direct request succeeds.                     |
| Browser/network inspection                                              | No email, SMS, call, calendar, webhook, queue, or agent request originates from the lifecycle action. | Any unexpected outbound request occurs.                                              |

The duplicate-operation and stale-version assertions belong in the disposable authority suite because they need controlled operation IDs and concurrency. Do not manufacture production retries or direct-table mutation attempts to satisfy those checks.

## 7. Monitoring and incident response

Monitor application errors for the bounded lifecycle result tokens `booking_transition_forbidden`, `booking_transition_conflict`, `booking_transition_invalid`, `booking_transition_operation_conflict`, and `booking_transition_not_found`. Alert on a sustained rise in forbidden, conflict, or unavailable responses, but retain enough request context to diagnose the tenant and release version without storing customer content or access tokens.[2]

| Symptom                                   | Immediate safe action                                                                                       | Follow-up                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Transition failures begin after migration | Stop promotion; keep write surface in maintenance if available; collect function/policy/privilege evidence. | Determine whether migration or artifact compatibility failed before any rollback decision.               |
| Cross-tenant indication                   | Disable booking lifecycle writes, preserve logs/audit evidence, and initiate the security incident process. | Do not delete lifecycle records or run broad data repair without incident approval.                      |
| Elevated stale-version conflicts          | Keep data intact; explain/retry through the application path.                                               | Investigate duplicate UI submission, stale sessions, or operator contention.                             |
| Audit insert or function error            | Stop status-changing operations and preserve the exact SQL/application error.                               | Roll forward with a reviewed corrective migration; do not bypass the function with direct table updates. |

## 8. Rollback and recovery boundary

This migration is **not safely reversible by simply deploying the prior application artifact**. The prior artifact relies on a direct booking-update path that the migration removes. Lifecycle event history is also an audit record and must not be dropped to make a rollback convenient.

| Situation                                         | Approved recovery direction                                                                                                                          |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application defect but database contract is sound | Roll forward a compatible application hotfix that continues using the lifecycle RPC.                                                                 |
| SQL function or RLS defect before broad use       | Keep writes paused, diagnose on the restored copy, and prepare a reviewed corrective migration.                                                      |
| Verified severe data/security incident            | Follow the incident and restore procedure using the recorded recovery point; involve database and security owners.                                   |
| Need to disable lifecycle writes temporarily      | Use an approved maintenance/feature control or a reviewed restrictive migration; never restore direct client table updates as an emergency shortcut. |

## 9. Sign-off record

DevOps should record the following in the change ticket after the operation:

| Item                                                 | Record                                           |
| ---------------------------------------------------- | ------------------------------------------------ |
| Git SHA and artifact identifier                      | `<fill after approval>`                          |
| Migration identifier                                 | `20260827093000_booking_lifecycle_authority.sql` |
| Backup/PITR reference and restore-rehearsal evidence | `<fill>`                                         |
| Disposable authority-suite result                    | `<fill; never production>`                       |
| Database contract-check timestamp and operator       | `<fill>`                                         |
| Controlled booking smoke-test tenant and result      | `<fill; no customer details>`                    |
| Monitoring window and on-call owner                  | `<fill>`                                         |
| Rollback/hotfix decision, if any                     | `<fill>`                                         |

## References

[1]: https://github.com/devrahmanbd/quesystem2/blob/main/supabase/migrations/20260827093000_booking_lifecycle_authority.sql "Booking lifecycle authority migration"
[2]: https://github.com/devrahmanbd/quesystem2/blob/main/src/lib/bookings.functions.ts "Booking lifecycle server functions"
[3]: https://github.com/devrahmanbd/quesystem2/blob/main/src/routes/_authenticated/dashboard.bookings.tsx "Canonical bookings workbench"
[4]: https://github.com/devrahmanbd/quesystem2/blob/main/scripts/run-p2-booking-lifecycle-authority-local.sh "Disposable authority test runner"
[5]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/security/booking-lifecycle-authority.local.sql "Disposable lifecycle authority suite"

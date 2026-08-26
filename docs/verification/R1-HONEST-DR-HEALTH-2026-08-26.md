# R1 Verification Record — Honest Disaster-Recovery Health

**Record date:** 2026-08-26
**Repository:** `devrahmanbd/quesystem2`
**Candidate status:** Published to GitHub `main` as `c6e097388af032a89cf848d294fa3289c08109ff`; no Germany-host deployment is claimed.
**Deployment authority:** The repository owner deploys an accepted GitHub candidate to the Germany host. This record is not production evidence.

## Scope and decision

R1 corrects a safety defect in the disaster-recovery read model. Previously, an absent `wal_archive_state` row was converted into a zero-second gap, which could present unknown archive coverage as compliant. R1 makes archive evidence explicitly **current**, **stale**, or **unknown**. Unknown evidence is non-compliant and alerting; it is never converted to a healthy numeric gap.

| Surface | Verified candidate behavior | Deliberate boundary |
|---|---|---|
| `src/lib/disaster-recovery.server.ts` | Reads only the canonical `singleton_key = 'primary'` WAL observation; absent, unreadable, malformed, negative-gap, or future-dated observations are unknown/non-compliant. | It does not create an archive monitor, deliver an external page, or operate a worker. |
| `supabase/migrations/20260826000001_wal_archive_singleton_key.sql` | Adds a forward-compatible stable key. It ranks multiple legacy rows, promotes one deterministic `primary` row, and gives retained historical rows unique `legacy:<uuid>` keys before enforcing uniqueness. | It does not delete legacy records or prove a migration has run on any environment. |
| `/admin/dr` | Remains a read-only, super-admin DR truth surface. It distinguishes verified, stale, and unknown WAL evidence and shows health-query failure as evidence unavailable. | It does not start drills, restore data, invoke an archiver, dispatch recovery work, or mutate customer records. |
| `src/lib/admin.dr.functions.ts` | Keeps authenticated server functions behind `has_role(..., 'super_admin')`. | UI navigation is not treated as authority. |

## Failure semantics

The archive freshness threshold remains one third of the tier RPO target. A current observation must have a finite, non-negative gap, a non-future `last_archived_at`, `is_current = true`, and a fresh archive timestamp. A zero gap alone is insufficient: an old observation is **stale** and non-compliant.

| Evidence condition | Displayed state | Compliance | Alert flag |
|---|---|---:|---:|
| Canonical observation is fresh, current, and within its tier threshold | `current` | No breach | No |
| Observation is non-current, has an excessive gap, or has an old archive timestamp | `stale` | Breach | Yes |
| Row is absent, query fails, gap is invalid, timestamp is malformed, or timestamp is in the future | `unknown` | Breach | Yes |

## Verification performed locally

| Check | Result | Evidence |
|---|---|---|
| Focused DR behavior and authority/disclosure contracts | Passed | `pnpm exec vitest run tests/unit/disaster-recovery.test.ts tests/unit/admin-disaster-recovery.contract.test.ts`: **2 files, 27 tests passed**. |
| Production build | Passed | `pnpm run build` completed successfully. Existing Vite route/configuration warnings were preserved and not suppressed. |
| Read-only truth-surface contract | Passed | Static route contract verifies `EVIDENCE UNAVAILABLE`, `WAL: UNKNOWN`, and the absence of drill/restore/archive mutation controls. |
| Server authority contract | Passed | Static contract verifies `requireSupabaseAuth`, `has_role`, and `super_admin` checks on all three server functions. |
| Full local unit suite | Blocked independently | `pnpm test` reported **31 failed files / 68 failed tests** and **63 passed files / 1,691 passed tests**. An isolated reproduction confirms `tests/unit/workspace-editorial-contract.test.ts` has one stale editorial style assertion (1 failed, 2 passed). No R1 test failure appeared in the focused R1 suite. The full-suite summary requires separate remediation before any release-readiness claim. |

## Operational prerequisite and remaining evidence

> A database state row is not WAL continuity. A deployment-owned archive monitor/worker must observe actual archive progress and upsert the canonical `primary` observation with a least-privileged service identity.

The following capabilities remain unverified and must not be inferred from R1: real archive collection, external alert delivery and deduplication, a durable worker heartbeat, backup custody, isolated restored-copy rehearsal, measured RPO/RTO, incident assignment, customer communication, provider replay, and production deployment. The current `job_queue` and reminder cron are not represented as an enterprise outbox or DR worker.

## Rollback and recovery

The schema migration is additive and forward-only. If the application release must be rolled back, revert the application candidate while retaining `singleton_key` and the unique index; retained `legacy:<uuid>` observations support forensic review. Do not delete the canonical or legacy WAL records as a rollback substitute. Before applying the migration to any environment, capture the target migration state and ensure the archiver deployment is prepared to upsert `singleton_key = 'primary'`.

## Publication handoff

The R1 code candidate is `c6e097388af032a89cf848d294fa3289c08109ff` and was confirmed on `origin/main` after a normal non-force push. The owner must apply that candidate and its migration through the controlled Germany-host procedure; no production behavior is claimed by this record.

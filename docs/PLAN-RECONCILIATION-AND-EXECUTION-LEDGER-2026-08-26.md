# PLAN Reconciliation and Enterprise Execution Ledger

**Date:** 2026-08-26
**Repository of record:** `github.com/devrahmanbd/quesystem2`
**Deployment model:** User-controlled Germany-host deployment from a published GitHub SHA
**Status:** Active engineering ledger; it is not deployment evidence.

## Delivery rule

`PLAN.md` remains the deployable-product contract. This ledger expands it into an execution order for the resilience, recovery, and operational dependencies that a mature booking platform requires.

> A database table, route, service function, or dashboard card is a **foundation**, not a production capability, until its authority, runtime, failure behavior, evidence, and recovery path have been demonstrated in the same published candidate.

Every released increment must identify its route or API surface, server authority, RLS/policy object, durable-runtime dependency, owner, SLI/SLO, alert, rollback or recovery procedure, automated test, rendered/integration evidence, and GitHub SHA.

## Reconciled current state

| Workstream | Current classification | Verified foundation | Missing enterprise evidence or dependency |
|---|---|---|---|
| Content workspace | **Published increment** | Permission-aware `/dashboard/content` hub, direct child routes, fixture/browser evidence | Per-child product acceptance and deployed-user proof remain separate gates. |
| Booking operations | **Implemented foundation** | Owner-scoped operation readers, booking lifecycle data, recovery queue reader | Durable side-effect ledger, reconciliation worker, controlled recovery mutations, and failure replay are not yet released. |
| Recovery workspace | **Published read-only increment** | `/dashboard/recovery`, tenant-scoped owner authority, rate limit, bounded active `followup_tasks` view | No provider dispatch, calls, reschedules, task-close mutation, or automated customer action. |
| Reminder orchestration | **Foundation only** | Idempotent reminder records and a due-reminder orchestration path | Runtime is a mixed inline cron sweep; it has no demonstrated transactional outbox, claim lease, dead-letter policy, or replay protocol. |
| `job_queue` | **Foundation only** | PostgreSQL fallback queue, due-job index, basic attempt/error/completion columns | No durable claim token, lease expiry, processing state, retry schedule policy, dead-letter state, worker heartbeat, or reconciliation proof. |
| Disaster-recovery monitoring | **Published R1 code candidate; deployment evidence pending** | Tiered RPO/RTO definitions, `backup_runs`, `wal_archive_state`, `drill_results`, super-admin read model, fail-closed `current`/`stale`/`unknown` WAL evidence, and a stable archiver upsert key | No verified archiver, external alert delivery/deduplication, isolated restore rehearsal, or incident handoff evidence. |
| Backup and restore | **Foundation only — destructive path gated** | Super-admin backup history and direct JSON restore helper with checksum verification | Restore is not an isolated rehearsal system; no production restore may be claimed without an approved isolated-copy drill, reconciliation record, and rollback plan. |
| QBX/voice automation | **Explicitly gated** | Schema-only voice schedule foundation | No approved dispatch runtime, consent/authorization evidence, provider ledger, human approval, or disaster/recovery evidence. |
| Webhooks, API/SDK/MCP, embeds, domains | **Explicitly gated** | Partial internal schema and route foundations | No complete tenancy, abuse, lifecycle, observability, revocation, delivery, or recovery proof. |

## Dependency-ordered release sequence

| Milestone | Business outcome | Architecture and data objects | Authority boundary | SLI/SLO and alert | Required evidence before GitHub release |
|---|---|---|---|---|---|
| **R0 — Release truth** | Every candidate can be traced, reviewed, rolled back, and deployed deliberately. | `PLAN.md`, this ledger, release verification records, migration manifest. | Repository maintainer; user controls production deployment. | Change record completeness: 100%; no unowned release. | Exact staged diff, build, focused tests, remote SHA, manual deployment handoff. |
| **R1 — Honest DR health** | Operations never treat missing or stale backup/WAL evidence as healthy. | `backup_runs`, `wal_archive_state`, `drill_results`, `backup_health_config`, DR service/admin reader. | Super-admin read; service role may record monitored facts. No customer access. | Tier 1 backup evidence ≤15 min; WAL evidence freshness and gap are separately measured; unknown/stale state is alerting. | Unit contracts for unknown/stale/no-backup states; super-admin denial test; rendered DR state; runbook link; candidate SHA. |
| **R2 — Durable outbox contract** | Booking side effects have a transactional record before a worker attempts them. | New migration only after schema review: immutable outbox intent, idempotency key, payload version, tenant key, state, attempt history, correlation ID. | Server-only writer at the booking transaction boundary; no client queue mutation. | Intent-to-dispatch lag, oldest pending intent, failed/dead-letter count; alert on threshold breach. | Migration/RLS proof, duplicate-transaction test, tenant-isolation test, failure/retry/rollback tests, worker deployment requirement. |
| **R3 — Leased worker and reconciliation** | Deterministic reminders and recovery checks are safely executed and made visible when delayed or failed. | Replace thin queue semantics with lease token, `processing` state, visibility deadline, bounded retries, dead-letter state, worker heartbeat, reconciliation scan. | Service role worker; super-admin observes. No dashboard-initiated dispatch. | Queue depth, claim latency, lease expiry, retry count, worker freshness, reconciliation divergence. | Concurrent-claim and lease-expiry tests; retry/dead-letter test; no-double-dispatch integration test; infrastructure runbook and deployment evidence. |
| **R4 — Governed recovery actions** | An authorized owner can review, assign, and safely resolve recovery work without autonomous customer actions. | `followup_tasks`, immutable audit records, booking lifecycle guard, recovery action policy. | Owner/server enforcement; task-specific permission; client is never authority. | Open critical task age; overdue work; mutation failure rate; audit-write success. | Owner/denied/other-tenant mutation tests; audit evidence; rollback behavior; browser evidence for loading, empty, denied, and failure states. |
| **R5 — DR drill lifecycle and evidence** | Restore readiness is measured in an isolated environment rather than inferred from a dashboard. | `drill_results`, backup manifest, isolated restore target, validation query suite, application health probes. | Super-admin starts/records a drill; destructive restoration requires a separate explicit production procedure. | Last verified restore age; drill success rate; measured RTO/RPO; validation coverage. | Isolated restored-copy drill report, measured timing, data and app validation, failed-drill escalation, incident owner and runbook. |
| **R6 — Incident operations and observability** | A booking or data incident has ownership, actionable signals, and a disciplined recovery path. | Security events, incident record/runbook references, alert adapters, service health snapshots. | Server-only event writes; role-restricted operations view. | Availability, booking admission failures, queue age, RPO/RTO breaches, incident acknowledgement target. | Alert delivery test, duplicate-alert suppression, security/tenant access tests, incident tabletop evidence, dashboard rendering. |
| **R7 — Governed expansion** | Customer-facing integrations can be released without bypassing the resilience baseline. | Webhook/API/SDK/embed/domain schemas and their outbox/delivery records. | Per-tenant scoped credentials and explicit capability grant. | Delivery latency, failure/dead-letter rate, revocation propagation, abuse budget. | Threat model, auth/RLS evidence, idempotency/replay controls, lifecycle/runbook, operational proof. |

## Runtime decision

Deterministic side effects and reconciliation **must not depend on an agent schedule or browser session**. The required production runtime is a durable, deployment-owned worker or platform-native queue consumer with a stable identity, bounded concurrency, restart policy, health endpoint, structured logs, alerting, and least-privileged database access. The current `job_queue` fallback is insufficient until R2/R3 are implemented and operated.

## R1 implementation boundary

**R1 — Honest DR health** is published as code candidate `c6e097388af032a89cf848d294fa3289c08109ff`. It remains deliberately narrow, has no destructive action, and is not Germany-host deployment evidence:

1. Model missing, stale, or non-current WAL evidence as `unknown`/unhealthy rather than a zero-second healthy gap.
2. Preserve current super-admin authority and keep the UI read-only.
3. Surface data freshness distinctly from WAL gap, backup age, and drill status.
4. Add contracts for unknown, stale, compliant, and breach states; preserve a visible unavailable state when source queries fail.
5. Document the production prerequisite: a real archive monitor/worker must update `wal_archive_state`; synthetic seed data is not proof of continuity.

R2 and later milestones remain deferred until the R1 candidate’s operational prerequisite and deployment evidence are established. No PBX, automatic reschedule, customer contact, restore, provider replay, or queue-worker claim is included in R1.

## Rollback and recovery standard

| Change type | Required rollback plan | Required recovery proof |
|---|---|---|
| Read model/UI | Revert the exact GitHub SHA; preserve historical read records. | Direct-route denial and unavailable-state evidence. |
| Additive schema | Forward-only migration with a compatibility window; no destructive down migration as a substitute for recovery. | Backup/restore rehearsal includes the new object and RLS policy. |
| Worker/outbox | Disable consumer through deployment-owned kill switch; retain immutable intents for reconciliation. | Lease expiry, no-double-dispatch, dead-letter, and replay approval tests. |
| Restore procedure | Isolated-copy rehearsal first; explicit human approval and incident commander for production. | Measured RTO/RPO plus data, tenant, and application validation. |

## Completion convention

This document may be updated to name a published SHA for an individual milestone. It must never mark the whole PLAN complete merely because code foundations exist. The final program claim requires independently evidenced completion or deliberate deferral of every ledger row above.

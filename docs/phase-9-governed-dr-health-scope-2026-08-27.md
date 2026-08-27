# Phase 9 Scope Decision — Governed Disaster-Recovery Health

**Date:** 2026-08-27
**Repository:** `devrahmanbd/quesystem2`
**Phase:** 9 — reliability foundation, R1 “honest DR health”
**Status:** Source scope decision; no operational rehearsal or production deployment is authorized by this document.

> **Decision:** Phase 9 delivers a super-admin-only, read-only, redacted disaster-recovery health view that fails closed when backup, WAL, or restore-drill evidence is absent, malformed, stale, or unreadable. It does not run, configure, schedule, deliver, repair, rotate, restore, back up, alert, or otherwise automate anything.

## 1. Why this slice is deliberately narrow

The existing repository contains useful disaster-recovery tables and a read model, but also has legacy source paths capable of triggering backup work, performing a direct broad restore, mutating drill records, writing WAL state, or emitting alert-like security events. Their existence is neither continuity evidence nor operational approval. A dashboard must not represent a missing monitor, unavailable database, stale archive observation, successful-looking seed row, or untested restore helper as healthy recovery coverage.

This first Phase 9 increment therefore establishes **truthful operational visibility before operational control**. It retains only a bounded read contract for authorized super-admins and actively retires the application-owned mutation/trigger surfaces that could create unreviewed backup, restore, drill, alert, or network behavior. A real backup system, WAL archiver, alert adapter, restore drill, outbox, worker, or incident-management system is separately governed work.

## 2. Approved outcome

The source candidate will add a canonical `/dashboard/reliability` console and a database-owned redacted read model. The visible state is deliberately modest: per-tier backup age, RPO/RTO target, WAL evidence state and freshness, last recorded verified drill status and duration, a bounded redacted drill history, freshness timestamp, and an explicit unavailable state. The model must distinguish “current evidence”, “stale evidence”, “unknown evidence”, and “evidence unavailable”; neither absence nor a failed source query may be coerced to zero gap, current, compliant, or healthy.

| Concern | Phase 9 approved behavior | Explicitly not approved |
| --- | --- | --- |
| Access | Super-admin only, enforced in the database RPC and server boundary. The dashboard client is not authority. | Tenant owner/staff/customer access; public status; anonymous health details. |
| Backup facts | A compact, redacted observation of the most recent successful/legacy-`ok` backup record. `success` and legacy `ok` are normalized only for truthful reading. | Creating a backup, choosing destinations, storing content, validating an object, retention cleanup, or marking a backup healthy. |
| WAL facts | A missing, malformed, future-dated, non-current, threshold-breaching, or stale observation is `unknown` or `stale` and non-compliant. | Archiving WAL, resetting an observation, updating a segment, asserting continuity, or any recurring monitor/cron. |
| Drill facts | Bounded redacted historical observations, including that no verified restore is on record. | Starting, completing, cancelling, editing, or scheduling a drill; recovery orchestration; raw notes or full validation data. |
| Overall health | Health is compliant only if every tier has fresh backup and WAL evidence. Unavailable data and unknown evidence are not healthy. | A promise of recoverability, a measured RPO/RTO claim, an alert delivery claim, or a production readiness claim. |
| Legacy operations | Application-triggered backup/restore, webhook/cron backup route, drill write, WAL update, and alert-emission compatibility paths return an explicit no-store/disabled response before side effects. | A silent no-op that callers could mistake for completion, fallback execution, retries, queues, external storage, provider calls, or background scheduling. |

## 3. Authority, redaction, and data model

Phase 9 will apply an additive migration named `20260827160000_governed_dr_health_read_model.sql`. It will remove application-role direct DML access to `backup_runs`, `wal_archive_state`, `drill_results`, and `backup_health_config`; preserve a least-privileged super-admin **read** path; and introduce stable `SECURITY DEFINER` read functions with an explicit safe `search_path` and in-function `has_role(auth.uid(), 'super_admin')` denial.

The database functions are the authority for `get_governed_dr_health` and `list_governed_dr_drills`. The first returns only safe per-tier metrics and evidence-state inputs. The second returns a bounded result set of redacted drill facts. Neither returns backup object keys, checksums, destination configuration, errors containing provider detail, backup content, retention data, restoration report, drill notes, raw validation queries, customer/tenant data, user identity, archive segment names, secrets, headers, URLs, provider credentials, connection data, or detailed security event payloads.

| Actor | Required outcome |
| --- | --- |
| Platform super-admin | May call the governed read functions and view the canonical console. The read is global but operationally redacted. |
| Tenant owner, delegated operator, staff, customer, unlinked user, or cross-tenant user | Must be denied. Company membership and dashboard visibility do not confer platform DR authority. |
| Anonymous visitor | Must be denied; the read model and dashboard are never public. |
| Application role using table access | Cannot read or mutate raw backup/WAL/drill/config rows directly. |
| Service/deployment-owned monitor, future backup system, or future drill executor | Is not implemented, configured, or activated by this phase. Its future contract requires independent authority, least privilege, evidence, and a separate release decision. |

## 4. Truth model

Phase 9 uses a closed, presentation-neutral vocabulary that client code must not downgrade:

| Field | Permitted meaning |
| --- | --- |
| `backup_evidence_state` | `current`, `stale`, or `unknown`. No matching successful/legacy-`ok` backup, invalid timestamp, unreadable source, or future timestamp is `unknown`. |
| `wal_evidence_state` | `current`, `stale`, or `unknown`. Null/malformed/negative/future/non-current/threshold-exceeding observations cannot be current. |
| `drill_evidence_state` | `verified`, `overdue_or_stale`, `not_recorded`, or `unknown`. “Verified” means a recorded result only; it does not prove a production restoration is safe now. |
| `overall_state` | `compliant`, `breach`, `unknown`, or `unavailable`. A missing/unreadable source is `unknown`/`unavailable`, never `compliant`. |
| `observed_at` | The database-calculated snapshot time. It is not a promise of monitor cadence, real-time behavior, or an alert acknowledgment. |

The RPO and RTO definitions remain the existing documented tier targets: Tier 1 15 minutes / 1 hour, Tier 2 1 hour / 4 hours, and Tier 3 24 hours / 24 hours. The display must make the metric and its evidence freshness separate. It must not say “all protected”, “backups healthy”, “restore ready”, “alert sent”, “recovered”, “current production state”, or equivalent language unless independent operational evidence later supports it.

## 5. Canonical UI and recovery states

`/dashboard/reliability` is the only Phase 9 management surface. It displays a clear read-only banner and truthful super-admin loading, access-denied, no-data/unknown, source-error, per-tier breach, and empty-drill-history states. A local development fixture may show fully redacted static records but cannot include mutable controls, secrets, backup references, raw archive data, synthetic “healthy” claims, external activity, or customer/production data.

The former `/admin/dr` route becomes a retirement/redirect surface pointing to the canonical console. It must not retain polling, manual refresh intervals, start/complete drill commands, backup/restore controls, alert buttons, or raw operation data. Read data is fetched only upon screen load and explicit operator refresh; Phase 9 does not implement a continuously polling monitor, recurring job, webhook, persistent worker, egress channel, or alert delivery.

## 6. Containment required in the same slice

The following legacy functions/routes are incompatible with a source-only truthful health claim and must be retired or made deterministically disabled before any network, storage, database-mutation, logging, queue, or schedule action:

| Legacy surface | Required Phase 9 behavior |
| --- | --- |
| `src/lib/backup.functions.ts` `runBackupNow` | Return a typed/HTTP `410` retirement response. It must not fetch the backup hook, read any backup configuration, or trigger a backup. |
| `src/lib/backup.functions.ts` `restoreFromLatestBackup` | Return `410` before any storage access, checksum, JSON parse, database upsert, or audit write. No restore execution exists in Phase 9. |
| `/api/public/hooks/backup` | Return no-store `410` before origin checking, secret comparison, table reads, storage work, connector calls, retention delete, or audit write. |
| `updateWalArchiveState` | Return an explicit disabled error before any write. A future deployment-owned archiver is separate work. |
| `startDrill` and `completeDrill` | Return explicit disabled errors before any drill row or security event mutation. The current phase only reads historical evidence. |
| `emitDrBreachAlerts` | Return an explicit disabled error before emitting any security event, provider alert, or incident action. Evidence state is visible, but no alert delivery is implied. |
| Existing admin DR route | Retire it in favor of `/dashboard/reliability`; no query polling remains. |

## 7. Required source and operational evidence

Before a source candidate can be published, it must pass production build, focused truth/authority/retirement contracts, the full unit suite, release contracts, and a DEV-only browser fixture across desktop and 375-pixel mobile. The source candidate must include a verification record and a DevOps handoff identifying its exact SHA and all unknowns.

Database execution is deliberately deferred. The authoritative SQL fixture must run only against an approved disposable or sanitized restored **loopback** PostgreSQL target after ordered migrations. It must prove super-admin success; all other role/anonymous denial; direct table read/write denial; redaction; no-DML managed functions; unknown/stale truth; no accidental role bypass; and full transaction rollback. A source-only guard refusal without a target proves only that the runner refuses unsafe/missing input.

Controlled non-production deployment evidence must confirm that the read-only console correctly renders current, stale, unknown, unavailable, no-drill, and denied states with synthetic data; the legacy backup hook and all retired mutation paths return no-store `410`; no backup, restore, WAL update, alert, queue, provider, storage, webhook, network egress, cron, worker, calendar, communication, customer action, or other automation runs; and the release can roll forward to containment without data loss. Production/Germany environment access remains under user and DevOps control.

## 8. Explicit non-goals and future gates

Phase 9 does not authorize a backup system, WAL archiver, backup destination, data export/import, retention/deletion, restoration, restore drill creation/completion, incident record, incident paging, alert adapter, Slack/email/SMS/WhatsApp/voice/QBX message, AI decision, provider call, webhook, cron, scheduler, outbox, worker, retry, queue, customer action, booking mutation, SDK/MCP, public status page, API, domain configuration, analytics, or autonomous behavior.

R2 durable outbox, R3 worker/reconciliation, R4 governed recovery actions, R5 isolated restore-drill lifecycle, R6 incident operations/alert delivery, and R7 developer/integration expansion retain their own authority, privacy, abuse, observability, recovery, approval, and independent evidence gates. No subsequent phase is started automatically by this scope decision.

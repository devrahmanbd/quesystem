# QUE Enterprise Execution Ledger

**Status:** Active delivery control document

**Repository authority:** `devrahmanbd/quesystem2`, branch `main`

**Deployment authority:** The customer-controlled Germany-host deployment is the only production target. A GitHub commit is a deployable candidate, not production evidence.

**Completion rule:** A milestone is complete only when its implementation, route or operational surface, server authority, database policy or migration, test evidence, rendered evidence, rollback instruction, and GitHub SHA are recorded in this ledger. A migration, page, test, runbook, or dashboard card in isolation is not completion.

> **Safety rule:** Recovery work may make a condition visible and create an auditable follow-up task only when the current authority and data model support it. It must not send a message, place a call, change availability, alter a booking, reschedule an appointment, or replay an external side effect until the relevant durable delivery, consent, idempotency, and approval controls have been evidenced.

## Delivery sequence and release evidence

| Order | Milestone | Business outcome | Accountable owner | Required GitHub SHA | Release state |
| --- | --- | --- | --- | --- | --- |
| 0 | E0.1 Release evidence ledger | Every release candidate has a traceable implementation, deployment input, and rollback record. | Engineering lead | This document’s first verified commit | In progress |
| 1 | E1.1 Governed recovery read surface | An authorized operator can see tenant-scoped recovery tasks and honest data-health states without triggering an external action. | Booking product lead | Pending | Planned |
| 2 | E1.2 Recovery authority and audit mutation | A narrowly authorized operator can make an auditable, state-constrained recovery-task status update. | Booking product lead + security reviewer | Pending | Blocked on authority review |
| 3 | E1.3 Durable side-effect delivery | A booked notification or recovery action can survive retries without duplicate external delivery. | Platform engineering | Pending | Blocked on transactional outbox design |
| 4 | E1.4 Reconciliation and repair | Operators see lifecycle divergence and receive only human-safe repair choices. | Booking product lead + operations | Pending | Blocked on authoritative providers and delivery ledger |
| 5 | E2.1 Tenant/privacy evidence | Every listed tenant mutation family has deployed-equivalent denial evidence and a documented recovery boundary. | Security engineering | Pending | Planned |
| 6 | E3.1 DR truthfulness and readiness | DR health reports unknown or stale data explicitly and links its status to observed backup and drill evidence. | Platform/SRE | Pending | Planned |
| 7 | E3.2 Incident controls and simulations | Operators can safely pause/recover supported systems and have rehearsed selected failure scenarios in isolation. | Incident commander + platform/SRE | Pending | Blocked on durable worker and environment |
| 8 | E4.1 Governed product-surface releases | Dashboard destinations expose only verified CMS, pages, forms, newsletter, embed, and recovery capabilities. | Product engineering | Pending | Incremental |

## E0 — Delivery truth, release ownership, and operational evidence

| Milestone | Architecture and runtime | Authority boundary | Database objects | SLI/SLO and alert | Test scenario | Rollback and recovery | Required evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **E0.1 — Candidate ledger** | Version-controlled delivery ledger in the deployable repository. No runtime dependency. | Only a reviewed `main` revision may be entered as a candidate. Deployment remains user-controlled. | No database changes. | **Release traceability SLI:** 100% of candidate commits record migration set, owner, verification, and rollback revision. A missing field blocks the candidate. | Review a candidate before commit and reject it if its route, authority, test, rendering, or rollback field is missing. | Re-deploy the prior verified SHA; do not use force-push or history rewrite. | This ledger, `PLAN.md`, exact commit SHA, `git ls-remote` confirmation, and deployment verification supplied after the user deploys. |
| **E0.2 — Incident operating model** | Repository runbook and incident template; later linked from an operational console. | Incident commander has operational coordination authority only; product mutations retain their own server controls. | Future, explicitly approved `incident_records` and `incident_updates` objects only after an operational design review. | Acknowledgement objectives: SEV-1 15 minutes, SEV-2 30 minutes, SEV-3 4 business hours, SEV-4 2 business days. Missed acknowledgement must be visible to the assigned owner. | Simulate a booking-admission outage and verify assignment, escalation, customer-update responsibility, and handoff records. | Runbook directs a safe feature pause or rollback; it must never prescribe direct production data edits without a separate approved procedure. | Named severity owner, on-call/escalation roster supplied by the deployment operator, tabletop transcript, and candidate SHA. |
| **E0.3 — Production-candidate gate** | A machine-readable release checklist and evidence bundle, evaluated before the user deploys. | A missing migration state, failed isolation evidence, unresolved high-severity defect, missing rollback revision, or absent incident owner is a **NO-GO**. | Migration registry plus the exact `supabase/migrations` set in the candidate. | **Gate SLO:** zero unknown critical controls at candidate approval. Alert or block on any unknown value. | Deliberately remove a required evidence entry and verify the checklist fails closed. | Hold deployment; retain last verified candidate as rollback target. | Complete checklist, test artifacts, SHA, migration ordering, deployment owner acknowledgement. |

## E1 — Booking continuity and appointment recovery

### E1.1 — Governed recovery read surface

**Business outcome.** An operator with verified booking access can triage recovery work for only their own company. The initial release is deliberately read-only. It does not expose a speculative voice-agent flow, autonomous calling, booking mutation, customer reschedule, or provider replay.

| Field | Execution requirement |
| --- | --- |
| Runtime and architecture | Authenticated TanStack server function and dashboard route. The route is filtered by the canonical dashboard permission map; server access must remain authoritative even if a caller reaches the route directly. The current foundation is `followup_tasks` and the bounded operational snapshot, not a new queue engine. |
| Authority boundary | Current operations evidence is owner/owner-member scoped in `booking-operations.functions.ts`. Generic company membership is insufficient for a recovery release unless the server function checks the same operational authority. Client permission checks are navigation affordances only. |
| Existing database objects | `public.bookings`, `public.followup_tasks`, `public.reminders`, `public.companies`, `public.company_members`, `public.user_roles`, `public.role_permissions`, and `public.user_custom_roles` / `public.custom_role_permissions` where custom roles are enabled. Existing idempotent follow-up identity is `followup_task_uniq_key` on `(company_id, kind, ref_booking_id)`. |
| Explicit limitations | `followup_tasks` is an operational task table, not an immutable customer-contact history. `voice_call_schedules` is a future-compatible schema only; it has no current QBX runtime and is not a recovery action surface. |
| SLI/SLO | **Queue readability SLI:** percentage of successful authorized queue reads with an explicit `ok`, `empty`, `partial`, `unavailable`, or `forbidden` outcome. **SLO:** no silent conversion of an unavailable dependency to an empty queue. |
| Alert and degradation | The route must distinguish an empty queue from a server/data failure. Repeated authoritative-read failures feed the future incident/observability milestone; until that exists, the returned degraded state is the mandatory operator signal. |
| Failure scenarios | Cross-tenant task identifier; authenticated user without operational authority; no linked company; task table unavailable; no tasks; stale/partial operational snapshot. |
| Rollback/recovery | Revert the route and its server adapter to the last verified SHA. No booking or provider data is changed by E1.1. |
| Required proof | Focused server-authority tests, cross-tenant denial test, unauthorised-route test, owner-authorised fixture test, mobile and desktop rendered route evidence, build result, candidate SHA, and user-run deployment verification. |

### E1.2 — Recovery task status control

**Business outcome.** A narrowly authorized operator can change only a recovery task’s closed-vocabulary status, with a tenant-scoped lookup and audit event. The release must not treat task closure as proof that a customer was contacted or an appointment was recovered.

| Field | Execution requirement |
| --- | --- |
| Runtime and architecture | Authenticated command handler using the canonical task status contract. The command must re-check company and operational authority server-side before every mutation. |
| Authority boundary | Status updates require a formally reviewed operational role/permission. Until that permission is present in both the canonical permission registry and server evaluator, the dashboard remains read-only. |
| Existing database objects | `public.followup_tasks` with statuses `open`, `in_progress`, `closed`, and `cancelled`; `public.bookings`; existing audit/security event mechanisms. |
| Proposed object, not yet created | `public.recovery_task_events` only if an existing immutable audit record cannot capture actor, prior state, new state, reason, request correlation ID, and idempotency key. Creation requires a separately reviewed migration and RLS policy. |
| SLI/SLO | **Command integrity SLI:** 100% of status writes record actor, tenant, before/after status, and request correlation ID. **SLO:** zero cross-tenant status changes. |
| Alert and degradation | Denied mutation attempts become security/audit events. Database or audit-write uncertainty fails the command closed; the interface must say the status was not confirmed. |
| Failure scenarios | Same request replayed; stale task after another operator update; cross-tenant task ID; audit write fails; permission revoked between page load and click. |
| Rollback/recovery | Disable the command feature flag or revert its candidate SHA. Do not bulk-reopen or delete tasks; repair through an audited, idempotent administrative procedure. |
| Required proof | Mutation-denial and replay tests, audit assertion, rendered confirmation/error states, migration/RLS evidence if a new event table is required, and candidate SHA. |

### E1.3 — Durable delivery and safe replay

**Business outcome.** Retried notification, webhook, and recovery delivery cannot duplicate an external side effect.

| Field | Execution requirement |
| --- | --- |
| Current foundation | `public.reminders` has a unique idempotency key; `public.inbound_webhook_events` protects inbound duplicate processing; `public.job_queue` and the current adapter are a queue foundation only. |
| Confirmed gap | The current `job_queue` shape has no transactional linkage to a booking lifecycle write, durable lease/ownership claim, or safe outbound replay contract. This is not a proven transactional outbox. |
| Required design before coding | Define a transactional outbox row that is inserted in the same database transaction as the authoritative lifecycle change; include tenant ID, aggregate type/id, deterministic idempotency key, payload version, channel/provider, attempt/lease state, correlation ID, and terminal outcome. Define an inbox/provider response record before sending any external action. |
| Proposed objects, not yet created | `public.booking_outbox`, `public.delivery_attempts`, and a lease-safe claim function. Names are placeholders until the migration design review; no schema claim is implied by this ledger. |
| Runtime and architecture | Deterministic worker managed by the user’s deployment environment, not an AI-driven or Manus-scheduled polling loop. A database-backed worker or hosted queue processor must use leases, bounded retries, circuit-breaking, metrics, and a dead-letter/reconciliation path. |
| SLI/SLO and alert | Queue age, lease expiry, success rate, retry exhaustion, provider-failure rate, and duplicate-prevention outcomes. Alert on Tier-1 queue age and retry exhaustion according to deployment-specific thresholds approved by operations. |
| Test scenario | Commit crash before dispatch; process crash after provider acceptance before acknowledgement; duplicate event; lease expiry; provider timeout; replay after recovery; out-of-order webhook. |
| Rollback/recovery | Pause dispatch, preserve outbox rows, identify provider acknowledgement by idempotency key, then replay only selected safe records. Never delete work to make the queue look healthy. |
| Required proof | Isolated migration rehearsal, worker integration tests, duplicate-provider simulator, manual replay approval record, metrics/alert observation, runbook, candidate SHA, and user-controlled deployment evidence. |

### E1.4 — Reconciliation and human-safe repair

**Business outcome.** Operators can see a concrete divergence between the authoritative booking lifecycle and payment, notification, calendar, or future voice-provider state, then follow a governed repair path.

| Field | Execution requirement |
| --- | --- |
| Authority boundary | Booking state remains authoritative. Provider-state imports are evidence and must never overwrite the booking without a server-side transition check and approval. |
| Database objects | Existing `public.bookings`, `public.reminders`, `public.inbound_webhook_events`, `public.followup_tasks`, and provider-specific ledgers only when their lifecycle and RLS are verified. |
| Proposed object, not yet created | `public.reconciliation_findings` with tenant ID, source state hashes, severity, detected timestamp, remediation status, actor, and immutable resolution record. |
| SLI/SLO and alert | Reconciliation coverage, unresolved critical finding age, divergence rate, and repair failure rate. Critical lifecycle divergence must create an incident/recovery signal rather than silently retrying. |
| Test scenario | Delayed provider webhook; calendar conflict; DST boundary; message provider outage; partial database failure; payment/booking state mismatch. |
| Rollback/recovery | Stop automatic repair, retain source evidence, and assign an operator task. All repair commands must be idempotent and logged. |
| Required proof | Disposable-environment scenario record for every listed divergence, server-authority test, no-auto-mutation assertion, runbook, and candidate SHA. |

## E2 — Tenant authority, privacy, and data protection

| Milestone | Architecture/runtime | Authority and exact objects | SLI/SLO and alert | Test scenario | Rollback/recovery | Required evidence |
| --- | --- | --- | --- | --- | --- | --- |
| **E2.1 — Tenant isolation evidence** | Per-surface server/RLS contract suite and a disposable authenticated target. | Existing tenant objects include `bookings`, `followup_tasks`, `reminders`, `pages`, `forms`, newsletter data, files, integrations, webhooks, audit records, `company_members`, and RLS helpers such as `is_company_member`. A client-side route guard is never evidence. | **Isolation SLI:** 100% denial for cross-tenant direct reads and mutations in the tested matrix. Any unexpected allow is SEV-1 until triaged. | Owner/staff/customer/anonymous direct-route and mutation matrix, including guessed IDs and revoked membership. | Stop the affected route/worker and revert to the prior verified revision; assess audit logs and incident notification needs before data repair. | Exact target schema revision, RLS test output, test data disposal proof, affected-surface matrix, SHA. |
| **E2.2 — Data-rights and offboarding workflow** | Asynchronous, auditable workflow with lifecycle states and failure recovery; no long request directly deletes data. | Proposed reviewed objects only: `data_rights_requests`, `legal_holds`, `tenant_offboarding_jobs`, and immutable events. Existing tenant RLS applies throughout. | Request age, completion rate, export integrity, deletion failure rate, legal-hold violation count. Alert on missed statutory/contractual deadline and destructive-job failure. | Export, correction, deletion, legal hold, partially failed offboarding, and restore-after-erroneous-deletion in an isolated copy. | Halt destructive jobs, preserve tombstones/audit evidence, restore only from verified recovery point in isolation first. | Security/legal approval, migration/RLS, state-machine tests, isolated rehearsal, runbook, SHA. |
| **E2.3 — Secrets and restore custody** | Server-only encrypted-secret lifecycle and backup custody verified against the real deployment environment. | Existing `company_secrets`, `backup_runs`, `backup_health_config`, `wal_archive_state`, and `drill_results`; schema presence does not prove encrypted custody or restore capability. | Secret rotation age, revocation latency, backup freshness, WAL freshness, restore-drill compliance. Unknown telemetry is an alerting state, not zero lag. | Key rotation, revocation, access denial, stale backup signal, isolated restore and integrity checks. | Emergency revoke/disable, restore documented previous secret version only under controlled procedure, isolate before production recovery. | Deployment evidence of encryption/custody, rotation/revocation test, isolated restore rehearsal, SHA. |

## E3 — Incident management, observability, and disaster recovery

| Milestone | Architecture/runtime | Authority and exact objects | SLI/SLO and alert | Test scenario | Rollback/recovery | Required evidence |
| --- | --- | --- | --- | --- | --- | --- |
| **E3.1 — Truthful DR health** | Extend the existing DR engine and super-admin surface; do not create a parallel DR dashboard. | `backup_runs`, `drill_results`, `backup_health_config`, and `wal_archive_state` are super-admin/service-role operational data. Tenant users never access this data. | Tier 1: RPO ≤15 minutes and RTO ≤1 hour; Tier 2: RPO ≤1 hour and RTO ≤4 hours; Tier 3: RPO/RTO ≤24 hours. Alert on missing/stale data, target breach, failed drill, and unobserved WAL monitor. | Missing `backup_runs`; absent WAL observation; stale archive state; failed drill; target breach; invalid restore result. | Mark health **unknown** or **breached**, pause unsafe recovery claims, investigate source telemetry, and restore only under the approved runbook. | Super-admin denial test, explicit unknown-state test, server contract, rendered health surface, alert exercise, isolated drill evidence, SHA. |
| **E3.2 — Incident console and operational controls** | Incident console connects to durable audit/event systems and gated server controls. | Existing controls may include tenant suspension and integration circuit breakers; each control requires its own server check, audit record, and rollback state. Future kill-switch objects must be separately migrated/reviewed. | API availability, booking admission, job age, queue depth, provider errors, rate-limit rejection, backup freshness, drill health. Each has a documented owner and threshold. | Bad deploy, dependency outage, accidental deletion, regional unavailability, credential compromise, abusive traffic, provider outage. | Every control has an explicit restore/disable sequence and no destructive “reset” shortcut. | Control-by-control authority tests, audit evidence, alert observation, tabletop report, SHA. |
| **E3.3 — DR simulation cadence** | Isolated restores and application checks run under the customer’s production-equivalent infrastructure. Deterministic checks use the deployed job runtime, not ephemeral development sessions. | `drill_results` records measured start/end, backup age, WAL gap, validation counts, health checks, operator, and notes. | Weekly WAL continuity; monthly restore; quarterly timed DR drill, subject to deployment operator agreement. Any missed required drill is a visible compliance breach. | Bad migration; database restore; queue replay; provider outage; compromised credential. | Retain drill artifacts; file remediation; rerun the same scenario to demonstrate closure. | Drill ID, isolated environment evidence, measured RPO/RTO, validation result, lessons/remediation, rerun result, SHA. |

## E4 — Governed product surfaces and expansion limits

| Surface | Current candidate posture | Authority and release condition | Explicitly withheld until evidence exists |
| --- | --- | --- | --- |
| Content workspace | `/dashboard/content` is a published navigation hub to existing Posts, Pages, Newsletter, Forms, and Booking embed routes. | Canonical permission-filtered navigation, child-route guards, server-backed product-specific authority, responsive route evidence, candidate SHA. | Broader newsletter automation and standalone public form expansion. |
| Posts and pages | Existing CMS/page routes are candidate foundations. | Require current permission, server, lifecycle, error-state, and deployed verification before a broad release claim. | Unreviewed publication automation or tenant-crossing media access. |
| Newsletter and forms | Existing UI is intentionally narrow and forms require tenant binding. | Each mutation must be tenant-bound server-side and receive focused isolation tests before its release. | Public campaigns, customer webhooks, and broad autonomous delivery. |
| Booking embed | Existing supported embed route remains an approved configuration surface only. | Must maintain explicit tenant ownership, abuse controls, and direct-route server tests. | Standalone arbitrary embeds, custom domains, public API keys, SDK, and MCP. |
| Recovery workspace | E1.1 starts as a narrow, guarded read surface. | Requires owner/operational authority parity, honest degraded state, tenant test matrix, render proof, and candidate SHA. | QBX outbound calls, AI confirmation/decline/reschedule, automatic recovery, and provider replay. |

## Candidate evidence record

Every milestone commit adds one row below. Blank fields intentionally mean the capability is not yet evidenced.

| Milestone | Route or operational surface | Server authority | Migration/policy set | Automated evidence | Rendered evidence | Rollback SHA | Candidate SHA | Deployment verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E0.1 | This ledger and `PLAN.md` | GitHub review and exact staging protocol | None | Markdown consistency review and `git diff --check` | Not applicable | Prior verified `main` SHA | Pending first ledger commit | User-controlled after deployment |
| E1.1 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| E1.2 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| E1.3 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| E1.4 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| E2.1 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| E3.1 | Existing super-admin DR surface, verification pending | Pending | Existing Phase 18 objects, verification pending | Pending | Pending | Pending | Pending | Pending |
| E3.2/E3.3 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |

## Known blockers and non-claims

The current `phase-12-release-gate.test.ts` reports the `policy-content-contract` blocker. It is not caused by the Content workspace and remains a release blocker until it is independently resolved. The repository also contains DR, reminder, queue, inbound webhook, and backup foundations, but no current evidence permits a production claim that backups restore, WAL freshness is monitored, queue jobs have a transactional outbox guarantee, or provider side effects can be safely replayed. These are explicit implementation and rehearsal milestones, not omissions to hide with UI.

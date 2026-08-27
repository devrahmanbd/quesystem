# Phase 9 DevOps Handoff — Governed Disaster-Recovery Health

**Audience:** Authorized DevOps, database, security, incident-management, and release operators.
**Scope:** Controlled validation and rollout of the Phase 9 aggregate, read-only disaster-recovery health model and legacy operation retirement.
**Forbidden targets:** Do **not** use `que.qubickle.com`, its Germany production host, production database, customer records, real backup locations, provider credentials, or externally connected infrastructure for this task.

> **Safety boundary:** This change permits visibility only. A “current” state means only that the redacted model read current-looking source evidence. It is not an execution request, successful backup proof, recovery certification, restore authorization, drill result, RTO/RPO compliance guarantee, alert delivery confirmation, or operational readiness declaration.

## 1. Change inventory

| Item | Path or name | Operational significance |
| --- | --- | --- |
| Scope | `docs/phase-9-governed-dr-health-scope-2026-08-27.md` | Holds the binding no-control/no-automation scope. |
| Migration | `supabase/migrations/20260827160000_governed_dr_health_read_model.sql` | Adds redacted health/drill read RPCs, super-admin assertion, aggregate projections, direct-table privilege revocation, and explicit application grants. It does not add a backup or restoration command. |
| Canonical console | `/dashboard/reliability` | Read-only current/stale/unknown/empty/denied/unavailable operator evidence. No button may start, confirm, schedule, retry, acknowledge, or alter recovery work. |
| Retired legacy surfaces | `backup.functions`, `disaster-recovery.server`, `admin.dr.functions`, old admin DR route/panel, and `/api/public/hooks/backup` | Legacy backup/restore/drill/WAL/alert/hook behaviors must fail closed before effects. |
| Authority fixture | `tests/security/governed-dr-health-authority.local.sql` | Inserts synthetic evidence under a single rollback-only transaction, validates read/redaction/denial/direct-write boundaries, then rolls back. It does not perform a recovery operation. |
| Guarded runner | `scripts/run-p9-governed-dr-health-authority-local.sh` | Requires an explicit target marker, loopback-only URL, temporary P9 database name, and migration/RPC readiness before using `psql`. It never applies migrations. |
| Package command | `pnpm run test:security:governed-dr-health-local` | Runs the guarded fixture only after operator-supplied, non-production inputs satisfy every guard. |

## 2. Pre-flight and stop conditions

Use an approved non-production disposable or sanitized restored copy, apply migrations strictly in repository order, retain a compatible application revision, identify incident and rollback owners, and stage only synthetic recovery evidence. Never log or publish backup object paths, checksums, WAL segments, production hosts, database URLs, restore commands, provider details, customer data, or secret material.

| Check | Required condition |
| --- | --- |
| Migration order | Apply all repository migrations through Phase 8 before `20260827160000_governed_dr_health_read_model.sql`. |
| Target safety | The runner must see `SECURITY_TEST_TARGET=p9-local-disposable`, a loopback `P9_LOCAL_DATABASE_URL`, and a database named `quesystem2_p9_disposable…` or `quesystem2_p9_restored…`. Remote or production-like targets are a hard stop. |
| Application pairing | The deployed non-production revision contains both governed read routes and retired legacy backup/restore/drill/WAL/alert/hook modules. Do not apply the migration beside an older app that exposes a legacy control. |
| Evidence discipline | Seed only approved synthetic facts. Read-model results must be aggregated/redacted. Do not insert or reproduce a real backup, WAL, drill, recovery, or customer fact. |
| Egress visibility | Have appropriate non-production audit/egress observation active. Any backup invocation, write outside fixture transaction, external notification, provider/network call, queue/worker activation, webhook, cron, or automated action is unexpected and stops the exercise. |
| Full-suite condition | `domain-isolation-server.test.ts` needs an isolated backend service. Its present unconfigured timeout is a test-environment blocker, not permission to weaken the tenant-isolation contract. |

## 3. Disposable migration and authority rehearsal

An authorized operator applies migrations through Phase 9 in order. Then, on the designated local disposable/restored database only, run:

```bash
SECURITY_TEST_TARGET=p9-local-disposable \
P9_LOCAL_DATABASE_URL='postgresql://…@127.0.0.1:5432/quesystem2_p9_disposable…' \
pnpm run test:security:governed-dr-health-local
```

The runner must refuse missing marker/URL, production-like URL text, non-loopback host, invalid temporary database name, or missing P9 tables/RPCs before it runs the fixture. The SQL fixture uses `BEGIN` and `ROLLBACK`; the final success marker must appear only after rollback. Keep redacted logs showing source SHA, timestamp/time zone, operator, target category, migration status, assertion outcome, and transaction rollback. Do not bypass a refusal by relaxing URL guards, using a remote database, granting application table access, reducing authority requirements, exposing sensitive evidence, or re-enabling a retired function.

| Fixture evidence | Required expected result |
| --- | --- |
| Authorized read | Synthetic current evidence is visible as the bounded aggregate model only to a super administrator. |
| Truth states | Synthetic missing and old evidence is `unknown`/`stale` and non-compliant. It must not appear green by omission. |
| Privilege boundary | Authenticated non-admin and anonymous calls to governed RPCs fail; application direct reads and writes to DR tables fail. |
| Projection redaction | Output does not include an object path, checksum, raw WAL segment, host, database URL, customer identifier, recovery command, secret, or sensitive operator note. |
| No side effect | Fixture does not invoke backup/restore/drill/WAL/alert functions or external services; its synthetic rows are removed by rollback. |

## 4. Controlled application acceptance and containment proof

Deploy the matching revision only to an authorized isolated environment with synthetic data. Confirm the console has explicit read-only wording and safely renders current, stale, unknown, empty, denied, unavailable, and error/recovery states. Every legacy admin panel and public backup hook must remain retired. Test route/process containment only with a safe local harness; never call a real backup provider or operational endpoint.

| Scenario | Expected observation |
| --- | --- |
| Authorized administrator | Receives only aggregate/redacted health and drill evidence on `/dashboard/reliability`, with no operational control. |
| Other authenticated role / anonymous user | Cannot read governed health, drill evidence, or direct source tables. |
| Missing or delayed facts | The UI says `Unknown` or `Stale`; no text says “protected,” “recovered,” “backed up,” or “compliant” without matching evidence. |
| Legacy UI/server/hook | Attempts end as a retired `410` outcome before data mutation or external work. |
| Egress/side effect check | Audit logs show no backup, restore, drill, alert, notification, provider, webhook, queue, worker, cron, or network operation. |
| Unavailable backend | The console uses its error/recovery presentation and does not fabricate health. |

## 5. Failure response and data-preserving rollback

Stop rollout on a failed migration, direct table access, cross-role exposure, redaction failure, a false-green unknown state, a legacy control that does not fail closed, an unexpected write, a background job, or any external egress. Preserve redacted diagnostics and use the organization’s approved incident process. Do not reactivate a backup button, old hook, direct table grant, background job, alert dispatcher, or provider configuration to make an acceptance test pass.

Database rollback after recovery facts exist requires a data-preserving, operator-reviewed procedure. The application compatibility rollback must keep health views conservative, preserve legacy-operation retirement, and avoid claiming the system can restore. Recovery execution/rehearsal belongs to a separate approved operational runbook with ownership, segregated data, evidence retention, incident communications, and compensation/remediation controls.

## 6. Separate authorization required for future reliability operations

Backup schedules, storage destinations, encryption/key custody, restore execution, recovery drills, WAL management, retention, verification jobs, monitoring, live alerts, notifications, providers, webhooks, queues/workers, cron, APIs/SDK/MCP, AI, calendar work, customer actions, or autonomous remediation remain out of scope. Before any activation, obtain separately approved authority, least privilege, environment isolation, abuse/rate control, data classification/retention, secret custody, idempotency/replay/compensation model, observability, incident/rollback procedure, controlled execution proof, and release-owner approval.

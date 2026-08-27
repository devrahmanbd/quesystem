# Phase 7 DevOps Handoff — Governed Booking Communication Intents

**Audience:** Authorized DevOps, database, security, and release operators.
**Scope:** Controlled rehearsal and deployment of the Phase 7.1 durable booking-lifecycle intent ledger and legacy outbound-communications containment.
**Prohibited target:** Do not run this migration, local authority fixture, or acceptance procedure against `que.qubickle.com`, its production database, provider credentials, customer records, or external providers from this repository task.

> **Safety boundary:** The Phase 7.1 design records `delivery_disabled` internal lifecycle facts. It does not authorize, schedule, or perform delivery. A passing migration or a dashboard view is not evidence that a recipient has consented, been contacted, received content, or has a valid action link. Treat any attempted provider call as a rollout failure for this increment.

## 1. Change inventory

| Item | Path or name | Operational significance |
| --- | --- | --- |
| Migration | `supabase/migrations/20260827140000_governed_booking_communication_intents.sql` | Creates governed intent/event records, exact closed state vocabulary, booking triggers, RLS, read-only application table privileges, `communications.manage`, and legacy provider/credential containment. |
| Authority fixture | `tests/security/governed-communication-intents-authority.local.sql` | Uses disposable tenants and identities within `BEGIN`/`ROLLBACK` to prove authorization, trigger, idempotency, integrity, direct-write, and disabled-delivery boundaries. |
| Guarded runner | `scripts/run-p7-governed-communication-intents-authority-local.sh` | Requires `SECURITY_TEST_TARGET=p7-local-disposable`, `P7_LOCAL_DATABASE_URL`, loopback-only host, a visibly temporary database name, migration/RPC readiness, and a transaction-local test marker. |
| Registered command | `pnpm run test:security:governed-communication-intents-local` | Invokes the guarded runner. Missing/unsafe input must refuse before a database connection. |
| Canonical read model | `/dashboard/communications` and `listGovernedCommunicationIntents` | Redacted tenant-scoped visibility only. It must never be expanded during this change window into send, retry, template, credential, token, or provider controls. |
| Contained legacy surfaces | legacy notification dispatcher, booking post-transition calls, public reminder cron, notification dashboard, company communications secret fields, generic notification update fields, integration communication credentials, and webhook test | Must remain explicitly disabled or retired. Unrelated payment and calendar settings are not a reason to reactivate communications functionality. |
| Adjacent safety repair | `tests/security/governed-booking-embed-authority.local.sql` | The Phase 6 rollback-only fixture now explicitly sets its transaction-local marker before asserting it, correcting its own non-production guard. |

## 2. Pre-flight, sequencing, and stop conditions

DevOps must designate an approved non-production disposable or sanitized restored database, confirm ordered repository migrations through Phase 6, obtain the environment’s approved backup/snapshot, identify an incident and rollback owner, and prepare the matching application revision. Do not use a production clone carrying customer data. Do not paste a database URL into tickets, repository files, test artifacts, or chat transcripts.

| Check | Required condition |
| --- | --- |
| Migration sequence | All repository migrations through `20260827130000_governed_booking_embed_publications.sql` precede `20260827140000_governed_booking_communication_intents.sql`. |
| Target | The local authority runner accepts only `127.0.0.1` or `localhost` and a visibly temporary database name. A remote or production-like target is a stop condition. |
| Application pairing | The matching application revision contains the governed read model and legacy containment source. Do not migrate first then retain an older app that may call legacy dispatch/configuration paths. |
| Existing credentials | The migration preserves legacy communications values but blocks their insertion/change. Inventory, access, retention, and deletion decisions require separate authorized handling; never print values in logs. |
| Provider observability | Prepare egress/audit monitoring appropriate to the non-production environment. Any email/SMS/WhatsApp/voice/QBX/webhook/calendar action during rehearsal is unexpected and must halt the exercise. |
| Stop conditions | Stop on non-disposable target, migration readiness failure, unexpected provider/network egress, direct-write success, false delivery claim, cross-tenant read, missing rollback owner, or incompatible application revision. |

## 3. Disposable migration and authority rehearsal

Use the organization’s approved migration operator to apply repository migrations in order. After Phase 7 is present, run the guarded fixture with an operator-provided, redacted, loopback URL:

```bash
SECURITY_TEST_TARGET=p7-local-disposable \
P7_LOCAL_DATABASE_URL='postgresql://…@127.0.0.1:5432/temporary_approved_copy' \
pnpm run test:security:governed-communication-intents-local
```

The command must refuse a missing URL, remote host, production-like target/name, missing migration/function/table readiness, or missing test marker before `psql` is used. The fixture runs in one transaction and must end with `ROLLBACK`. Retain redacted migration state, command output, code SHA, timestamp/time zone, operator identity, and test result. A failure blocks rollout; do not loosen RLS, grant direct writes, re-enable a dispatcher, or mark an intent delivered to make a fixture pass.

| Required fixture assertion | Expected result |
| --- | --- |
| Booking producer | A real disposable booking insert creates one `booking_created` intent and one immutable `created` event, both with `delivery_disabled` and `outbound_delivery_not_enabled`. |
| Lifecycle changes | Cancellation/reschedule generate only the matching bounded lifecycle intent at the correct operation version; unrelated updates do not generate one. |
| Idempotency and integrity | Repeated physical trigger/replay cannot duplicate the semantic intent. Foreign tenant/booking combinations and non-trigger state/provenance are rejected. |
| Tenant authority | Direct owner and delegated `communications.manage` reader see only their tenant; staff, unlinked, anonymous, and cross-tenant callers are denied. |
| Append-only and privileges | Intent/event updates/deletes and application direct inserts fail; application roles cannot mutate the ledger. |
| Legacy containment | Notification template/log writes, communications credential changes, legacy dispatcher/cron pathways, generic notification configuration, and webhook test exposure do not produce a delivery path. |

## 4. Controlled application acceptance

After the disposable rehearsal passes, deploy the matching revision only to a coordinated non-production environment with test tenants and non-sensitive bookings. Capture the following, without delivering communications or using provider credentials:

| Scenario | Required observation |
| --- | --- |
| New booking | One redacted `booking_created` row appears for the tenant with the fixed disabled state/reason. No email/SMS/WhatsApp/call/QBX/webhook/calendar/cron/queue event occurs. |
| Cancellation | One redacted `booking_cancelled` row follows the authoritative lifecycle change without a provider action. |
| Reschedule | One redacted `booking_rescheduled` row follows the authoritative lifecycle change without a provider action. |
| Company owner and delegated manager | Can view the canonical console’s bounded records and its explicit delivery-disabled disclosure. |
| Staff, unlinked, cross-tenant, and anonymous actors | Cannot retrieve the ledger or reach a provider/configuration action through direct routes or server operations. |
| Legacy routes | Notifications dashboard, public reminder cron, dispatcher/configuration/webhook-test routes behave as retired/disabled and do not mask a delivery attempt as success. |
| Failures | Unavailable data is represented as unavailable; no client/UI path claims customer contact or delivery. |

Record only role, route, tenant-safe test identifier, result, relevant response/log category, timestamp, deployed SHA, and redacted egress observation. Do not record customer data, raw recipient fields, provider credentials, source secrets, provider payloads, or token values.

## 5. Safe failure response and rollback

If a migration, fixture, tenant-isolation check, trigger, UI, or containment observation fails—or any outbound action occurs—stop the rollout. Preserve redacted diagnostics, disable access through an application-compatible maintenance/hotfix response, and use the environment’s approved recovery procedure.

Do **not** restore legacy direct dispatch, public reminder cron, provider/webhook test endpoints, generic notification mutations, raw credential mutation, table direct writes, automatic retries, calendar write-back, or a false `sent`/`delivered` state as rollback. Do not drop governed intent/event records or roll the database backward after records exist without a data-preserving, operator-reviewed procedure. Keeping delivery disabled is the immediate containment control.

## 6. Separate approval required for any future delivery

This handoff does not approve customer action links, consent/opt-out, templates, reminders, workers/queues, provider credentials, email, SMS, WhatsApp, voice, call/PBX/QBX, AI, callbacks, webhooks, calendar write-back, analytics, custom domains/DNS, SDK/MCP/API access, or automation. Each needs separately reviewed authority, consent/purpose, minimization/retention, template and action integrity, credential custody, provider-result truth, rate/abuse controls, retries/recovery/compensation, human approval where applicable, kill switch, sandbox evidence, and release-owner approval.

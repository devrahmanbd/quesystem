# Phase 8 DevOps Handoff — Governed Developer-Key Lifecycle

**Audience:** Authorized DevOps, database, security, and release operators.
**Scope:** Controlled rehearsal and deployment of Phase 8’s tenant-governed, persistently disabled test-credential lifecycle and legacy developer-platform containment.
**Prohibited targets:** Do **not** run this migration, authority fixture, or acceptance procedure against `que.qubickle.com`, its production database, customer records, credentials, provider infrastructure, or any public endpoint from this repository task.

> **Safety boundary:** Phase 8 records a one-time, test-only secret during authorized issuance but leaves every credential `issuance_disabled`. A passing migration, UI view, or a displayed key is not evidence that any API route, SDK, MCP server, webhook, provider, automation, calendar integration, or customer action is authorized. Treat any accepted legacy API key, successful webhook signature, network delivery, or external automation during rehearsal as a rollout failure.

## 1. Change inventory

| Item | Path or name | Operational significance |
| --- | --- | --- |
| Migration | `supabase/migrations/20260827150000_governed_developer_key_lifecycle.sql` | Adds governed key/event lifecycle authority, redacted read RPC, immutable event rules, RLS, direct-table privilege revocation, and legacy API-key privilege containment. |
| Authority fixture | `tests/security/governed-developer-keys-authority.local.sql` | Creates disposable tenant/identity evidence inside `BEGIN`/`ROLLBACK` to test one-time issuance, redaction, tenant authority, denial, stale version, revocation, immutability, direct-write denial, and no reactivation. |
| Guarded runner | `scripts/run-p8-governed-developer-keys-authority-local.sh` | Requires `SECURITY_TEST_TARGET=p8-local-disposable`, `P8_LOCAL_DATABASE_URL`, loopback-only host, an obviously temporary database name, migration/RPC readiness, and a transaction-local test marker before it invokes `psql`. |
| Registered command | `pnpm run test:security:governed-developer-keys-local` | Starts the guarded fixture. Missing or unsafe input must refuse before a database connection. |
| Canonical console | `/dashboard/developers` and `listGovernedDeveloperKeys` | Bounded tenant read/list plus authorized issuance/revocation lifecycle management. It may not be expanded in this change window into endpoint activation, scopes, rotation, traffic, provider, webhook, SDK, MCP, or automation controls. |
| Legacy developer settings | `/account/developers` | Static retirement surface; it must not regain personal-key creation or active API configuration. |
| Contained API surfaces | `src/routes/api/v1/*`, `src/lib/api-v1-auth.server.ts`, and `src/lib/api-keys.server.ts` | All old API-v1 routes must respond `410` no-store before auth/data work; legacy key helpers must remain fail closed. |
| Contained webhook surfaces | `src/lib/webhooks.server.ts`, `src/lib/customer-webhooks.server.ts`, and `/api/public/cron/webhooks` | Must remain inert or retired; do not sign, test-send, deliver, enqueue, retry, replay, or call an external target. |

## 2. Pre-flight, sequencing, and stop conditions

DevOps must designate an approved non-production disposable or sanitized restored database, confirm ordered repository migrations through Phase 7, obtain the environment’s approved backup/snapshot, identify incident and rollback owners, and stage the matching application revision. Do not use a production clone carrying customer data. Never paste a database URL, raw issued credential, digest, or secret into tickets, repository files, browser artifacts, logs, or chat transcripts.

| Check | Required condition |
| --- | --- |
| Migration sequence | All repository migrations through `20260827140000_governed_booking_communication_intents.sql` precede `20260827150000_governed_developer_key_lifecycle.sql`. |
| Target | The Phase 8 runner accepts only `127.0.0.1` or `localhost` with a visibly temporary database name. A remote, production-like, or customer-data target is a stop condition. |
| Application pairing | The tested app revision contains the governed console and every legacy API/webhook retirement module. Do not migrate first while retaining an older application that may accept a legacy key or deliver a webhook. |
| Secret discipline | Use a synthetic issuance in the disposable target only. Do not preserve the raw returned secret beyond the immediate test assertion; do not copy it into output. |
| Egress observability | Capture non-production egress/audit visibility appropriate to the environment. Any accepted public API auth, webhook delivery/signing, provider call, queue/cron execution, or external network action is unexpected and halts the exercise. |
| Stop conditions | Stop on non-disposable target, migration readiness failure, raw-secret/digest exposure, direct table access, cross-tenant visibility, accepted legacy key, successful webhook verification, unexpected egress, missing rollback owner, or incompatible application revision. |

## 3. Disposable migration and authority rehearsal

Use the organization’s approved migration operator to apply repository migrations in order. When Phase 8 is present, run the guarded fixture using an operator-provided, redacted loopback URL:

```bash
SECURITY_TEST_TARGET=p8-local-disposable \
P8_LOCAL_DATABASE_URL='postgresql://…@127.0.0.1:5432/quesystem2_p8_disposable…' \
pnpm run test:security:governed-developer-keys-local
```

The runner must refuse a missing URL, remote host, production-like target/name, missing migration/table/RPC readiness, or missing transaction marker before `psql` is used. The fixture runs in a single transaction and must end with `ROLLBACK`. Retain only redacted migration state, command output, source SHA, timestamp/time zone, operator identity, and test result. A failure blocks rollout; do not loosen RLS, grant direct table access, expose a digest, substitute the legacy API-key helper, or change a record to active to make a fixture pass.

| Required fixture assertion | Expected result |
| --- | --- |
| Authorized issuance | Owner/delegate issuance produces one test-only `issuance_disabled` record and immutable issuance event. The fixture keeps the secret inside SQL assertion scope and never prints it. |
| Redacted read model | The authorized list exposes only the approved bounded projection; it has no raw secret or digest. |
| Tenant authority | Direct owner and delegated `developer_keys.manage` operator see only their tenant; staff, unlinked, anonymous, and cross-tenant actors are denied. |
| Direct access and immutability | Application roles cannot select/insert/update/delete key/event tables; events cannot be altered or removed; a direct status mutation fails. |
| Revocation/versioning | Authorized revoke succeeds once at the correct expected version; stale revision fails; revoked records cannot be reactivated. |
| Legacy containment | `api_keys` direct privilege path stays unavailable; no legacy key can reach a route, and no old webhook surface creates delivery/queue/retry behavior. |

## 4. Controlled application acceptance

After the disposable rehearsal passes, deploy the matching revision only to a coordinated non-production environment with synthetic tenants and test data. Capture the following without activating any external system.

| Scenario | Required observation |
| --- | --- |
| Authorized console | Owner and delegated operator see the canonical console and an explicit external-access-disabled disclosure. |
| Credential issuance | The one-time display is shown only once, no normal history view contains it, and the resulting record states “Issued — API disabled.” Refresh/reload does not recover raw material. |
| Revocation | The record transitions through the authorized versioned path, displays revoked state, and cannot reactivate. |
| Denial | Staff, unlinked, cross-tenant, and anonymous actors cannot list, issue, revoke, access direct rows, or reach an active legacy developer setting. |
| API and webhook routes | Synthetic requests to all `/api/v1/*` surfaces and `/api/public/cron/webhooks` return `410` with `Cache-Control: no-store` and cause no database/provider/network side effect. |
| Failure rendering | Unavailable data remains unavailable; no UI treats a record as API-ready, a live scope, a delivery capability, or an external integration. |

Record only role, route, tenant-safe test identifier, result, response/log category, timestamp, deployed SHA, and redacted egress observation. Do not record raw secrets, digests, customer data, provider information, endpoints, payloads, request headers, or token values.

## 5. Safe failure response and rollback

If a migration, fixture, read-redaction check, tenant-isolation test, credential display, API/webhook retirement observation, or containment observation fails—or any external action occurs—stop rollout. Preserve redacted diagnostics, disable access with an application-compatible maintenance/hotfix response, and use the environment’s approved recovery procedure.

Do **not** restore legacy active-key generation, old API-v1 handlers, direct `api_keys` access, webhook delivery/signature acceptance, test-send endpoints, queues, retries, cron work, provider calls, SDK/MCP configuration, automatic activation, or arbitrary key recovery as rollback. Do not drop governed key/event records or roll the database backward after records exist without a data-preserving, operator-reviewed procedure. Keeping keys disabled and all external surfaces retired is the immediate containment control.

## 6. Separate approval required for any future developer platform activation

This handoff does not approve public API access, key scope activation, endpoint authentication, traffic or analytics, key rotation, SDKs, MCP, webhooks, callback destinations, provider calls, queues/workers, retries, cron automation, custom domains/DNS, customer action links, calendar writes, email/SMS/WhatsApp/voice/QBX, AI, or autonomous agent behavior. Each needs separately reviewed endpoint authority, tenant isolation, abuse/rate/quotas, credential custody, privacy/retention, webhook origin and replay controls, observability, incident/recovery/compensation design, sandbox evidence, and release-owner approval.

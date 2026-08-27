# Phase 8 Scope Decision — Governed Developer-Key Lifecycle

**Decision date:** 2026-08-27
**Status:** First Phase 8 implementation increment; developer credentials may be issued and revoked by an authorized workspace operator, but no credential authorizes a public API, webhook, SDK, MCP server, automation, or external side effect.
**Repository:** `devrahmanbd/quesystem2`
**Roadmap alignment:** Phase 8 and Track G in `ROADMAP.md`.
**Authority boundary:** Only a direct company owner, platform super administrator, or tenant member delegated the new `developer_keys.manage` capability may view, issue, or revoke a credential for that tenant. The database is authoritative; dashboard discovery and server functions never substitute for RLS or database command checks.

> **Decision:** Phase 8 begins with an auditable, tenant-scoped API-key **lifecycle**, not a public API launch. An authorized operator may issue a narrow, disabled credential whose raw value is returned exactly once, inspect a redacted inventory, and revoke it with an optimistic lifecycle revision. Every Phase 8 credential is persistently `issuance_disabled`; it cannot authenticate an endpoint. The existing API-v1, webhook, SDK, and automation claims are retired or fail closed pending separate authority, abuse, operational, and recovery evidence.

## 1. Why this slice comes first

The legacy source combines digest-only keys, broad endpoint scopes, API-v1 routes, usage telemetry, customer webhooks, retries, and public developer documentation. Its old RLS relies on a prior membership-role vocabulary, its server helpers use administrative access after a membership-only check, and existing `/api/v1/*` routes can mutate bookings or create webhook secrets. That is not a controlled platform-authority boundary.

The first increment instead establishes the credential record, a one-time secret disclosure rule, tenant-scoped read authority, transactional revoke command, immutable lifecycle events, and an explicit disabled state. It blocks the unsafe inference that a key's existence means that an API or webhook is available. A later public API must separately introduce endpoint-by-endpoint contracts, resource authority, rate-limit proof, audit and usage retention, error semantics, availability/SLOs, versioning, tenant isolation, and independent operational evidence.

## 2. First-slice contract

| Concern | Phase 8.1 decision | Explicitly not enabled |
| --- | --- | --- |
| Credential source | A server-generated opaque value is digested before persistence. Only the digest, a non-secret prefix, fixed environment label, bounded operator label, lifecycle revision, actor identifiers, and timestamps are stored. | Browser-generated secrets, plaintext storage, logs, telemetry payloads, credentials copied into audit events, or client-chosen key hashes. |
| One-time disclosure | The raw value is returned only by the issuance command response. It is omitted from every read model, audit event, error, retry, and later query. | Recovery, re-display, email, download, clipboard retention, support lookup, or automatic rotation. |
| Lifecycle | New credentials begin as `issuance_disabled` with `public_api_not_enabled`; an authorized revoke changes only an unrevoked record to `revoked` with an optimistic revision. | `active`, `enabled`, `sent`, `delivered`, automatic rotation, expiry interpretation, suspension/recovery, or status asserted by UI alone. |
| Authority | RLS and database command functions require direct owner, platform super administrator, or a linked tenant member with `developer_keys.manage`. Direct table writes and direct command invocation outside the permitted authenticated role are revoked. | Generic membership, old `admin`/`manager` role checks, client-side role inference, a legacy account route, or service-role mutation as tenant authority. |
| Operator console | The canonical `/dashboard/developers` console exposes loading, empty, denied, error, recovery, one-time secret, and revocation-conflict states. It labels every issued record as disabled. | API request execution, endpoint documentation, usage analytics, webhook configuration, webhook secret display, SDK install instructions, MCP configuration, automation controls, or provider settings. |
| Legacy containment | The old `api_keys` records are revoked without deletion; `/api/v1/*` and legacy webhook/cron routes return no-store retirement responses; prior developer/SDK/webhook promotional claims are replaced by a truthful hold page. | Silent backward compatibility, legacy key authentication, background usage tracking, retry/replay jobs, outbound webhooks, or automatic migration/reissue of legacy raw values. |
| Failure semantics | Database contention, stale revoke revisions, unavailable state, or authority denial fail closed. A disabled credential is never represented as available or verified. | Best-effort issuance, untracked secret generation, automatic retries, partial state, or a false successful integration claim. |

## 3. Data minimization, retention, and lifecycle ownership

The new records retain no customer, booking, message, provider, webhook endpoint, request body, response body, raw token, or legacy credential field. A lifecycle event binds only the tenant, key record, action, actor, source revision, status transition, and event time. The key digest is deliberately absent from events and all operator read projections.

Key retention duration, archival process, deletion policy, personal-data classification, operator offboarding, support process, organization-wide key quotas, rotation and expiration schedule, emergency break-glass procedure, and security-notification channel remain unresolved operations decisions. This first slice must not imply a retention policy or an API service obligation merely because it creates a disabled credential record.

## 4. Deliberate relationship to the legacy API-v1 and webhook code

Existing `api_keys` data is retired by status rather than deleted. Legacy raw values cannot be migrated because no plaintext is retained, and old active records must not silently remain usable. The migration will revoke legacy key records, while source routes retire `/api/v1/*` before attempting a public API redesign. A controlled migration rehearsal must assess the compatibility impact before any production decision.

Existing outbound webhook functions, delivery history, retries, cron handlers, alertmanager handlers, and public documentation are not ratified by this Phase 8.1 scope. They remain disabled/retired rather than being reimplemented, invoked, tested against a real receiver, or exposed through a new key. A separate webhook slice needs consent/purpose, endpoint ownership, SSRF and DNS-rebinding defenses, signature/key custody, event schemas, idempotency, delivery-result truth, retry/dead-letter/compensation, tenant quotas, recipient/operator controls, observability, and recovery evidence.

## 5. Explicit deferrals and prohibitions

The following remain prohibited in this increment: public API endpoint access; API-key authentication; SDK package publication or installation claims; MCP server/client activity; customer or internal webhooks; outbound HTTP delivery; worker, queue, cron, retry, replay, or dead-letter processing; API usage analytics; usage telemetry; provider credentials; calendar write-back; email, SMS, WhatsApp, voice, QBX/PBX, AI assistance, or other external communications; customer action links; automation; external integrations; domains; and production deployment.

No Germany-host operation, production database migration, production data access, secret inspection, network call to a provider or webhook receiver, or credential transfer is part of this implementation. A disposable restored database and a controlled deployment exercise remain mandatory before any operational-release statement.

## 6. Required later gates before public API or webhook activation

| Future gate | Required evidence before activation |
| --- | --- |
| Endpoint authority | Endpoint-specific resource authorization, tenant and object isolation, request validation, idempotency/replay rules, and safe error behavior. |
| Credential lifecycle | Quotas, expiry/rotation/recovery, emergency revocation, offboarding, actor audit, credential-custody and non-disclosure controls, and documented retention. |
| Abuse and resilience | Fail-closed rate limiting, request/body limits, WAF/DoS controls, endpoint-level limits, observability, dependency failure posture, service objectives, and controlled load evidence. |
| Webhook safety | Receiver ownership, robust SSRF/DNS-rebinding control, content signing, event schema versioning, delivery-result truth, retry/dead-letter/compensation rules, and a kill switch. |
| Developer experience | Versioned public contracts, accessible truthful documentation, SDK versioning/support policy, migration guidance, and explicit unsupported-capability handling. |
| Independent proof | Disposable migration/RLS exercise, static and browser tests, controlled deployment evidence, release-owner approval, and data-preserving rollback rehearsal for the exact published source SHA. |

## 7. Implementation acceptance conditions

The Phase 8.1 candidate is source-complete only when it contains the governed database migration and checked-in types; a closed typed lifecycle contract; a permission-gated server boundary; a canonical responsive console with loading, empty, denied, error, recovery, one-time disclosure, and stale-revoke states; source retirement of legacy key/API/webhook/SDK claims; unit/source contracts; development-only browser evidence; a guarded rollback-only disposable authority runner; production build and shared-suite evidence; and a verification plus DevOps rollback handoff.

It is operationally complete only after ordered migrations are applied and exercised against an approved disposable/restored loopback target, the legacy compatibility impact is accepted by the release owner, and controlled deployment plus rollback evidence is recorded for the exact published SHA.

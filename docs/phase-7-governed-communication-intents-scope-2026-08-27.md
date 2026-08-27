# Phase 7 Scope Decision — Governed Booking Communication Intents

**Decision date:** 2026-08-27
**Status:** First Phase 7 implementation increment; no external communication channel is enabled by this decision.
**Repository:** `devrahmanbd/quesystem2`
**Roadmap alignment:** Phase 7 and Track F in `ROADMAP.md`.
**Authority boundary:** A durable booking-lifecycle signal is generated only at the authoritative booking database boundary. Authenticated company owners, super administrators, or tenant members delegated the future `communications.manage` capability may read their tenant’s redacted communication-intent state. No dashboard visibility is itself a sending permission.

> **Decision:** Phase 7 starts by replacing the unsafe assumption that a server-side booking transition may directly and best-effort contact providers. The initial vertical slice records a bounded, auditable, idempotent communication intent inside the booking lifecycle; presents only redacted state to the authorized operator; and hard-disables legacy provider dispatch, webhook fan-out, reminder execution, and credential configuration. It deliberately does **not** send email, SMS, WhatsApp, voice calls, QBX calls, webhooks, or any automated message.

## 1. Why this slice comes first

The current booking boundary invokes `dispatchBookingNotification`, calendar push, reminder planning, and a public cron dispatcher after booking creation, cancellation, or rescheduling. The legacy dispatcher can load provider credentials, call email/SMS/WhatsApp adapters, fan out webhooks, and swallow failures. A legacy dashboard also exposes provider credential fields and channel toggles. That combination cannot truthfully establish consent, named purpose, bounded recipient data, a queue claim, provider acceptance, delivery state, retry/compensation, rate/recipient limits, opt-out, retention, human approval, or an emergency stop.

The sequence therefore uses a durable **intent ledger** before any adapter. The authoritative booking lifecycle is the only producer; the initial operator experience is an honest operational read model. A later separately approved delivery worker may claim only an eligible, consented, rate-limited, idempotent intent and must write provider result truth—not infer it from the existence of this record.

## 2. First-slice contract

| Concern | First-slice decision | Explicitly not enabled |
| --- | --- | --- |
| Source of truth | A database-triggered communication intent follows an authoritative booking creation, cancellation, or reschedule transition. Application code does not create an intent by calling a generic public endpoint. | Browser, dashboard, cron, webhook, provider callback, or client-supplied event may not mint an intent. |
| Intent vocabulary | Bounded lifecycle semantics: `booking_created`, `booking_cancelled`, and `booking_rescheduled`; recipient purpose is descriptive only and must contain no message body or raw provider payload. | Reminders, marketing, templates, campaigns, bulk messaging, arbitrary event keys, or free-text delivery payloads. |
| State model | This increment creates only `delivery_disabled` with `outbound_delivery_not_enabled`. `suppressed` and `cancelled` are constrained reserved values with no enabled mutator until their separate governance decision. Only the database lifecycle boundary can create a row. | `sent`, `delivered`, `contacted`, or any claimed result without a provider result record. |
| Idempotency | A unique semantic key ties the booking, lifecycle revision, purpose, and intended recipient class. A repeated transition/retry returns the same fact; divergent replay fails closed. | Best-effort duplicate notifications or retry loops. |
| Tenant authority | RLS scopes all read rows to direct owner, platform super administrator, or delegated `communications.manage` member. Direct writes are revoked. | Generic membership, client checks, dashboard route visibility, or a legacy notification role as send authority. |
| Operator read model | The canonical `/dashboard/communications` view shows bounded lifecycle time, intent kind, state, reason code, and safe recovery guidance. It omits raw recipient, message body, provider credential, provider response, token, and booking notes. | Sending, retrying, editing templates, toggling channels, storing credentials, or copying customer action tokens. |
| Failure semantics | A database or policy failure fails closed and must not misstate the booking lifecycle as communicated. Disabled delivery is shown as `delivery_disabled`, not a false success. | Silent success, swallowed delivery failure, background retry, provider fallback, or calendar/notification coupling. |
| Kill switch | The migration establishes an explicit `delivery_disabled` mode and legacy dispatch paths return no-store, fail-closed retirement responses. | Re-enabling legacy dispatch by a UI switch, environment default, direct invocation, or cron request. |

## 3. Data-minimization and retention posture

The first-slice row records identifiers needed to bind an intent to a tenant-owned booking, a closed vocabulary, an immutable reason/state history, creation time, and the actor/system provenance appropriate to the transition. It does not duplicate customer name, email, phone, booking notes, message body, action link, template, provider credential, provider error payload, recording, or transcript. The console must render only this redacted operational state.

Retention owner, retention duration, deletion/archive procedure, legal basis, consent capture, unsubscribe/suppression, and provider-data mapping are intentionally unresolved product and operations decisions. The initial migration must not imply that any of them has been decided or that a delivery-disabled intent is deliverable.

## 4. Deliberate relationship to existing customer booking management

Existing management-token routes are not recertified by this increment. **Customer confirmation, decline, cancellation, and rescheduling action links are deferred to a distinct Phase 7 action-authority slice.** That slice must introduce scoped or signed authority, expiry, replay protection, one server-authoritative lifecycle transition, time-zone-safe availability recheck, customer-safe error states, calendar compensation, and recovery evidence before a link may be sent or described as a confirmation mechanism.

This first slice may record an internal lifecycle intent after a booking transition. It neither grants a customer new authority nor creates, displays, transmits, or persists a customer-facing action link.

## 5. Explicit deferrals and prohibitions

The following remain prohibited in this increment: email, SMS, WhatsApp, voicemail, voice/call initiation, PBX/QBX calls, AI assistance, provider credential entry or retrieval, provider invocation, delivery callbacks, webhooks, cron delivery, queues/workers, automatic retries, retries from the operator interface, calendar write-back, background scheduling, templates, campaigns, reminders, marketing communication, analytics, custom domains/DNS, customer action links, SDK/MCP/API exposure, and automation.

No production deployment, Germany-host operation, production database migration, customer-data access, provider call, or secret inspection is part of the implementation or validation of this source increment. A disposable database and controlled deployment test are necessary before a release claim.

## 6. Required later gates before outbound delivery

| Future gate | Required evidence before activation |
| --- | --- |
| Consent and purpose | Named transactional purpose, recipient-specific consent/legal-basis decision, suppression/opt-out rules, and no-contact denial path. |
| Content and action integrity | Versioned reviewed template, safe variable rendering, action-link scope/expiry/replay boundary, and content sanitization. |
| Provider authority | Tenant-isolated credential custody, allowlisted provider adapter, provider-result persistence, unknown/failed state, and no secret disclosure. |
| Abuse and resilience | Recipient and tenant rate limits, idempotency, queue claim/lease model, timeout policy, retries/backoff, dead-letter handling, compensation, and emergency kill switch. |
| Human control | Explicit human initiator for call/QBX work, recipient/purpose confirmation, non-autonomous default, audit, retention/redaction decision, and approval requirement for sensitive action. |
| Independent proof | Disposable migration/RLS exercise; source and browser tests; controlled provider sandbox results; accessibility/mobile evidence; DevOps recovery and rollback rehearsal; release owner decision. |

## 7. Implementation acceptance conditions

The Phase 7.1 candidate is source-complete only when it has a migration with tables/RLS/privilege revocations and trigger/command integrity, typed server contract, a canonical redacted console with loading/empty/denied/error/recovery states, retirement/containment of legacy provider/cron settings paths, unit/source contracts, a development-only browser fixture, a guarded rollback-only disposable authority runner, a production build, the shared suites, and a verification/runbook record. It is operationally complete only after the disposable database and controlled deployment evidence is recorded for the exact published SHA.

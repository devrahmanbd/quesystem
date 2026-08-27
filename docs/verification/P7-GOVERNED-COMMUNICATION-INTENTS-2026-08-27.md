# Phase 7 Verification Record — Governed Booking Communication Intents

**Record date:** 2026-08-27
**Repository:** `devrahmanbd/quesystem2`
**Candidate source commit:** `0f75d822f5b55783417a479bdfd5c88589cf4b4a` — `feat(communications): govern booking lifecycle intents`.
**Published GitHub `main` verification:** Normal non-force push completed. GitHub commit API confirmed `main` and the local delivery checkout at `3ea95e525d1df321fddada22d9d1b0106b01dc90` after the candidate-SHA record companion commit.
**Scope:** A tenant-governed, durable booking-lifecycle communication-intent ledger and a redacted operator read model. This is not a delivery, provider, or customer-action release.

> **Evidence status:** Migration source, server boundary, canonical dashboard, legacy-path containment, static contracts, local browser fixture, production build, shared unit suite, and release contracts are complete. The executable database fixture deliberately has no approved connection target and refused before connection. No production database, Germany host, customer data, email/SMS/WhatsApp/voice provider, QBX system, calendar provider, webhook endpoint, or secret was accessed. Database/RLS/trigger proof and controlled deployment proof remain required.

## 1. Delivered source boundary

| Surface | Source evidence | Governing effect |
| --- | --- | --- |
| Scope decision | `docs/phase-7-governed-communication-intents-scope-2026-08-27.md` | Limits Phase 7.1 to lifecycle facts and an authorized redacted read model. It prohibits delivery, provider configuration, customer action links, retries, cron/queue work, and automation. |
| Intent ledger | `supabase/migrations/20260827140000_governed_booking_communication_intents.sql` | Adds `booking_communication_intents` and `booking_communication_intent_events` with booking/tenant foreign keys, closed vocabularies, semantic idempotency, integrity triggers, append-only behavior, RLS, and direct-write revocation. |
| Authoritative producer | `capture_governed_booking_communication_intent` and `record_governed_booking_communication_intent` | An `AFTER INSERT OR UPDATE OF status, scheduled_at` booking trigger records exactly one internal fact for `booking_created`, `booking_cancelled`, or `booking_rescheduled` at the booking operation version. Its only initially creatable result is `delivery_disabled` / `outbound_delivery_not_enabled`. |
| Legacy lifecycle normalization | `normalize_booking_lifecycle_operation_version` | Normalizes a status or `scheduled_at` change that originates in pre-version customer lifecycle functions so intent uniqueness follows a meaningful operation version without double-incrementing the already-governed operator RPC. |
| Tenant authority | `communications.manage` in the migration, capability registry, and server gate | The database permits read access only to a platform super administrator, direct company owner, or tenant member with `communications.manage`. `notifications.manage` is removed rather than retained as a parallel alias. RLS remains authoritative. |
| Server boundary | `src/lib/governed-communication-intents.functions.ts` | Exposes only a validated authenticated, tenant-scoped `listGovernedCommunicationIntents` read operation. It selects a bounded redacted column set and has no mutation, provider, credential, template, retry, action-link, or dispatch command. |
| Domain contract | `src/lib/governed-communication-intents.ts` | Validates the limited row vocabulary and classifies unavailable/forbidden/authentication failures without treating an unavailable read as delivery success. |
| Canonical console | `/dashboard/communications` via `src/routes/_authenticated/dashboard.communications.tsx` | Presents lifecycle kind, intended participant class, version, disabled state, reason code, and timestamp plus loading/empty/denied/error/recovery states. It excludes recipient values, message bodies, provider payloads, credentials, templates, tokens, and operational mutations. |
| Legacy dashboard retirement | `/dashboard/notifications` via `src/routes/_authenticated/dashboard.notifications.tsx` | Replaces configuration controls with a no-mutation retirement explanation and a route to the governed read model. |
| Dispatch containment | `src/lib/notifications.functions.ts`, `src/lib/booking.functions.ts`, and `/api/public/cron/reminders` | The dispatcher returns an explicit disabled outcome; booking flow no longer directly dispatches notifications, calendar writes, or reminder planning; and the public reminder cron is a no-store retirement response. |
| Provider/settings containment | `src/lib/companies.functions.ts`, `src/lib/integrations.functions.ts`, `/dashboard/integrations/status`, and the migration’s `company_secrets` trigger | Blocks legacy communications credentials, generic notification configuration, and webhook test exposure while preserving unrelated payment/calendar boundaries. The migration preserves existing values for a separately audited operator decision rather than silently deleting credentials. |
| Generated type contract | `src/integrations/supabase/types.ts` | Adds the governed-intent relations so browser/server code shares the migration’s explicit schema vocabulary. |

No source path in this slice may report an intent as `sent`, `delivered`, or `contacted`. `suppressed` and `cancelled` are closed-vocabulary reserved states but have no enabled mutator. The existence of a `delivery_disabled` internal fact does not imply consent, recipient contact, scheduled work, a customer action link, provider acceptance, provider delivery, calendar update, or any external side effect.

## 2. Privacy, authorization, and state truth

| Actor or condition | Required source/database posture |
| --- | --- |
| Booking transition | The database trigger, not browser/cron/webhook/provider input, is the producer. The unique `(booking_id, booking_operation_version, lifecycle_kind, recipient_class)` key and advisory lock make physical retriggers idempotent. |
| Company owner | `companies.owner_id = auth.uid()` may read the company’s redacted ledger state. |
| Delegated manager | Authenticated company membership plus tenant-scoped `communications.manage` may read only that company’s redacted ledger state. |
| Staff, unlinked user, or cross-tenant user | Cannot read private intent/event rows or use a source command to create/transition delivery state. |
| Anonymous caller | Receives no governed intent read or mutation surface. |
| Direct table client, including service role at application-table scope | Has no DML grant on intent or event rows. The only intended producer is the controlled security-definer trigger boundary. |
| Legacy provider/UI/cron path | Cannot send or schedule a message; it returns an explicit disabled/retired result instead of a false success. |

The intent ledger deliberately avoids customer name, email, phone, booking notes, message content, template content, provider payload, credential, action token, provider response, recording, and transcript. It contains only the tenant and booking references, lifecycle category, operation version, fixed recipient class, fixed disabled state/reason, trigger provenance, and timestamps needed for bounded operations visibility. Retention, consent/legal basis, opt-out/suppression, templates, provider data handling, and action-link authority have not been decided by this increment.

## 3. Local validation completed

| Check | Command or fixture | Result |
| --- | --- | --- |
| Focused Phase 7 contract | `pnpm exec vitest run tests/unit/governed-communication-intents-contract.test.ts` | Passed before final-suite validation. It covers the authoritative producer, redaction, exact capability vocabulary, RLS/privilege source decisions, immutable ledger, disabled state truth, and legacy containment. |
| Production build | `pnpm run build:production` | Passed on the final source candidate. Browser Supabase configuration and Nitro SSR verification completed. |
| Full unit suite | `pnpm test` | Passed: **99 files, 1,722 tests**. Expected test-oriented security-event failure-path stderr remained visible and did not fail the suite. |
| Shared release contracts | `pnpm run test:release:contracts` | Passed: **4 files, 57 tests**. |
| Browser fixture | `BASE_URL=http://127.0.0.1:8080 PLAYWRIGHT_ARTIFACTS_DIR=/tmp/quesystem2-phase7-playwright pnpm exec playwright test tests/e2e/governed-communication-intents-fixture.spec.ts --project=chromium` | Passed: **2 tests**, desktop and 375-pixel mobile. It verifies the delivery-disabled disclosure, redacted state, absence of communications-console mutation controls, no horizontal overflow, and no browser faults. |
| Database runner guard | `SECURITY_TEST_TARGET=p7-local-disposable pnpm run test:security:governed-communication-intents-local` with no `P7_LOCAL_DATABASE_URL` | Refused before connection as designed: the command returned exit **64** because no approved loopback disposable URL was supplied. |
| Adjacent Phase 6 guard correction | `tests/security/governed-booking-embed-authority.local.sql` | Corrected the transaction-local marker set by the existing Phase 6 fixture so its rollback-only session safety check is real. No Phase 6 database execution occurred. |

The visual fixture uses `?queVisualFixture=populated` on a temporary local development server. It is an inert development-only data branch: it has no live identity, database, customer content, provider, credentials, or mutation controls. Browser artifacts were written outside the repository under `/tmp/quesystem2-phase7-playwright`. This fixture does not prove trigger execution, RLS, database privileges, or deployed provider containment.

Existing warnings remain visible: Vite’s future native-config warning concerning `__dirname`, the `vite-tsconfig-paths` notice, two source route files without `Route` exports, and bracketed SVG/XML invalid-parameter-name warnings. This work does not suppress or recast them as passing conditions.

## 4. Required evidence before operational completion

| Outstanding proof | Owner | Required result |
| --- | --- | --- |
| Ordered disposable migration rehearsal | DevOps / authorized database operator | Apply the repository migration sequence through `20260827140000_governed_booking_communication_intents.sql` to an approved loopback disposable/restored copy, then execute the Phase 7 rollback-only fixture successfully. |
| Database/RLS/trigger evidence | DevOps / authorized database operator | Preserve redacted output showing owner/delegated allow; staff, unlinked, and cross-tenant denial; authentic booking-trigger insertion; semantic idempotency; version behavior; immutable row/event enforcement; direct-write denial; and legacy credential/template/log/dispatcher/cron denial. |
| Controlled application proof | DevOps and authorized test operator | Demonstrate that a booking lifecycle operation yields only one redacted `delivery_disabled` intent, that no external provider/calendar/webhook/cron action occurs, and that the console displays honest state for authorized users while denied users cannot read it. |
| Containment and rollback rehearsal | DevOps | Demonstrate a data-preserving application-compatible maintenance/hotfix procedure that maintains disabled delivery and does not restore legacy dispatch, cron, credential configuration, webhooks, arbitrary retry, direct writes, or false delivery claims. |
| Later delivery-gate proof | Product, security, operations, and provider owners | Before any provider call: consent/purpose and opt-out rules, template/action integrity, tenant credential custody, rate/recipient limits, queue claim/lease and retry/dead-letter/recovery model, provider-result truth, human approval for voice/QBX, retention, kill switch, and controlled sandbox evidence. |

## 5. Explicitly deferred work

Customer confirmation/decline/reschedule action links; consent/opt-out; reminders; templates; queue/workers; email, SMS, WhatsApp, voice, call initiation, PBX/QBX, or AI; provider credential collection; provider calls/callbacks; webhooks; calendar write-back; automatic retries; campaigns; analytics; custom domains/DNS; SDK/MCP/API exposure; and automation are expressly deferred. This candidate must not be described as enabling any of those capabilities.

## 6. Release conclusion

Phase 7.1 is a **source-complete candidate only**. It is not an operational delivery feature and is not release-ready until the controlled database, trigger/RLS, application containment, and recovery evidence above is obtained for the exact deployed SHA. No production, Germany-host, customer-data, provider, calendar, webhook, or secret action occurred during implementation.

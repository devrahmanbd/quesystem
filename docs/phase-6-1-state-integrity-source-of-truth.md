# QUE Phase 6.1 — Backend and State Integrity Source of Truth

**Release phase:** TODO.md §6.1, *Backend and state integrity rules for every visual rebuild*
**Contract:** `STATE_INTEGRITY_CONTRACT_VERSION = "6.1.0"`
**Implementation:** `src/lib/state-integrity.ts`
**Audit:** `tests/unit/state-integrity.test.ts`

## Purpose

Phase 6.1 is the integrity layer underneath QUE’s Execution Routes promise. It prevents a visually polished surface from inventing data, leaking tenant information, implying mutation success too early, or leaving the user without a safe recovery path. The contract is intentionally deterministic and build-audited: it governs source behavior and UI state without creating a new network endpoint or rate-limit bucket.

## Bounded authorized data

Every list, metric, status, filter count, and detail panel must have a defined authorized query source and a bounded payload. The closed `SURFACE_DATUM_KINDS` set is `list`, `metric`, `status`, `filter-count`, and `detail-panel`. Lists are capped at **100 rows**, metric and status labels at **40 characters**, and detail panels at **24 fields**. Decision Deck, Staff Flow View, and inbox triage use these governed bounds; the Decision Deck run sheet remains a schedule and never becomes a customer contact list.

A bounded payload is not an authorization decision. Runtime server functions remain responsible for authentication, company access, role policy, query scoping, structured failure logging, and rate limits. The integrity contract ensures that any authorized result presented to the UI is still finite and layout-safe.

## Closed mutation lifecycle

Every mutation uses exactly one of five lifecycle kinds: `idle`, `busy`, `success-settled`, `failed`, or `retrying`. Only `success-settled` represents proven success. `failed` and `retrying` are the only retryable states. Busy regions declare `aria-busy="true"`, failures expose safe recovery, and cache invalidation follows the proven backend result rather than an optimistic success assumption.

The safe generic failure message is selected by classified error class. It names neither raw Postgres codes nor stack traces and gives one next action. The exact classes `transient`, `timeout`, `not_found`, `permission`, `quota`, `conflict`, `client`, and `unknown` remain explicit. A failure never leaves an indefinite skeleton or silently disables the relevant control.

## No implied success

Color, animation, labels, insertion, and optimistic UI must not imply that a mutation succeeded while it is `idle`, `busy`, `failed`, or `retrying`. The only settled marker is `success-settled`; the contract preserves the Phase 5.3 proven-success window and does not introduce an `optimistic-applied` lifecycle kind. This protects users from acting on a state the backend has not confirmed.

## Tenant-resolution discipline

Tenant lookup is centralized through the shared `company-access` functions: `requireCompanyAccess`, `resolveCallerCompanyId`, and `isCompanyMember`. Routes and components must not duplicate company or membership query chains. This rule is a cross-tenant safety boundary: every new route must reuse the existing authorization source instead of creating a local interpretation of membership.

## Preserved security and operational anchors

The contract fails its audit if the repository loses any preserved remediation anchor: serialized public-booking admission (`create_public_booking_serialized`), webhook idempotency (`upsertWebhook` and idempotency semantics), CSRF/origin protection (`CsrfResult`), authorization (`requireCompanyAccess` and `resolveCallerCompanyId`), rate limiting (`checkWorkspaceBucket`), CI, and operational verification. Phase 6.1 does not replace or weaken those controls.

Authenticated routes remain private through the exact `noindex`, `nofollow`, and `noarchive` directive set. The authenticated layout keeps its route error boundary so a route-level failure renders a governed recovery surface rather than an unhandled exception. These guarantees apply independently of visual shell or role.

## Release evidence

`tests/unit/state-integrity.test.ts` statically audits the contract version, TODO attribution, closed datum kinds, all numeric bounds, mutation lifecycle closure, safe failure mapping, retry rules, no-implied-success markers, tenant lookup prohibitions, preserved anchors, authenticated private directives, and route error-boundary retention. This document is synchronized release evidence, not a second implementation source; contract changes must update the typed contract, audit, and this artifact together.

**Repository TODO:** `TODO.md`, section `6.1 Backend and state integrity rules for every visual rebuild`

# Phase 9.1 — Non-production Visual Test Environment

**Contract:** `TEST_ENVIRONMENT_CONTRACT_VERSION = 9.1.0`  
**Release status:** local release candidate  
**Scope:** TODO.md §9.1, non-production visual test environment

## Purpose

QUE visual evidence must come from an isolated, repeatable environment rather than production-like records or personal credentials. Phase 9.1 governs the complete lifecycle: provision a reserved non-production tenant, seed persisted synthetic fixtures, reset only the seeded scope, issue one-time persona access codes, and capture evidence whose provenance can be traced to the seeded tenant.

> The test environment is a controlled evidence system, not a shortcut around authentication or production safety.

## Environment classification and production refusal

The production guard is centralized in `src/lib/test-environment.ts` and is consumed by both runtime scripts. Seeding and reset refuse missing URLs, the Supabase apex host, unlisted hosts, and Supabase project slugs without a reserved `que-test-`, `que-demo`, or `que-staging` prefix. A missing service-role key is also a classified refusal at the script boundary. The guard is fail-closed and emits stable reasons suitable for CI and operational logs.

The tenant filter is an independent second boundary. Even inside an allowed project, only tenant slugs in the reserved seeded-prefix set may be written. Production-looking or unrelated tenant names are skipped and never written.

## Synthetic persisted fixtures

The seed workflow persists synthetic records in real tables so screenshots and demos exercise the same data paths as the product. The evidence inventory covers companies, memberships, roles, services, bookings, customer submissions, inbox notes, recurring availability, media, meetings, and named edge cases. The closed edge-case catalog includes empty states, historical-only bookings, cancellations, overlapping-booking recovery, long subjects, high-volume inbox triage, sparse and dense availability, expired exceptions, single-staff tenants, and tenants with no services.

The seed workflow is idempotent. Each seeded table is governed by the natural-key upsert allowlist: `companies`, `customer_accounts`, `company_members`, `user_roles`, `services`, `bookings`, `inbox`, `availability`, `media`, and `meetings`. The persisted `tests/.artifacts/seed.json` file records synthetic tenant provenance without becoming a credential store.

## Reset and reseed lifecycle

Reset is a single operator workflow. It revalidates the production guard, resolves one reserved tenant slug, deletes only from the seed table allowlist with tenant-scoped filters, then invokes `seed-test-data.ts` automatically through the repository’s supported Node TypeScript execution path. A successful reset therefore ends in a reseeded environment rather than a cleared-but-incomplete environment.

The reset path cannot touch `auth.users`, payment accounts, payouts, subscriptions, platform settings, platform errors, platform observability, or builder data. These protected tables are closed in the contract and structurally absent from the reset allowlist. Clear, reseed, classified failures, and completion are emitted as structured `reset-env` events; the child seed process preserves its own structured audit output and a bounded stderr tail is retained for failure diagnosis.

## Self-serve test access

The access workflow is available through the test-access server functions and accepts only the closed persona set: `owner`, `staff`, and `customer`. It never returns or distributes an email/password pair, service-role key, or reusable credential. A code is issued only when `TEST_ACCESS_SECRET` is configured with at least 32 characters.

Codes bind persona, entropy, and expiry to an HMAC-SHA256 signature. They have a fixed TTL within the 10–60 minute policy window, are verified with constant-time comparison, are single-use, and are stored in a bounded 256-entry registry with expired-entry pruning and deterministic eviction. Forged, malformed, expired, reused, or forbidden-persona codes fail with classified responses.

The issue path uses a per-IP token bucket with a 10-per-minute refill rate and burst capacity of five. Rate exhaustion returns a classified `RateLimited` result with retry timing. Missing secrets fail closed as `Operational`; malformed persona and signature inputs are `Auth`; expired tokens are `Expired`. Decisions are emitted as structured JSON under the `test-access` scope without logging token values or credentials.

## Credential and fixture safety

Synthetic identifiers carry the recognizably fake `que-test-` prefix. Credential-safety policy rejects password, token, secret, API-key, service-role, and private-key patterns from fixtures and evidence. Fixture markers are closed to `nonProduction`, `synthetic`, `seedFixture`, and `visualTestEnvironment`. Customer identity and credentials remain prohibited from screenshots, telemetry, query keys, errors, analytics, and visual fixtures unless an explicit non-production policy permits the marker.

## Acceptance and release evidence

The Phase 9.1 audit must prove the following before release:

| Gate | Required evidence |
|---|---|
| Production safety | The guard refuses missing, production, unlisted, and unprefixed targets. |
| Seed idempotency | The natural-key table allowlist, synthetic-only policy, edge-case catalog, and persisted seed artifact are present. |
| Reset integrity | Reset is tenant-scoped, protected-table-safe, classified, and automatically reseeds after clearing. |
| Access security | Persona allowlist, 10–60 minute TTL, HMAC verification, constant-time comparison, single use, bounded registry, and rate limiting are present. |
| Failure truth | Operational, Auth, RateLimited, Expired, ProductionRefused, Data, and reset/seed failure paths remain explicit and non-successful. |
| Release gates | The focused Phase 9.1 audit, repository-supported unit suite, strict TypeScript compilation, production build, and whitespace validation pass. |

The source of truth is synchronized by assertions in `tests/unit/test-environment.test.ts`; changing the contract version, safety boundaries, access workflow, or reset lifecycle without updating this document fails the release audit.

## Operational limits and follow-up

The access registry and rate buckets are intentionally bounded in-process because this workflow is for short-lived non-production visual evidence. A future multi-instance test environment would require a shared ephemeral store, but that is not introduced into the production path by Phase 9.1. Any future expansion must preserve the production guard, synthetic-only policy, protected-table boundary, one-time redemption, and redacted structured logs.

## References

[1]: https://github.com/devrahmanbd/quesystem2/blob/main/TODO.md "QUE TODO.md Phase 9.1 requirements"
[2]: https://github.com/devrahmanbd/quesystem2/blob/main/src/lib/test-environment.ts "QUE Phase 9.1 test environment contract"
[3]: https://github.com/devrahmanbd/quesystem2/blob/main/src/lib/test-access.server.ts "QUE Phase 9.1 test access server contract"
[4]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/scripts/seed-test-data.ts "QUE synthetic test data seeder"
[5]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/scripts/reset-test-environment.ts "QUE test environment reset and reseed workflow"
[6]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/unit/test-environment.test.ts "QUE Phase 9.1 static audit suite"

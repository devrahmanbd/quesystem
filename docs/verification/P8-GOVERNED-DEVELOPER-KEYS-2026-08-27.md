# Phase 8 Verification Record — Governed Developer Keys

**Record date:** 2026-08-27
**Repository:** `devrahmanbd/quesystem2`
**Candidate source commit:** `6b57f6d1d8dfeb6d807c8f9c7aee2c0d5a1b2099` — `feat(developers): govern disabled key lifecycle`.
**Published GitHub `main` verification:** Normal non-force push completed. GitHub commit API confirmed the Phase 8 source candidate and its candidate-SHA companion record `718bc892c7bb7d07315d6ccd45d3340d59913cc2`; the local delivery checkout matched remote `main` at that record SHA before this final evidence update.
**Scope:** A tenant-governed lifecycle ledger for test-only, persistently disabled developer credentials. This is not a public API, webhook, SDK, MCP, or automation release.

> **Evidence status:** Migration source, server commands, canonical dashboard, legacy API/webhook containment, static contracts, local browser fixture, production build, full unit suite, and release contracts are complete in the working tree. The executable database fixture deliberately has no approved connection target and refused before connection. No production database, Germany host, customer data, credential, public API request, webhook destination, provider, or external service was accessed. Disposable database/RLS evidence and controlled deployment/rollback evidence remain mandatory.

## 1. Delivered source boundary

| Surface | Source evidence | Governing effect |
| --- | --- | --- |
| Scope decision | `docs/phase-8-governed-developer-keys-scope-2026-08-27.md` | Limits Phase 8 to the lifecycle evidence for disabled test-only credentials. It prohibits endpoint activation, public API use, provider/webhook delivery, SDK/MCP, and automation. |
| Credential ledger | `supabase/migrations/20260827150000_governed_developer_key_lifecycle.sql` | Adds `governed_developer_keys` and append-only `governed_developer_key_events`, closed values, one-time issuance return, optimistic revocation, immutable evidence, RLS, and direct table-access revocation. |
| Database commands | `issue_governed_developer_key`, `revoke_governed_developer_key`, and `list_governed_developer_keys` | The issuer is tenant-authorized and produces only `issuance_disabled` test records. A raw credential is returned only by issuance; list results are a redacted projection and never include the stored digest. |
| Tenant authority | `developer_keys.manage` in the migration, capability registry, and server boundary | Database command access requires platform super admin, direct company owner, or company membership with the exact tenant capability. Browser route visibility is not an authority substitute. |
| Server boundary | `src/lib/governed-developer-keys.functions.ts` | Offers typed list, issue, and revoke commands only. It validates labels and versioning, passes an authenticated company context to the database authority, and never exposes a raw secret through the normal read model. |
| Domain contract | `src/lib/governed-developer-keys.ts` | Defines closed environments, statuses, event actions, redacted operator shape, and disabled-state truth. |
| Canonical console | `/dashboard/developers` via `src/routes/_authenticated/dashboard.developers.tsx` | Presents loading, no-workspace, denied, error/recovery, empty, one-time issuance display, and redacted state. It repeats that an issued credential has no external authority. |
| Legacy dashboard retirement | `/account/developers` via `src/routes/_authenticated/account.developers.tsx` | Replaces the personal legacy developer settings surface with a static, no-mutation route to the governed workspace console. |
| Legacy API containment | `src/routes/api/v1/*`, `src/lib/api-v1-auth.server.ts`, and `src/lib/api-keys.server.ts` | Every old v1 route returns the same no-store `410` retirement response before authentication, database access, or tenant mutation. Legacy key helpers fail closed and cannot generate or resolve an active key. |
| Webhook containment | `src/lib/webhooks.server.ts`, `src/lib/customer-webhooks.server.ts`, and `/api/public/cron/webhooks` | Generic and customer webhook compatibility exports are inert; signing verification fails closed; the public webhook cron is retired; no delivery, test-send, replay, queue, or retry remains active. |
| Generated type contract | `src/integrations/supabase/types.ts` | Adds generated-style governed record and RPC signatures without adding any digest to the operator model. |

No source path in this slice may treat a governed record as an API credential with usable scopes. Issuance creates a random one-time secret and a persisted digest, but the record remains `issuance_disabled`; it cannot authenticate any route or external system. The secret must not be logged, stored in browser state beyond the immediate view, added to test fixtures, or represented as recoverable.

## 2. Privacy, authorization, and lifecycle truth

| Actor or condition | Required source/database posture |
| --- | --- |
| Company owner | May list, issue, or revoke only the company’s redacted test-only records through the authorized command boundary. |
| Delegated operator | Requires authenticated membership and the exact `developer_keys.manage` capability; receives no wider cross-tenant grant. |
| Staff, unlinked user, or cross-tenant user | Cannot list, issue, revoke, directly read, or write governed credential/event rows. |
| Anonymous caller | Cannot retrieve developer-key lifecycle information or invoke any governed command. |
| Application table client | Has no table grant to `governed_developer_keys` or `governed_developer_key_events`; the redacted RPC is the read boundary. |
| New credential | Is created only as `issuance_disabled` and `test`; it has no scopes, delivery target, endpoint policy, or active request budget. |
| Revocation | Is an authorized, version-checked lifecycle transition with an immutable event. It cannot reactivate a record. |
| Legacy API or webhook caller | Receives an explicit no-store `410` response or an inert compatibility result before any key parsing, signature acceptance, data access, delivery, queue, or retry work. |

The ledger contains a label, safe prefix, environment, state, issuance/revocation provenance, timestamps, operation version, and key reference. It excludes the raw credential from normal reads, customer data, endpoint payloads, provider credentials, webhook URLs, delivery logs, SDK tokens, MCP configuration, scopes with runtime effect, and traffic analytics. A stored digest is intentionally inaccessible to application roles and not present in redacted server results.

## 3. Local validation completed

| Check | Command or fixture | Result |
| --- | --- | --- |
| Production build | `pnpm run build:production` | Passed after the governed migration, server boundary, types, console, and retirement modules were added. |
| Focused Phase 8 and adjacent retirement contracts | `pnpm exec vitest run tests/unit/api-v1.test.ts tests/unit/capability-registry.test.ts tests/unit/p3-availability-contract.test.ts tests/unit/webhooks.security.test.ts tests/unit/governed-developer-keys-contract.test.ts` | Passed: **5 files, 23 tests**. The availability evaluator remains contract-tested for the booking product while API-v1 availability is explicitly retired. |
| Full unit suite | `pnpm test` | Passed: **100 files, 1,707 tests**. |
| Shared release contracts | `pnpm run test:release:contracts` | Passed: **4 files, 57 tests**. |
| Browser fixture | `PLAYWRIGHT_BASE_URL=http://127.0.0.1:8080 pnpm exec playwright test tests/e2e/governed-developer-keys-fixture.spec.ts --output=/tmp/quesystem2-phase8-playwright` | Passed: **2 tests**, desktop and 375-pixel mobile. It verifies the disabled-external-access disclosure, fixture redaction, absence of fixture mutation controls, no horizontal overflow, and no browser faults. |
| Database runner guard | `pnpm run test:security:governed-developer-keys-local` with no environment variables | Refused before any connection as designed: exit **64** because the required disposable target marker was absent. |

The visual fixture uses `?queVisualFixture=populated` on a temporary local development server. It is a development-only, non-functional branch with no identity, database, secret, raw credential, digest, endpoint, provider, webhook target, or mutable action. Browser artifacts were written outside the repository under `/tmp/quesystem2-phase8-playwright`. This fixture does not prove database authority, RLS, RPC grants, one-time disclosure, endpoint retirement in deployment, or incident recovery.

The repository’s existing warnings remain visible: Vite’s future native-config `__dirname` warning, the `vite-tsconfig-paths` notice, two source route files without `Route` exports, and bracketed SVG/XML invalid parameter-name warnings. They were neither suppressed nor represented as a Phase 8 pass condition.

## 4. Required evidence before operational completion

| Outstanding proof | Owner | Required result |
| --- | --- | --- |
| Ordered disposable migration rehearsal | DevOps / authorized database operator | Apply ordered repository migrations through `20260827150000_governed_developer_key_lifecycle.sql` to an approved disposable or sanitized restored **loopback** copy, then execute the rollback-only Phase 8 authority fixture. |
| Database/RLS/secret-handling evidence | DevOps / authorized database operator | Preserve redacted output showing owner/delegate allow; staff, unlinked, anonymous, and cross-tenant denial; list redaction; one-time issuance handling; no direct table read/write; immutable event behavior; stale-version revoke rejection; and no reactivation. |
| Endpoint/webhook containment evidence | DevOps and security operator | Confirm every `/api/v1/*` route and `/api/public/cron/webhooks` is `410` no-store, legacy key auth fails closed, valid-looking webhook signatures cannot authorize work, and no database/provider/network side effect occurs. |
| Controlled application proof | DevOps and authorized test operator | Demonstrate the console’s permitted and denied states with synthetic tenant data only, including issuance/revocation lifecycle truth and raw-secret non-recovery after refresh. |
| Data-preserving rollback rehearsal | DevOps | Demonstrate an application-compatible hotfix/maintenance procedure that maintains endpoint retirement and cannot make a governed record active, expose a digest, restore old API-key routes, or resume webhooks. |
| Future API activation proof | Product, security, and operations owners | Before any endpoint can use a key: endpoint-by-endpoint authority model, scope policy, abuse and quota protections, tenant isolation, credential rotation/revocation semantics, audit/observability, SDK/MCP review, documentation, incident response, controlled sandbox evidence, and release-owner approval. |

## 5. Explicitly deferred work

Public API access; usable scopes; API traffic; endpoint authentication; SDKs; MCP servers; webhooks; webhook signing; webhook destinations; provider calls; queues/workers; retries; cron automation; calendar write-back; customer action links; email/SMS/WhatsApp/voice/QBX; AI; providers; analytics; custom domains/DNS; rate-limit policy activation; credential rotation; customer data access; and autonomous agent behavior are expressly deferred. This candidate must not be described as activating any of them.

## 6. Release conclusion

Phase 8 is a **source-complete candidate only** pending controlled database/deployment evidence. It creates governed, redacted lifecycle evidence for credentials that remain persistently disabled; it is not a usable developer platform. No production, Germany-host, customer-data, API, provider, webhook, credential, or automation action occurred during implementation.

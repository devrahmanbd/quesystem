# Phase 6 Verification Record — Governed Booking-Embed Publication

**Record date:** 2026-08-27
**Repository:** `devrahmanbd/quesystem2`
**Candidate source commit:** `239c4e2087a514703b09a57f4aecc15e82bbed41` (`feat(embed): govern booking embed publications`).
**Published GitHub `main` verification:** Source commit `239c4e2087a514703b09a57f4aecc15e82bbed41` and its SHA-record follow-up `2754afd9bd864815101c31707e623e72e02eff34` were pushed normally (non-force) to `main` and verified through the GitHub commit API on 2026-08-27. At verification, `main` resolved to `2754afd9bd864815101c31707e623e72e02eff34`.
**Scope:** One tenant-governed booking-frame publication lifecycle. This is not an operational release claim for custom forms, customer data collection, analytics, custom domains/DNS, CDN/cache behavior, quotas, providers, webhooks, queues, SDK/MCP, QBX, newsletter/form delivery, or automation.

> **Evidence status:** The source boundary, migration source, canonical UI, static contracts, production build, shared unit suite, release contracts, and local non-mutating browser fixture are complete. The executable database fixture has deliberately **not** received a connection string and correctly refused before connecting. Controlled migration, database/RLS, CSP-header, actual framing, fallback, and rollback evidence remain release blockers. Neither the production database nor the Germany host was accessed.

## 1. Implemented source boundary

| Surface | Implemented source evidence | Boundary |
| --- | --- | --- |
| Scope decision | `docs/phase-6-governed-booking-embed-scope-2026-08-27.md` | Limits the increment to one exact-origin booking frame. It explicitly excludes custom forms, DNS, analytics, providers, and automation. |
| Persistence and authority | `supabase/migrations/20260827130000_governed_booking_embed_publications.sql` | Defines publications, exact origins, immutable lifecycle events, capability grant, security-definer commands, operation-version checks, operation-ID replay checks, RLS, direct-write revocation, and legacy allowlist/analytics revocation. |
| Public policy resolver | `resolve_booking_embed_frame_policy` | Returns a policy only for an active, published, unsuspended tenant publication whose booking slug and opaque UUID match and whose active exact origin set is non-empty. Invalid, absent, revoked, unpublished, suspended, or unavailable states resolve fail-closed to `frame-ancestors 'none'`. |
| Mutation RPCs | `create_booking_embed_publication`, `change_booking_embed_origin`, `revoke_booking_embed_publication` | Commands use authenticated identity, direct owner/super-admin/delegated `embeds.manage` authority, expected version where applicable, operation UUID replay integrity, advisory locking, immutable lifecycle events, and bounded results. |
| Server boundary | `src/lib/governed-booking-embeds.functions.ts` | Validates inputs and checks authenticated caller context before invoking the RPCs. It recognizes direct company ownership separately from delegated member capability. The database remains authoritative. |
| Domain contract | `src/lib/governed-booking-embeds.ts` | Rejects non-exact origin inputs; requires UUID publication identity; creates only absolute platform snippets; and bounds client-visible failure states. |
| Canonical operator UI | `/dashboard/embed` via `src/routes/_authenticated/dashboard.embed.tsx` | Presents create/list/copy/origin-add/revoke flows, loading/empty/denied/error/conflict/recovery states, keyboard-safe revocation confirmation, and an explicitly inert development fixture. The UI does not decide authorization. |
| Canonical optional loader | `/embed/que-embed/v2` via `src/routes/embed/que-embed.v2.ts` | Inserts the UUID-bound booking iframe and accepts size messages only from the QUE origin and the specific iframe source. It does not treat JavaScript as an origin authority and never sends to `*`. |
| Booking surface | `/u/:slug/book?embed=1&publication=<uuid>` via `src/routes/u.$slug.book.tsx` | Applies the resolved dynamic `Content-Security-Policy` `frame-ancestors` value on the server, renders an accessible unavailable embed fallback if policy is inactive, and keeps direct top-level booking available. Embedded mode suppresses generic public analytics. |
| Legacy-path retirement | `src/routes/embed/que-embed.v1.ts`, `src/routes/api/public/embed.$.ts`, `src/routes/api/public/embed.check-origin.ts`, `src/routes/api/public/embed.analytics.ts`, `src/lib/admin.embed.functions.ts`, and `src/routes/_authenticated/admin.embed.tsx` | Legacy loader, caller-reported preflight, anonymous analytics, and member-only allowlist administration are retired/fail-closed. The v1 and legacy public endpoints return no-store retirement responses rather than authorizing an embed. |

The browser applies the `frame-ancestors` policy; neither the dashboard permission state nor the version-2 loader is a framing authority. The controlled migration also revokes legacy anonymous access to `check_embed_allowed`, `record_embed_event`, and legacy embed tables. These are migration-source controls until independently exercised on an approved non-production target.

## 2. Authority and lifecycle decision

| Actor | Required database condition | Allowed result |
| --- | --- | --- |
| Super administrator | Authenticated identity has the platform super-admin role | May use lifecycle commands through the governed RPC boundary. |
| Company owner | Authenticated identity equals `companies.owner_id` | May create, change exact origins, revoke, and read only the company’s governed publication state. |
| Delegated embed manager | Authenticated company membership plus tenant-scoped `embeds.manage` | Receives the same tenant-scoped lifecycle authority. |
| Built-in staff or ordinary member | No `embeds.manage` capability | Cannot invoke publication mutation or read other tenants’ private publication/origin/event rows. |
| Anonymous visitor | No command authority | May receive an active exact-origin frame policy only through the narrow public resolver. |

Publication creation requires one exact `https://host` origin. Adding an origin increments the optimistic operation version without silently retiring existing origins. Revocation records a reason, increments the version, and prevents later public-policy resolution. Reusing an operation UUID is accepted only when actor, command, resource, and payload fingerprint match the immutable prior event; divergent reuse is rejected. No event is deleted or updated through the intended model.

## 3. Local validation completed

| Check | Command or fixture | Result |
| --- | --- | --- |
| Focused Phase 6 source contract | `pnpm exec vitest run tests/unit/embed-origin.test.ts` | Passed before final suite; covers exact-origin rejection, opaque UUIDs, capability/RLS source decisions, active-policy CSP, legacy retirement, and constrained messages. |
| Production build | `pnpm run build:production` | Passed on the final candidate. Browser Supabase configuration and Nitro SSR verification both completed. |
| Full unit suite | `pnpm test` | Passed: **98 files, 1,718 tests**. Test-oriented stderr from security-event failure-path cases remained visible but did not fail the suite. |
| Shared release contracts | `pnpm run test:release:contracts` | Passed: **4 files, 57 tests**. |
| Browser fixture | `BASE_URL=http://127.0.0.1:8080 PLAYWRIGHT_ARTIFACTS_DIR=/tmp/quesystem2-phase6-playwright pnpm exec playwright test tests/e2e/governed-booking-embed-fixture.spec.ts --project=chromium` | Passed: **2 tests**, desktop and 375-pixel mobile. It confirms the fixture’s disclosure, disabled mutations, no horizontal overflow, and no browser faults. |
| Database runner guard | `SECURITY_TEST_TARGET=p6-local-disposable pnpm run test:security:governed-booking-embed-local` with no `P6_LOCAL_DATABASE_URL` | Refused before connection as designed: the shell runner issued exit 64 for a missing approved loopback disposable URL; package-script lifecycle reporting returned non-zero. |

The browser fixture uses `?queVisualFixture=populated` on a temporary local development server. It is development-only presentation evidence: it carries no real identity, loads no customer data, disables every mutation control, and does not prove a database policy, CSP header, or live third-party frame. Artifacts remain outside the repository under `/tmp/quesystem2-phase6-playwright`.

Existing warnings remain visible: Vite’s future native-config warning concerning `__dirname`, the `vite-tsconfig-paths` notice, two source route files without `Route` exports, and bracketed SVG/XML invalid-parameter-name warnings. They were not created or suppressed by Phase 6.

## 4. Required evidence before operational completion

| Outstanding proof | Owner | Required result |
| --- | --- | --- |
| Ordered disposable migration rehearsal | DevOps / authorized database operator | Apply the repository migration sequence through `20260827130000_governed_booking_embed_publications.sql` to an approved loopback restored copy, then pass the rollback-only Phase 6 authority fixture. |
| Database authority and RLS evidence | DevOps / authorized database operator | Preserve redacted output for owner and delegated-manager allow, built-in-staff/unlinked/cross-tenant denial, strict origins, policy resolver state, stale version, idempotent replay/divergent collision, direct-write denial, lifecycle immutability/read isolation, revocation, and legacy analytics denial. |
| Controlled application/header proof | DevOps and authorized test operator | Confirm exact `frame-ancestors` headers from a non-production deployment for authorized, unrelated, absent, revoked, and unpublished cases; then demonstrate real browser framing and the accessible fallback. |
| Rollback rehearsal | DevOps | Validate an application-compatible maintenance/hotfix response that disables governed publication calls without restoring legacy default allow, wildcard origin, caller-reported preflight, direct writes, or anonymous analytics. |

## 5. Deferred work

Custom-form embeds; custom domains, DNS, and ownership proof; origin health checks; analytics collection and retention; public quota/load/abuse proof; CDN/cache invalidation; newsletter/form delivery; provider calls; webhooks; queues; SDK/MCP; QBX; and autonomous work remain explicitly deferred. This slice must not be represented as enabling any of them.

## 6. Release conclusion

Phase 6 source is published on GitHub `main`. It is a **source-complete candidate only**, not an operationally release-ready feature, until the database fixture and controlled deployment/header evidence listed above are captured for the deployed revision. No production, Germany-host, customer-data, provider, DNS, or analytics action was performed in this work.

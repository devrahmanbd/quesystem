# Phase 01 customer account booking actions

Baseline is QUE Muse commit `bdff7a36a34e0af4b9e6d94beca0388524edaa26`.

## Existing contract

- The tenant account route checks the caller's linked customer account and reads history by the account FK. `customer.functions.ts` links with verified-email backfill and unlinks by clearing the FK and deleting the account. The raw bookings email RLS policy independently grants matching email access even after unlink. The global appointment wallet and its context switcher also use that fallback.
- The management-token route previews and mutates bookings using a bearer UUID. Token and operator transitions share the `que:booking-transition` advisory lock and booking row lock. Optimistic conflicts use `PT409`. The normalization trigger increments `operation_version` on status or time changes. Lifecycle events capture before and after state and version. Token events use a deterministic operation ID. A confirmed move becomes pending with a new deadline, computed as scheduled time minus the business's deadline hours, floored at one hour from the mutation.
- Token confirmation is for pending bookings until their deadline. The sweep releases expired pending bookings through the same lock. Token cancellation checks self-cancellation, the configured cutoff (falling back to the legacy window), and the configured late fee exception. The token mutation reports the fee amount and does not charge it. A cancellation triggers released-slot capture. Token reschedule excludes events, checks self-reschedule and the cutoff, and reuses the SQL offered-slot set and availability evaluator with self exclusion, all assigned staff, slot locks and monthly plan limits.
- The missing contracts are session-bound, tenant-scoped history with eligibility, offered slots and versioned mutations for a linked account. A booking ID selects a candidate. The DB must derive the actor and tenant and revalidate ownership after acquiring the transition and row locks.

## Verification and rollback

A new authenticated RPC family will share eligibility and projection, and use the existing lifecycle normalization and recovery triggers. Read and action responses contain the account UI fields only. A stale or replayed mutation returns a conflict and cannot create a second event; the UI refreshes. The authenticated caller is attributed in the immutable lifecycle event. Raw customer booking RLS requires a persisted link. The existing wallet remains linked-account scoped under the same authorization rule.

Verify as customer, different same-tenant customer, different-tenant customer, unlinked customer, anonymous caller, and authorized operator. Check status, time, deadline, version, audit actor, recovery row, replay and concurrent behavior using disposable records. Verify the real UI at 1440px and 390px including reload. Use a local PostgreSQL migration rehearsal. Staging needs the candidate RPCs available in the test database, with any staging schema application subject to the deployment boundary.

Application rollback can restore the previous read-only tenant UI. The schema change should remain additive for rollback of the application, preserving existing audit rows and the linked-access boundary.

## Evidence on 2026-12-03

| Check | Result |
| --- | --- |
| Production-bundle build | `bun run build:production` exited 0 with Bun 1.3.14 and Node 22.23.5. The final browser bundle was built with its API URL bound to a loopback fixture adapter. |
| Focused unit regressions | `bunx vitest run tests/unit/{customers-module-gaps,bookings-privacy-boundary,gate3-fix,booking-lifecycle-contract,booking-lifecycle-transitions,confirm-release-waitlist,booking-cancellation-contract}.test.ts` exited 0. All 161 tests passed. |
| Repository-wide units | `bun run test` reported 3,952 passed, nine skipped and one failure. The Time Machine fixture invokes GNU `tar -I zstd`, which fails on the macOS tar used here. The same failure reproduced on the Muse base. |
| Typecheck | `bunx tsc --noEmit` exited 2 with 176 diagnostics on both the Muse base and candidate. The reports match after normalizing checkout paths. |
| Lifecycle SQL | `psql -X -v ON_ERROR_STOP=1 -f tests/security/customer-account-booking.local.sql` exited 0 on disposable PostgreSQL 18. The lifecycle authority, offered-context, self-exclusion and waitlist-recovery SQL regressions also exited 0. The PostgreSQL bootstrap used the migration chain with local Supabase infrastructure stubs. Three older auth fixture inserts were skipped after failure on an absent mock auth column. |
| Concurrent customer and operator | A two-session PostgreSQL probe held the operator transition transaction open. The customer mutation waited on the shared advisory lock, then returned `PT409` after the operator committed. The row was confirmed at version 2 with one operator audit event. |
| Browser | Playwright ran `customer-account-actions.spec.ts` and `customer-portal-hydration.spec.ts` against the built loopback application. Both passed. The adapter supplied disposable auth and forwarded account RPCs to PostgreSQL as the authenticated fixture role. Browser checks exercised confirmation, a stale cancellation conflict, authoritative reschedule, reason-required cancellation and reload after each change. |
| Browser fixture database readback | PostgreSQL returned cancelled at version 4 with the selected new time, recomputed deadline and reason. It recorded three events with successive versions 2, 3 and 4 for the same `customer_account` actor, plus a released-slot row with the same time and reason. |

[Desktop account](../evidence/customer-account-actions/account-desktop.png) · [Mobile account](../evidence/customer-account-actions/account-mobile.png) · [Mobile reschedule](../evidence/customer-account-actions/account-reschedule-mobile.png) · [Mobile cancellation readback](../evidence/customer-account-actions/account-cancelled-mobile.png)

Staging qualification is pending. The candidate needs the additive RPC migration and the candidate application available together on an authorized staging target. The loopback evidence uses real PostgreSQL state with simulated Supabase Auth and HTTP transport. The existing token and operator regression coverage exercised their database contracts. Real staging Auth, PostgREST and provider reminder delivery remain unverified.

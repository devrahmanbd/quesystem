# P4 — Authorized-Operator Booking Cancellation Verification

**Record date:** 2026-08-27
**Repository:** `devrahmanbd/quesystem2`
**Candidate source commit:** `5663b2028eac4f75d71d8121c5f9b673cc25d2c5` (`feat(bookings): add authorized cancellation authority slice`).
**Published GitHub `main` verification:** `310f1504738d6912bf559315ea3a085c6f511528`, verified against the GitHub commit API after a normal non-force push on 2026-08-27.
**Deployment authority:** The repository owner and DevOps control all migration and deployment work. No Germany-host, production database, production account, or production customer data was accessed while preparing this candidate.

## Scope and security decision

Phase 4 adds one narrowly bounded **authorized-operator** cancellation command for pending and confirmed bookings. The actual database authority requires authentication, booking-tenant membership or super-admin status, and the named `bookings.cancel` permission. The migration removes the built-in `staff` grant for this capability, retains the `owner` grant, and leaves any company-scoped custom-role grant opt-in through the existing `has_permission` path.

> **Cancellation is not a generic status transition.** The generic operator transition RPC now rejects `cancelled`; the dedicated cancellation RPC atomically records the reason, optimistic version change, immutable lifecycle event, and durable post-commit work record.

| Surface | Candidate implementation | Deliberate boundary |
|---|---|---|
| Pure contract | `src/lib/booking-cancellation.ts` validates a nonblank cancellation reason of at most 500 characters, an expected optimistic version, and an operation UUID. | Client validation is not authorization. |
| Server boundary | `src/lib/booking-cancellations.functions.ts` requires authenticated Supabase context, resolves the caller workspace before the RPC, uses `cancel_booking_for_authorized_operator`, and returns a bounded work-status envelope. | It does not send email, SMS, calendar, telephony, webhook, queue, MCP, SDK, or QBX work. |
| Database authority | `supabase/migrations/20260827110000_authorized_operator_booking_cancellation.sql` applies the permission decision, advisory lock, tenant/capability checks, version check, operation-id replay handling, immutable event, and durable work insert in one transaction. | It must be rehearsed only on an approved disposable or restored non-production database before it is treated as database evidence. |
| Durable handling state | `booking_cancellation_work` records the cancellation work request and is integrity-bound to its booking, tenant, lifecycle event, operation, and actor. The default is `skipped` with `delivery_disabled`. | It is **not** an outbox, worker, provider delivery, retry engine, or compensation implementation. |
| Delivery control | `booking_cancellation_delivery_controls` is a RLS-enabled singleton defaulting to disabled. Browser roles have no privileges; only `service_role` receives table privileges. | There is no Phase 4 source path that enables delivery, and no worker exists to act on it. |
| Canonical UI | `src/routes/_authenticated/dashboard.bookings.tsx` has a keyboard-accessible AlertDialog, requires a reason, exposes permission discovery only, holds an operation UUID across an ambiguous retry, and explains the actual returned work state. | UI discovery and disabled controls do not replace RPC/RLS authority. The DEV fixture never submits a mutation. |
| Legacy customer cancellation | `src/lib/booking.functions.ts` retains separate token-based customer cancellation functions. | The operator RPC does not merge, broaden, or replace the legacy customer-token path. |

## Local validation performed

| Check | Result | Exact local evidence |
|---|---|---|
| Working-tree integrity | Passed | `git diff --check` completed cleanly; `bash -n scripts/run-p4-booking-cancellation-authority-local.sh` completed cleanly. |
| Focused lifecycle/cancellation contracts | Passed | `pnpm exec vitest run tests/unit/booking-cancellation-contract.test.ts tests/unit/booking-lifecycle-contract.test.ts`: **2 files, 14 tests passed**. |
| Production build | Passed | `pnpm run build:production` completed; browser public-configuration embedding and Nitro SSR verification both passed. |
| Maintained unit suite | Passed | `pnpm test`: **97 files, 1,737 tests passed**. The expected test-owned `security-events` stderr diagnostics remained visible. |
| Declared release contracts | Passed | `pnpm run test:release:contracts`: **4 files, 57 tests passed**. |
| DEV-only browser fixture | Passed | Actual repository server at `http://127.0.0.1:8080`; `PLAYWRIGHT_BASE_URL=http://127.0.0.1:8080 PLAYWRIGHT_ARTIFACTS_DIR=/tmp/quesystem2-playwright-phase4 pnpm exec playwright test tests/e2e/booking-cancellation-fixture.spec.ts`: **2 passed** at desktop and 375-pixel mobile widths. The fixture opened and dismissed the confirmation dialog only; mutation was intentionally disabled. |
| Disposable-database authority run | Not run | The runner was deliberately invoked without `P4_LOCAL_DATABASE_URL` and refused with exit code `64` before connecting. No approved disposable/restored database target was available. |

The known build warnings remain visible: the Vite native-loader `__dirname` notice, `vite-tsconfig-paths` notice, two route files without `Route` exports, and bracketed SVG/XML route parameter-name warnings. Local tests and builds do not turn these into a production acceptance claim.

## Required DevOps rehearsal and controlled post-deploy proof

The following work is a release blocker for the database-backed cancellation action. It must occur on an explicitly approved loopback-only disposable or restored non-production database; it must never target `que.qubickle.com`, Germany-host production, shared staging, or real customer data.

| Step | Owner | Required evidence |
|---|---|---|
| Apply migrations in order to the approved rehearsal target | DevOps | Migration transcript, target classification, database revision before/after, and evidence that the target contains no production customer data. |
| Run cancellation authority evidence | DevOps | `SECURITY_TEST_TARGET=p4-local-disposable P4_LOCAL_DATABASE_URL=<approved-loopback-restored-copy> pnpm run test:security:booking-cancellation-local`, ending with `P4_LOCAL_BOOKING_CANCELLATION_AUTHORITY_OK`. The URL must be injected by DevOps, not committed or supplied in chat. |
| Review security results | Engineering and DevOps | Proof of pending/confirmed success; replay idempotency; stale-version conflict; terminal-state denial; built-in-staff denial; cross-tenant denial and read isolation; direct update/delete denial; and default `skipped` / `delivery_disabled` work state. |
| Deploy compatible application and migration through the existing Germany-host process | DevOps | Controlled change record, migration revision, application version, health signals, and an approved rollback decision. This document does not authorize deployment. |
| Controlled post-deploy browser proof | Authorized operator with DevOps observation | One sandbox booking only, with the operator’s capability and a non-production-safe reason; confirm one audit event and one `skipped` work record, and confirm that no external provider action is sent. Do not test on a live customer booking. |

## Deferred delivery and compensation boundary

No outbound compensation is implemented or approved by this candidate. Before any cancellation could notify a customer, modify a calendar, call through QBX, invoke an SDK/MCP integration, emit a webhook, enqueue a job, or retry a provider request, a separate reviewed release must supply explicit consent, approved templates, recipient and tenant policy, provider-result persistence, audit events, rate limits and abuse controls, idempotent retries, compensation and reconciliation logic, kill switches, RLS/privilege review, operational ownership, and independent rehearsal evidence.

## Safe rollback posture

If the feature must be withdrawn after a deployment, use a compatible application maintenance/hotfix path to remove discovery and command invocation while preserving existing booking state, immutable audit records, and durable work rows for investigation. Do **not** restore direct authenticated updates or deletes on `public.bookings`, and do **not** re-enable generic `cancelled` transitions. Do not destructively remove audit/work data as a rollback shortcut. Any future data correction requires an approved, separately audited maintenance procedure.

> **Candidate status:** The source vertical slice and bounded local validation are published on GitHub `main`. Phase 4 is not operationally complete until the disposable database rehearsal and controlled deployment proof above are completed by the authorized owners.

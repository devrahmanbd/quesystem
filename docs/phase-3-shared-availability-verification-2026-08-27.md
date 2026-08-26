# Phase 3 Shared Availability Verification — 2026-08-27

**Repository:** `devrahmanbd/quesystem2`
**Working tree:** `/home/ubuntu/quesystem2-delivery`
**Release status:** Candidate validated locally; deployment and database rehearsal remain DevOps work.

## Purpose and scope

Phase 3 closes the public-contract gap around the repository’s existing shared availability authority. It does not create a second availability evaluator, a second booking surface, or any external side effect. The pre-existing migration `supabase/migrations/20260825190000_p3_authoritative_availability.sql` remains the sole database authority for governed schedule inputs, slot generation, and final booking-admission parity.

> **Correction to the initial audit:** The shared availability migration already existed in the repository. An early path search did not return it. This increment therefore does not claim to have newly created the database authority; it completes the typed, version-aware paths that consume it.

| Layer | Delivered Phase 3 change | Authority and privacy boundary |
|---|---|---|
| Contract | `src/lib/availability-contract.ts` defines strict local-date validation and the versioned public availability envelope. | Accepts only valid `YYYY-MM-DD` calendar dates; it does not interpret or disclose calendar/feed content. |
| Public server query | `src/lib/booking.functions.ts` returns slots with schedule-version metadata from the existing evaluator. | The database remains the slot authority; no React or server-side duplicate availability calculation was introduced. |
| Public API | `src/routes/api/v1/availability.ts` shares strict date parsing and the bounded versioned envelope. | Output remains tenant-scoped and slot-only, without calendar titles, feed metadata, conflict rows, or customer data. |
| Public booking UX | `src/routes/u.$slug.book.tsx` clears stale selections and guides the customer to reload/reselect when schedule state or final admission changes. | The route treats final admission as authoritative; it never treats a selected slot as a reservation. |
| Type contract | `src/integrations/supabase/types.ts` records the availability RPC’s expected result shape. | Typed client consumption only; no service credential or client-side authority is added. |
| Maintained proof | `tests/unit/p3-availability-contract.test.ts` covers evaluator unicity, privacy, strict date input, version propagation, and stale-slot recovery. | Contract-level coverage complements, but does not replace, a migrated disposable database rehearsal. |

## Explicitly deferred work

No external calendar synchronization, provider retry, queue, notification, email, SMS, call, webhook, SDK/MCP, booking automation, or QBX-agent action is enabled by this increment. Token rescheduling remains outside this candidate until its token, customer-privacy, and authoritative-evaluator parity are separately reviewed.

## Local validation evidence

| Gate | Result |
|---|---|
| Focused availability contract | `tests/unit/p3-availability-contract.test.ts`: **5 tests passed**. |
| Complete unit suite | `pnpm test`: **96 files, 1,728 tests passed**. |
| Production build | `pnpm run build:production` passed. |
| Release contracts | `pnpm run test:release:contracts`: **4 files, 57 tests passed**. |
| Formatting and whitespace | `prettier --check` passed for Phase 3 files; `git diff --check` passed. |
| Guarded authority suite | `SECURITY_TEST_TARGET=local P3_LOCAL_DOCKER_HOST=unix:///var/run/docker.sock pnpm run test:security:availability-authority-local` correctly refused with exit code **69** because the disposable container `supabase_db_qubickle` was unavailable. No fallback target was attempted. |

Known Vite native-resolver notices, two non-route source-file notices, and two bracketed XML/SVG route-parameter notices remain visible. This increment did not suppress them.

## Deployment prerequisites and rollback boundary

DevOps must first rehearse the existing availability migration and the Phase 3 authority fixture on an approved restored non-production database. The fixture must never point to production. The rehearsal must verify tenant isolation, malformed calendar-feed behavior, time off, holidays, DST, capacity, schedule-version invalidation, final-admission parity, and response redaction.

Because this increment consumes an existing migration rather than introducing a new database migration, its application rollback is a normal application artifact rollback to the preceding Git revision. If the pre-existing migration has not been applied in a deployment environment, DevOps must follow the migration runbook and establish a recovery point before application rollout. Browser evidence still requires a controlled local or restored-copy fixture that can change a schedule while a booking customer holds a slot selection.

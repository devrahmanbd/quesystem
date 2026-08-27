# Phase 4 Booking Cancellation — DevOps Migration and Verification Handoff

**Audience:** Authorized DevOps and release operators
**Scope:** `supabase/migrations/20260827110000_authorized_operator_booking_cancellation.sql`
**Authority boundary:** This guide does not grant approval to run a migration. It describes the evidence required after the repository owner approves a controlled non-production rehearsal and, later, a Germany-host production release.

## What this migration changes

The migration makes operator cancellation a dedicated, versioned database command rather than a direct update or generic status transition. It corrects the repository-specific capability schema by using `permissions(key, category, description)` and `role_permissions(role, permission_key)`. Built-in `staff` loses `bookings.cancel`; `owner` retains it, `super_admin` remains governed by the established `has_permission` behavior, and tenant-specific custom roles remain opt-in.

| Object | Purpose | Access posture |
|---|---|---|
| `cancel_booking_for_authorized_operator` | Atomically checks auth, tenant/capability, live state, version, and operation id; then writes booking state, lifecycle event, and work record. | Callable by `authenticated` and `service_role`; server function must remain the application boundary. |
| `transition_booking_for_operator` | Continues non-cancellation state changes only. | Rejects `cancelled` with `booking_transition_cancellation_required`. |
| `booking_cancellation_work` | Immutable/intentionally restricted durable record of follow-on cancellation handling. | Browser roles receive `SELECT` only through RLS and `bookings.view`; no browser mutation. |
| `booking_cancellation_delivery_controls` | Singleton future-delivery control, inserted disabled. | RLS enabled; `authenticated` and `anon` receive no table privileges; only `service_role` receives table privileges. |
| `booking_cancellation_work_integrity` trigger | Ensures work row fields match the cancellation lifecycle event exactly. | Enforced before insert/update, including future operations-only handling. |

## Preflight requirements

Use an ordered migration rehearsal against a designated disposable or restored non-production database first. The database endpoint must be loopback-only for the supplied authority runner. Do not reuse an endpoint, credential, backup, database dump, or target classification that includes production customer data. Do not put database URLs or credentials in the repository, terminal transcripts intended for publication, tickets, or chat.

| Gate | Required condition | Stop condition |
|---|---|---|
| Approval | Repository owner and DevOps have approved the exact candidate SHA and target. | Any ambiguity about target ownership, data classification, or approval. |
| Target | Disposable/restored non-production target is reachable only through `localhost`, `127.0.0.1`, or `::1` for the supplied runner. | Any target URL containing the production domain or `production`, or any non-loopback hostname. |
| Ordered schema | All migrations through Phase 4 apply successfully in their normal order. | Migration failure, drift, manually altered schema, or missing lifecycle prerequisites. |
| Application | Candidate application build has passed its local production-build gate. | Build/configuration failure or unexpected schema/RPC mismatch. |
| Delivery switch | `booking_cancellation_delivery_controls.delivery_enabled` remains `false`. | Any enabled setting without a separately approved provider-work release. |

## Rehearsal procedure

First apply the repository’s ordered Supabase migration process to the approved rehearsal target according to the team’s existing database-change controls. Do not selectively execute only the Phase 4 file, and do not run it against the Germany-host production database during rehearsal.

After the schema is confirmed ready, have DevOps inject the local restored-copy URL only into the process environment and execute the repository command below. The command fails before connection unless the target marker and URL are present; it also rejects non-loopback, production-like URLs and performs a schema/RPC readiness probe before loading the fixture.

```bash
SECURITY_TEST_TARGET=p4-local-disposable \
P4_LOCAL_DATABASE_URL='<approved loopback restored-copy URL>' \
pnpm run test:security:booking-cancellation-local
```

The expected terminal success marker is:

```text
P4_LOCAL_BOOKING_CANCELLATION_AUTHORITY_OK
```

The fixture wraps all seeded users, companies, bookings, lifecycle events, and work records in `BEGIN` / `ROLLBACK`. That rollback property is an additional safeguard, not a substitute for correct target classification.

## Required authority assertions

The rehearsal must retain the full command output and verify the conditions below. A successful build, browser fixture, or static contract test does not substitute for any row-level authority assertion.

| Assertion | Expected result |
|---|---|
| Authorized owner cancels pending booking | Booking becomes `cancelled`, `operation_version` increments from 1 to 2, one immutable lifecycle event and one `skipped` / `delivery_disabled` work row exist. |
| Authorized owner cancels confirmed booking | Same atomic records exist, with `previous_status = confirmed`. |
| Same actor/booking/operation replay | Existing result returns; no second lifecycle event or work record appears. |
| Stale optimistic version | RPC raises SQLSTATE `40001`. |
| Terminal cancellation | RPC raises SQLSTATE `22023`. |
| Built-in staff member without custom cancellation grant | RPC raises SQLSTATE `42501`. |
| Cross-tenant caller | RPC raises SQLSTATE `42501`; foreign lifecycle and work rows remain unreadable. |
| Reused operation from a foreign actor/booking | RPC raises SQLSTATE `23505`. |
| Direct authenticated booking update/delete | Fails with insufficient privilege. |
| Generic cancelled transition | Fails with the dedicated-cancellation-required invalid-state error. |

## Production handoff and rollback

Only after a successful rehearsal and release approval may DevOps schedule the Germany-host change under normal maintenance controls. Production verification should use one approved sandbox/test booking, not a live customer booking. Confirm that the returned work status is `skipped`, confirm one matching lifecycle event and work row, and confirm that no email, calendar, telephony, webhook, queue, MCP, SDK, or QBX action occurred.

If a rollback decision is needed, preserve audit and durable-work records and prevent new UI command invocations through a compatible application maintenance/hotfix release. Do not grant direct booking updates/deletes back to browser roles and do not restore generic cancellation transitions. A destructive schema/data rollback is not a safe first response because it can erase operational history needed for investigation.

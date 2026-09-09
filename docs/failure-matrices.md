# Failure Matrices — QUE Operational Resilience

This document defines the system's behavior under dependency failures. It is the living complement to SYSTEM.md section 5 (Infrastructure) and TODO-PHASES-1-12.md Phase 26.

---

## Design Principles

| Principle | Behavior |
|-----------|----------|
| **Fail closed** | Security-critical surfaces (auth, booking creation, payments) DENY when infrastructure is unavailable |
| **Degrade gracefully** | Non-critical surfaces (read-mostly pages, dashboard) fall back to cache or DB |
| **Never lose data** | Queue jobs pause and drain on recovery; no booking is lost |
| **Compensate** | Failed notifications retry; missed reminders are swept after recovery |
| **No partial state** | Booking creation either fully succeeds or fully fails — no orphaned records |

---

## Matrix 1: Redis Failure

Redis powers: rate limiting, session cache, queue broker (optional).

| Scenario | Expected Behavior | Fail Policy |
|----------|------------------|-------------|
| Redis unreachable during rate limit check | Rate limit DENIES all requests (fail-closed for sensitive buckets) | **FAIL CLOSED** |
| Redis unreachable during session validation | Session falls back to DB-backed validation | **GRACEFUL DEGRADATION** |
| Redis unreachable during job enqueue | Job written to Postgres `job_queue` table as fallback | **NO DATA LOSS** |
| Redis recovers after outage | Queue backlog drains; rate limit counters re-sync | **AUTO-RECOVERY** |

### Implementation

**Rate limiting (src/lib/rate-limit.server.ts):**
- Sensitive buckets (`booking.create`, `auth`, `login`, `password`, `mfa`, `payment`, `card`) use `isSensitive()` check
- When Redis RPC fails: returns `{ ok: false, degraded: true }` for sensitive buckets
- Non-sensitive buckets: uses in-memory counter as last resort (less precise, but never blocks)
- Circuit breaker: after 5 consecutive RPC failures, stops calling DB for 30s cooldown

**Session fallback:**
- Primary: Redis session store (fast path)
- Fallback: `user_sessions` table in Supabase (DB-backed)
- Fallback is slightly slower but fully functional — user stays logged in

**Queue:**
- Primary: RabbitMQ (if configured) or Redis
- Fallback: Postgres `job_queue` table with `run_at` scheduling
- Cron worker scans for due jobs every 30s — catches backlog on recovery

### Simulation Script

`scripts/failure-redis.ts` — sets `REDIS_REST_URL` to an unreachable host and asserts:
- Rate limit check on sensitive bucket returns `ok: false`
- Session lookup falls back to DB (returns valid session)
- Job enqueue writes to Postgres fallback

---

## Matrix 2: Supabase Outage

Supabase is the primary data store. All reads and writes go through it.

| Scenario | Expected Behavior | Fail Policy |
|----------|------------------|-------------|
| Booking creation with DB unreachable | Returns `503 Service Unavailable` with clear maintenance message | **FAIL CLOSED** |
| Partial booking state (customer created, slot not reserved) | Idempotency key prevents duplicate; no orphaned rows | **NO PARTIAL STATE** |
| Read-mostly page (dashboard, calendar view) | Degrades to in-memory cache or last-known-good response | **GRACEFUL DEGRADATION** |
| DB recovers | Queued retries execute with idempotency keys | **AUTO-RECOVERY** |

### Implementation

**Booking creation idempotency:**
- Each booking request carries a client-generated `idempotency_key` (UUID)
- Duplicate requests with same key return the original booking (not a duplicate)
- No partial state: all writes in a single transaction, rolled back on failure

**Maintenance response:**
- When Supabase is unreachable, `/book/$tenantSlug` returns:
  ```json
  { "error": "maintenance", "retry_after": 30, "message": "We're experiencing temporary unavailability. Please try again shortly." }
  ```
- Status code: 503 with `Retry-After: 30` header

**Read degradation:**
- Dashboard calendar: uses last-fetched data from browser cache
- Availability page: shows "Unable to load availability" with retry button
- No 500 errors exposed to users

### Simulation Script

`scripts/failure-supabase.ts` — sets `SUPABASE_URL` to an unreachable host and asserts:
- Booking creation returns 503 with maintenance JSON
- No rows written to any table (transaction rollback)
- Duplicate booking with same idempotency key returns original

---

## Matrix 3: Email/Telephony Provider Failure

Providers: Resend (email), Twilio (SMS), UltraMsg (WhatsApp), SMTP.

| Scenario | Expected Behavior | Fail Policy |
|----------|------------------|-------------|
| Email provider unreachable | Notification written to `notifications` table with `status: pending`; in-app notification shown | **DEGRADE TO IN-APP** |
| SMS gateway timeout | Same — in-app notification + retry queue | **DEGRADE TO IN-APP** |
| All providers unreachable | Reminder stored as `in_app` channel; visible in dashboard | **NEVER SILENT DROP** |
| Provider recovers | Compensation sweep dispatches all `pending` reminders | **AUTO-COMPENSATION** |

### Implementation

**Notification degradation chain:**
1. Try primary channel (e.g., email via Resend)
2. On failure → try fallback channel (e.g., SMS via Twilio)
3. On failure → write to `notifications` table with `status: pending` and `channel: in_app`
4. User sees in-app notification in dashboard
5. Compensation cron sweeps `pending` rows every 5 min when providers are healthy

**Idempotent dispatch:**
- Each reminder wave has a unique key: `booking_id|role|channel|wave`
- Same booking planned 100 times → only one dispatch per wave
- Retries use the same key — no duplicate sends

**Compensation sweep:**
- Cron: `/api/public/cron/notification-compensation` (every 5 min)
- Queries `notifications` where `status = 'pending'` and `retry_after < now()`
- Attempts dispatch; on success → `status: sent`, on failure → increment `retry_count`, set new `retry_after`
- After 10 failures → `status: dead_lettered`, admin notified

### Simulation Script

`scripts/failure-notifications.ts` — mocks Resend/Twilio as unreachable and asserts:
- Notification written to `notifications` table with `status: pending`
- In-app notification visible
- No silent drops (every notification has a row)

---

## Matrix 4: Clock/Timezone Chaos

Timezone is the #1 source of booking bugs. The system must handle:

| Scenario | Expected Behavior |
|----------|------------------|
| DST spring-forward (skip 1 hour) | No slots in the skipped hour; booking at 2:00 AM → 3:00 AM |
| DST fall-back (repeat 1 hour) | Slots exist in both occurrences; no double-booking |
| Host in UTC+6, booker in UTC-5 (11h difference) | Slots shown in booker's local time; host sees UTC+6 |
| Host in Tokyo (UTC+9), booker in New York (UTC-4) | Availability computed under host's tz, displayed in booker's tz |
| Booking across midnight in host's tz | Next-day slots available; no off-by-one |
| Booking on the exact DST boundary | Handled via `Intl.DateTimeFormat` with explicit `timeZone` option |

### Implementation

**Slot computation:**
- All availability computed in the **host's timezone** (company.timezone)
- Display converted to **booker's timezone** (browser's Intl API)
- DST handled by `Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo" })` — native Node/Chrome support

**No double-booking:**
- Slot reservation uses `scheduled_at` in UTC (stored) + `timezone` (display)
- Unique constraint: `(company_id, staff_id, scheduled_at_utc)` — DB-level prevention
- Application-level check before insert: no overlapping bookings for same staff+time

**Impossible slot prevention:**
- If computed slot falls in DST gap (e.g., 2:30 AM doesn't exist on spring-forward day) → slot skipped
- If slot falls in DST overlap → both occurrences treated as distinct

### Simulation Script

`scripts/failure-timezone-chaos.ts` — tests:
- Spring-forward 2026-03-08 (US): 2:00 AM → 3:00 AM, no 2:30 AM slot
- Fall-back 2026-11-01 (US): 1:30 AM exists twice, both bookable
- Cross-zone: host UTC+9, booker UTC-4, 10 AM Tokyo = 9 PM previous day NY
- No double-booking assertion for overlapping slots

---

## Matrix 5: Load Realism

| Metric | Target | SLO |
|--------|--------|-----|
| Peak booking-link traffic | 10x normal | 100 req/s sustained |
| p95 latency (booking page) | < 500ms | Phase 11 SLO |
| p95 latency (booking create) | < 1s | Phase 11 SLO |
| Queue depth during peak | < 1000 pending | Bounded |
| Data corruption | 0 | Zero tolerance |

### Implementation

**Booking link page:**
- Server-side rendered (SSR) — no client-side waterfalls
- Availability computed once per page load, cached 30s per tenant
- No N+1 queries — single join query for slots + existing bookings

**Booking creation:**
- Rate-limited (60 req/min per IP, fail-closed)
- Slot reservation with DB-level unique constraint
- Webhook/notification fires async (non-blocking)

**Queue bounding:**
- Max queue depth: 10,000 jobs
- Backpressure: if depth > 8,000 → new non-critical jobs rejected with 429
- Critical jobs (booking confirmations) always accepted

### Simulation Script

`scripts/failure-load-realism.ts` — fires 100 concurrent booking-link requests:
- Measures p50, p95, p99 latency
- Asserts no 500 errors
- Asserts queue depth stays bounded
- Asserts no duplicate bookings

---

## Running the Simulations

```bash
# Redis failure
node --import tsx scripts/failure-redis.ts

# Supabase outage
node --import tsx scripts/failure-supabase.ts

# Notification provider failure
node --import tsx scripts/failure-notifications.ts

# Timezone chaos
node --import tsx scripts/failure-timezone-chaos.ts

# Load realism
node --import tsx scripts/failure-load-realism.ts
```

All scripts output TAP-format results and exit 0 on pass, 1 on failure.

---

## Summary

| Matrix | Fail Policy | Recovery | Data Loss |
|--------|-------------|----------|-----------|
| Redis | Fail-closed (rate limit), graceful (session) | Auto | None |
| Supabase | Fail-closed (writes), degrade (reads) | Idempotent retry | None |
| Notifications | Degrade to in-app + retry queue | Compensation sweep | None |
| Timezone | Native Intl API, DB constraints | N/A (design-time) | None |
| Load | Bounded queue, backpressure | Auto-scaling | None |

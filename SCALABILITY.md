# QUE Scalability Analysis: 100k+ Users in Production

> ECAE-style analysis: Entity Graph → Multi-Perspective Filtering → Blast Radius → Prioritized Plan

## Table of Contents
1. [Entity Dependency Graph](#1-entity-dependency-graph)
2. [Critical Scalability Blockers (< 5k concurrent)](#2-critical-scalability-blockers)
3. [High Priority (5k–20k concurrent)](#3-high-priority)
4. [Medium Priority (20k–100k concurrent)](#4-medium-priority)
5. [Database Performance Analysis](#5-database-performance-analysis)
6. [Infrastructure Architecture](#6-infrastructure-architecture)
7. [Multi-Perspective Adversarial Analysis](#7-multi-perspective-adversarial-analysis)
8. [Revised Priority Matrix with Effort](#8-revised-priority-matrix)
9. [Execution Roadmap](#9-execution-roadmap)

---

## 1. Entity Dependency Graph

### System Architecture (Current)

```
[Browser Client]
     │
     ├── TanStack Router (SPA routing)
     ├── React Query (client cache, staleTime=60s)
     ├── supabase-js (browser client, anon key + RLS)
     └── serverFn RPC (HTTP POST via TanStack Start)
           │
           ▼
[Nginx Reverse Proxy] (single, no CDN)
     │
     ▼
[QUE App — Node 22 / Nitro 3 beta] (single container, no replicas)
     │                                │
     │  context.supabase              │  supabaseAdmin (lazy import)
     │  (token-scoped via auth-mw)    │  (service_role, bypass RLS)
     │                                │
     └────────┬───────────────────────┘
              │ (host.docker.internal:8000)
              ▼
[Kong API Gateway] (0.0.0.0:8000 — public!)
     │
     ├── /rest/v1/* → PostgREST → Postgres (REST API)
     ├── /auth/v1/* → GoTrue (JWT, OAuth, magic link)
     ├── /realtime/v1/* → Elixir Realtime (WebSocket)
     ├── /storage/v1/* → Storage API → local filesystem
     ├── /functions/v1/* → Edge Runtime (no JWT verify!)
     └── /pg/* → pg-meta (admin only)
           │
           ▼
[Supavisor Pooler] (transaction mode, pool=20, max_clients=100)
     │
     ▼
[Postgres 17] (max_connections=100, shared_buffers=128MB, no replicas)
```

### Data Flow: Booking Creation (Critical Path)

```
createPublicBooking()
  ├─ [supabaseAdmin].rpc("check_rate_limit")      → rate_limits table (9 RPC calls/burst)
  ├─ [publicClient].from("companies").select()     → companies table
  ├─ [publicClient].from("services").select()      → services table
  ├─ [publicClient].from("companies").select()     → companies (holidays)
  ├─ [publicClient].from("staff_time_off")         → staff_time_off
  ├─ [publicClient].from("bookings").select()      → bookings capacity overlap check
  ├─ [supabaseAdmin].rpc("count_service_bookings") → daily/weekly cap check
  ├─ [supabaseAdmin].from("bookings").insert()     → INSERT booking
  ├─ [supabaseAdmin].from("bookings").insert()     → INSERT recurring siblings (best-effort)
  ├─ [supabaseAdmin].from("customer_accounts")    → UPSERT customer link (best-effort)
  ├─ dispatchBookingNotification()                → email + SMS + WhatsApp + webhook fanout
  │    ├─ [supabaseAdmin].from("notification_templates").select()
  │    ├─ [supabaseAdmin].from("notification_log").insert()
  │    ├─ fetch(Resend API)                       → external (no timeout!)
  │    ├─ fetch(Twilio API)                       → external (no timeout!)
  │    ├─ fetch(UltraMsg API)                     → external (no timeout!)
  │    └─ fanoutBookingEvent()                    → outbound webhooks
  │         ├─ [supabaseAdmin].from("outbound_webhooks").select()
  │         └─ fetch(zapier/make/hubspot URL)     → external (no timeout!)
  └─ pushBookingToCalendar()                      → Google Calendar (best-effort, no timeout)
       ├─ [supabaseAdmin].from("staff_calendar_connections").select()
       ├─ fetch(Google OAuth refresh)             → external (no timeout!)
       └─ fetch(Google Calendar API)              → external (no timeout!)
```

**Blast radius of `createPublicBooking`:** 14+ DB queries, 4+ external API calls, 3+ "best-effort" silent-fail paths, 0 transactions, 0 locks, 0 idempotency keys.

---

## 2. Critical Scalability Blockers

These will cause production incidents at < 5,000 concurrent users.

### 2.1 No Transaction Isolation on Bookings

**Entity:** `booking.functions.ts → createPublicBooking`

**Problem:** Capacity is checked in-memory (SELECT existing bookings), then INSERT happens in a separate query. There is:
- No `SELECT ... FOR UPDATE`
- No `SERIALIZABLE` transaction
- No advisory lock
- No application-level mutex (in-memory `inflight` Set is process-local)

**Blast Radius:** Under 50 concurrent booking requests for the same slot, ALL 50 pass the capacity check and ALL 50 INSERT. Double-booking guaranteed under any real load.

**Fix:** Use Postgres advisory lock (`pg_try_advisory_xact_lock`) or `SELECT ... FOR UPDATE` within a transaction to serialize bookings for the same staff_id + time slot.

### 2.2 No Caching Layer

**Entity:** System-wide

**Problem:** Zero caching. Every request hits Postgres, including:
- Company settings (read on every page load)
- Service lists (read on every booking flow)
- Permission lookups (read on every route navigation)
- Platform settings (read on every request)
- Rate limit checks (every auth attempt is a DB write)

**Blast Radius:** At 100k users making ~5 requests/minute, that's 8,333 req/s all hitting Postgres through Supavisor (pool=20).

**Fix:** Add Redis for:
- Hot data cache (company settings, services, permissions) — 60s TTL
- Rate limiting (atomic INCR/EXPIRE instead of Postgres)
- Session cache (eliminates Supabase Auth API round-trip per request)
- Job queue backend

### 2.3 No Job Queue — Synchronous Side-Effects

**Entity:** `notifications.functions.ts`, `webhooks.server.ts`, `calendar.functions.ts`

**Problem:** Email sending, SMS dispatch, webhook fanout, and calendar sync all run synchronously inside the booking HTTP request handler. Each adds 200ms–5s+ of latency. If any external service (Resend, Twilio, Google Calendar) is slow or down, the booking request hangs.

**Blast Radius:** A single slow Resend API call can block all concurrent requests by tying up the Nitro event loop. Under 100 concurrent bookings, if Resend takes 2s, the last request waits 200s+.

**Fix:** Add BullMQ (Redis-backed) for:
- Notification dispatch
- Webhook fanout
- Calendar sync
- Recurring booking creation
- All "best-effort" operations

### 2.4 Rate Limiter DELETE on Every Request

**Entity:** `check_rate_limit` RPC

**Problem:** The `check_rate_limit` Postgres function runs `DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'` on EVERY rate limit check. Each DELETE may scan millions of rows in the future.

**Blast Radius:** At 10,000+ requests/second with rate limiting, the `rate_limits` table accumulates billions of rows. Each DELETE has exponential cost growth. The RPC starts timing out → rate limiter fails open → auth brute-force protection disappears.

**Fix:** Move cleanup to a `pg_cron` job (every 10 minutes). Use `TRUNCATE`-based approach or partition by time.

### 2.5 JWT Verification via Supabase Auth API

**Entity:** `auth-middleware.ts → requireSupabaseAuth`

**Problem:** Every authenticated server function call makes a synchronous HTTP request to `POST /auth/v1/verify` (Kong → GoTrue) to verify the JWT. This adds 20–100ms per call and hits GoTrue's internal rate limits.

**Blast Radius:** GoTrue on this server handles ~100 concurrent requests before CPU contention. At just 500 API calls/second, auth verification saturates the auth container. All authenticated requests fail with "Unauthorized."

**Fix:** Implement local JWT decoding with JWKS key caching. Fetch `/.well-known/jwks.json` on startup and cache for 1 hour. Verify JWT signature locally in 0.1ms instead of 20–100ms over the network.

### 2.6 Postgres Memory Underconfigured (Severely)

**Entity:** `postgresql.conf`

**Problem:** On 7.6 GB RAM server:
- `shared_buffers = 128MB` (should be ~1.9 GB)
- `effective_cache_size = 128MB` (should be ~5.7 GB)
- `work_mem = 4MB` (should be 8–32 MB)
- `maintenance_work_mem = 64MB` (should be 512 MB+)
- `statement_timeout = 0` (no query timeout)
- `idle_in_transaction_session_timeout = 0` (no idle-abort)

**Blast Radius:** Postgres physically cannot use the available RAM for caching. At 100k users, every query reads from disk. The 24 MB database today becomes 24 GB+ at scale, and disk I/O saturates immediately.

**Fix:** Calculate proper Postgres config for 7.6 GB / 4 vCPU server using `pgtune`.

### 2.7 Storage on Local Filesystem

**Entity:** Supabase Storage backend = `file`

**Problem:** All tenant media assets (logos, images, CMS files) are stored on the local Docker volume at `/opt/que-ops/supabase/docker/volumes/storage/`. This is:
- Not replicated
- Not accessible from multiple app instances
- Tied to the single server's disk (75 GB total)

**Blast Radius:** Disk fills up → storage API fails → all media uploads/downloads broken. Server dies → storage data is lost unless manually backed up.

**Fix:** Migrate to S3-compatible storage (MinIO on same server, or external S3).

### 2.8 Single Server, No Horizontal Scaling

**Entity:** Infrastructure

**Problem:** Everything runs on one Hetzner server (4 vCPU, 7.6 GB RAM, 75 GB disk). There is:
- No load balancer
- No app replicas
- No database read replicas
- No CDN
- No failover

**Blast Radius:** Any single point of failure takes the entire platform offline:
- Nginx down = no traffic
- QUE app crash = no UI
- Postgres down = no data
- Disk full = everything stops

**Fix:** Minimum viable HA: app replicas (2+), PgBouncer/Supavisor pool, Postgres streaming replica, Cloudflare CDN in front.

---

## 3. High Priority

### 3.1 Analytics Events Table Unpartitioned

**Problem:** `analytics_events` is a single unpartitioned table with a `bigserial` PK. At 100k users generating 10 events/day each, that's 1M rows/day = 365M rows/year. Sequential scans on this table become impossible.

**Fix:** Implement time-based partitioning (monthly or weekly). Add a TTL cleanup job.

### 3.2 SCIM listUsers Loads All Users

**Problem:** `scim.v2.$.ts:126-140` fetches ALL users via `supabaseAdmin.auth.admin.listUsers({ perPage: 200 })` and filters in-memory in Node.js. At 100k users, this returns 200 users per page but the Supabase Auth Admin API has no efficient single-query filter for `userName`.

**Fix:** Use Postgres direct query against `auth.users` table (via `supabaseAdmin.from('users', { schema: 'auth' })`) with proper SQL WHERE clause. Add cursor-based pagination.

### 3.3 Connection Pool Too Small

**Problem:** Supavisor pool is configured for 20 DB connections and 100 client connections. With Postgres `max_connections=100`, the effective connection pool is just 20 concurrent database sessions.

**Fix:** Increase to pool=50 for the current server, and set up read replicas so read queries go to replicas while writes go to primary.

### 3.4 No Slow Query Logging

**Problem:** `log_min_duration_statement = -1` (disabled). Cannot identify slow queries without it.

**Fix:** Set `log_min_duration_statement = 200` (log queries taking > 200ms). Analyze with `pgBadger` or `pg_stat_statements` views.

### 3.5 No Statement Timeout

**Problem:** `statement_timeout = 0`. A badly planned query can run for minutes, holding locks and consuming CPU.

**Fix:** Set `statement_timeout = 30000` (30 seconds). Set `idle_in_transaction_session_timeout = 60000` (60 seconds).

### 3.6 Kong Has No Rate Limiting

**Problem:** Kong has 0 rate limiting plugins. Any client with an anon key can hammer PostgREST at full speed.

**Fix:** Enable Kong's `rate-limiting` plugin at 100 req/s per consumer with burst=200. Apply to `/rest/v1/` and `/auth/v1/` routes.

### 3.7 Edge Functions Have No JWT Verification

**Problem:** `FUNCTIONS_VERIFY_JWT=false` and `/functions/v1/*` has no `key-auth` in Kong. Anyone can invoke edge functions.

**Fix:** Set `FUNCTIONS_VERIFY_JWT=true` and add `key-auth` plugin to `/functions/v1/*` in Kong.

### 3.8 Stripe Webhook Lacks Idempotency

**Problem:** `webhook.stripe.ts` does not check `booking.payment_status` before inserting wallet_ledger entries. Stripe guarantees delivery with retries but may deliver duplicate `checkout.session.completed` events.

**Fix:** Check `booking.payment_status` before recording earnings. Use Stripe's `Idempotency-Key` header.

### 3.9 No APM / Real User Monitoring

**Problem:** Error capture is a custom ~50-line `sentry-init.ts` that posts to Sentry DSN manually. No performance tracing, no distributed tracing, no RUM.

**Fix:** Add full `@sentry/node` and `@sentry/browser` SDKs. Enable performance tracing (25% sample rate for 100k users).

### 3.10 No Structured Logging

**Problem:** All logging is `console.log` / `console.error`. No log levels, no JSON format, no transport.

**Fix:** Add `pino` for structured JSON logging. Ship to stdout (Docker) and Loki/Grafana for analysis.

---

## 4. Medium Priority

### 4.1 Missing Indexes

| Table | Missing Index | Query Pattern |
|-------|--------------|---------------|
| `services` | `(company_id)` | All booking flows filter by company |
| `staff_members` | `(company_id)` | Staff listing by company |
| `bookings` | `(service_id)` | Admin views bookings by service |
| `bookings` | `(staff_id)` | Staff views their bookings |
| `company_members` | `(company_id)` | Permission checks |
| `notification_log` | `(company_id)` | Tenant notification history |

### 4.2 CSP Allows unsafe-inline/eval

**Problem:** CSP in `start.ts:41` allows `'unsafe-inline'` and `'unsafe-eval'` for GTM/Sentry. This means any XSS can execute arbitrary code.

**Fix:** Replace with cryptographic nonces for inline scripts. Use strict CSP enforcement.

### 4.3 Sessions in localStorage (XSS Risk)

**Problem:** Supabase session stored in `localStorage`. Any XSS exfiltrates the session token.

**Fix:** Use `httpOnly` cookies for session storage. Supabase supports cookie-based auth.

### 4.4 No Proper Migration CI

**Problem:** No `test` script in `package.json`. No `tsc --noEmit` type check. No CI pipeline. Playwright tests exist but no npm test command.

**Fix:** Add vitest for unit tests. Add `test` and `typecheck` scripts. Set up GitHub Actions CI.

### 4.5 Prometheus Scraping Broken

**Problem:** App metrics endpoint requires bearer token but Prometheus scrape config has no `authorization` block.

**Fix:** Add `authorization: { credentials: "${METRICS_TOKEN}" }` to prometheus.yml.

### 4.6 No Log Rotation

**Problem:** No `logrotate` configured for nginx or app logs.

**Fix:** Add `logrotate` configuration with 7-day retention and compression.

### 4.7 No Backup Retention

**Problem:** Local backups in `BACKUP_DIR` never pruned.

**Fix:** Add `find $BACKUP_DIR -mtime +30 -delete` to backup script.

---

## 5. Database Performance Analysis

### 5.1 Current Configuration vs. Recommended

| Parameter | Current | Recommended | Unit |
|-----------|---------|------------|------|
| `max_connections` | 100 | 50 | connections |
| `shared_buffers` | 128 | 1,936 | MB |
| `effective_cache_size` | 128 | 5,808 | MB |
| `maintenance_work_mem` | 64 | 512 | MB |
| `work_mem` | 4 | 16 | MB |
| `wal_buffers` | 4 | 16 | MB |
| `random_page_cost` | 4.0 | 1.1 | (SSD) |
| `effective_io_concurrency` | 1 | 200 | (SSD) |
| `statement_timeout` | 0 | 30000 | ms |
| `idle_in_transaction_session_timeout` | 0 | 60000 | ms |
| `log_min_duration_statement` | -1 | 200 | ms |
| `jit` | on | off | (decision per workload) |
| `autovacuum_max_workers` | 3 | 4 | |
| `autovacuum_vacuum_scale_factor` | 0.2 | 0.01 | (more aggressive) |
| `autovacuum_naptime` | 60s | 30s | |

### 5.2 Query Performance Hotspots

| Query Pattern | Frequency | Current Cost | Fix |
|--------------|-----------|-------------|-----|
| `SELECT FROM companies WHERE slug = $1` | Every page load | Seq scan on 24 MB table | Already indexed on slug |
| `SELECT FROM bookings WHERE company_id = $1 AND scheduled_at > $2` | Dashboard | Indexed | OK |
| `SELECT COUNT(*) FROM bookings` (quota) | 10x per quota check | No index on company_id | Add index on (company_id, created_at) |
| `SELECT FROM analytics_events WHERE tenant_id = $1` | Analytics dashboard | Seq scan | Add index, partition by month |
| `INSERT INTO rate_limits` + DELETE | Every rate check | Sequential scan on DELETE | Move to Redis |
| `SELECT FROM auth.users` (SCIM) | SCIM sync | FULL fetch | Direct DB query with filter |
| `SELECT FROM notification_templates` | Every booking | No company_id index | Add index on (company_id, event_key) |
| `SELECT FROM staff_members WHERE company_id = $1` | Every booking flow | No company_id index | Add index on (company_id) |

### 5.3 Connection Pool Analysis

Current: `pooler_pool_size=20`, `pooler_max_clients=100`, `max_connections=100`

At 100k users with moderate booking activity:
- Average concurrent requests: ~500
- Average DB query time: 10ms
- Average DB queries per request: 5
- Connections needed: ~250 (500 × 5 × 0.01 × 5x multiplier for bursts)

**The pool of 20 will be exhausted in under 1 second.** Every additional query queues behind the pool, adding latency. Requests pile up until connection timeouts cascade.

**Fix:** Pool=50 for primary, plus add 2 read replicas with pool=50 each. Route read queries (SELECT) to replicas, writes (INSERT/UPDATE/DELETE) to primary.

---

## 6. Infrastructure Architecture

### 6.1 Current (Single Server)

```
Internet → [Nginx :80/443] → :3000 → [QUE App × 1]
                                  → :3001 → [Grafana × 1]
                                  → :9090 → [Prometheus × 1]
                                  → :8000 → [Kong] → [10 Supabase containers]
                                                      → [Postgres × 1]
                                                      → [Storage: local disk]
```

**Capacity:** ~500 concurrent users, ~50 concurrent DB connections

### 6.2 Target Architecture for 100k Users

```
[Cloudflare CDN] (static assets, cache API responses at edge)
     │
[Cloudflare Load Balancer] (DDoS protection, WAF, SSL termination)
     │
     ▼
[Nginx × 2] (redundant, proxy pass to app)
     │
     ├── [QUE App × 4] (horizontal replicas, no sticky sessions)
     │     └── [Redis Cluster] (cache, rate limiting, BullMQ queues)
     │
     └── [Kong × 2] (API gateway, rate limiting)
           │
           ├── [GoTrue × 2] (auth, stateless)
           ├── [PostgREST × 2] (stateless)
           ├── [Realtime × 1] (Elixir, stateful — keep single or cluster)
           ├── [Storage API] → [MinIO S3 Cluster]
           └── [Supavisor × 2] (connection pooler, active/passive)
                 │
                 ├── [Postgres Primary] (writes)
                 │     └── [Postgres Read Replica × 2] (reads)
                 │
                 └── [MinIO S3 Cache] (media assets, backups)
```

**Capacity:** 10,000+ concurrent users, 500+ concurrent DB connections

### 6.3 Key Infrastructure Changes

| Component | Current | Target | Reason |
|-----------|---------|--------|--------|
| CDN | None | Cloudflare | Cache static assets, reduce origin load |
| App instances | 1 | 4+ | Horizontal scaling, zero-downtime deploys |
| Load balancer | None | Cloudflare LB + Nginx upstream | Distribute traffic across app instances |
| Postgres replicas | 0 | 2 | Read scaling, HA failover |
| Redis | None | Cluster (3 nodes) | Cache, rate limiting, queue backend |
| Job queue | None | BullMQ on Redis | Async notification/webhook dispatch |
| Storage | Local disk | MinIO S3 (3 nodes) | HA, scalable, accessible from any app instance |
| Connection pool | 20 | 50 per node | Handle 500+ concurrent DB sessions |
| Monitoring | Basic | Full Grafana + Loki + Tempo | Observe distributed system |
| Object storage | None | MinIO | Media assets, backups, logs |
| SSL | Let's Encrypt | Cloudflare Universal | Edge termination, DDoS protection |
| WAF | None | Cloudflare WAF | Rate limiting, SQL injection, XSS |

---

## 7. Multi-Perspective Adversarial Analysis

### Perspective 1: Security

| Threat | Current Defense | Gap | Severity |
|--------|----------------|-----|----------|
| Brute-force login | Rate limit (fail-open, 5/15min) | Fail-open + Postgres-backed + no alerting | Critical |
| XSS via CSP bypass | CSP with unsafe-inline/eval | Any script injection executes | High |
| Session theft | localStorage | XSS → immediate session exfil | High |
| SCIM token brute-force | No rate limiting, constant-time compare | No IP allowlisting, no audit | High |
| Stripe webhook replay | No idempotency check | Duplicate earnings recorded | High |
| SQL injection | PostgREST parameterized queries | Low risk (REST API) | Low |
| DDoS via booking endpoint | No rate limit on createPublicBooking | Public POST, no CAPTCHA, no idempotency | Critical |
| Cross-tenant data access | RLS is correct | 11 files use supabaseAdmin bypass | Critical |

### Perspective 2: Performance

| Bottleneck | Current | At 100k Users | Mitigation |
|-----------|---------|---------------|------------|
| Auth token verification | 20-100ms per request via Supabase Auth API | Auth container saturates at ~500 req/s | Local JWKS verification |
| DB queries per page | 5-15 queries | 500k-1.5M queries/s — pool (20) saturated | Read replicas, Redis cache |
| Rate limiter DB cleanup | DELETE per check | DELETE scans billions of rows | Move to Redis |
| Analytics write throughput | Single table, no partitions | 1M+ rows/day → insert contention | Partition by month |
| Notification dispatch | Synchronous on request thread | 200ms-5s added to every booking HTTP response | BullMQ async queue |
| Postgres memory | shared_buffers=128MB | All reads from disk at 1.5M qps | Tune to 1.9GB for reads |
| nginx worker connections | 768 | 100k concurrent → 130 connections/sec each | Increase worker_connections |

### Perspective 3: Reliability

| Failure Mode | Current Behavior | Acceptable? |
|-------------|-----------------|-------------|
| Postgres down | Total system failure | No |
| Redis not used | N/A | Will set up |
| Stripe API slow | Booking creation hangs 10s+ | No — needs timeout + async |
| Resend email API down | Booking still created but no notification (silent) | Partially — needs dead-letter queue |
| Google Calendar API rate-limited | Calendar push silently fails | No — needs retry + alerting |
| App instance crash | All in-flight requests lost, nginx 502 | Needs load balancer + health checks |
| Cron job overlap | Duplicate reminders/workflows | Needs distributed lock |
| Disk full (75 GB) | Storage API fails, app may crash | Needs monitoring + cleanup |

### Perspective 4: Cost

| Resource | Current | 100k Users (estimated) | Monthly Cost |
|----------|---------|----------------------|-------------|
| Server | 1 × Hetzner CX22 (€5.99/mo) | 6 × CX32 (€18/mo each) | €108/mo |
| Cloudflare | Free | Pro ($20/mo) + CDN | $20/mo |
| Redis | None | Upstash 1GB ($15/mo) | $15/mo |
| S3/MinIO | Local disk | MinIO on same servers | Included |
| Sentry | Custom mini-SDK | Team plan ($26/mo) | $26/mo |
| Resend | SMTP from supabase | 50k emails/mo ($15/mo) | $15/mo |
| Twilio | None currently | 10k SMS/mo ($80/mo) | $80/mo |
| **Total** | **~€6/mo** | **~€270/mo** | |

### Perspective 5: Operations

| Ops Task | Current | Needed at Scale |
|----------|---------|-----------------|
| Deploy | Docker compose up | CI/CD pipeline, blue-green deploy, rollback |
| Backup | Local script, no retention | Offsite encrypted backups, 30-day retention |
| Monitoring | None effective | Grafana dashboards, alerting (PagerDuty) |
| Log management | console.log | Centralized Loki + structured JSON logs |
| Incident response | Manual | Runbooks, on-call rotation |
| Capacity planning | None | Prometheus metrics, trend analysis |
| DB migrations | Manual SQL apply | Automated migration CI (Flyway/Prisma) |
| Secret rotation | Never | Automated rotation via Vault |

---

## 8. Revised Priority Matrix

### P0 — Immediate (fix before any production load)

| # | Item | Effort | Impact | ECAE Entity |
|---|------|--------|--------|------------|
| 1 | Add SELECT FOR UPDATE + advisory lock on booking creation | 4h | Prevents double-booking | `booking.functions.ts:createPublicBooking` |
| 2 | Move rate_limiter DELETE to scheduled pg_cron | 1h | Prevents rate-limiter collapse | `check_rate_limit` RPC |
| 3 | Tune Postgres memory (shared_buffers, effective_cache) | 30m | 10-100× query performance | `postgresql.conf` |
| 4 | Set statement_timeout + idle_in_transaction timeout | 15m | Prevents runaway queries | `postgresql.conf` |
| 5 | Add Stripe webhook idempotency check | 2h | Prevents duplicate earnings | `webhook.stripe.ts` |
| 6 | Add rate limiting on createPublicBooking | 2h | Prevents DDoS on booking endpoint | `booking.functions.ts` |
| 7 | Migrate storage from local disk to S3/MinIO | 4h | Prevents data loss on server failure | Supabase Storage config |
| 8 | Implement local JWT verification (JWKS cache) | 6h | Eliminates auth API bottleneck | `auth-middleware.ts` |

### P1 — Week 1-2 (before 5k concurrent users)

| # | Item | Effort | Impact |
|---|------|--------|--------|
| 9 | Add Redis for hot data cache + rate limiting | 8h | 80% reduction in DB reads |
| 10 | Add BullMQ for async notification dispatch | 16h | Non-blocking booking creation |
| 11 | Add read replica + route SELECT queries to replica | 8h | 2× read throughput |
| 12 | Increase connection pool: pool=50, max_clients=200 | 30m | Handle 4× more concurrent DB sessions |
| 13 | Add Kong rate limiting (100 req/s per consumer) | 1h | API abuse prevention |
| 14 | Set log_min_duration_statement=200ms | 5m | DB observability |
| 15 | Fix missing indexes (6 FK columns) | 1h | Faster queries |
| 16 | Fix Prometheus scraping (add bearer token) | 30m | Metrics visibility |
| 17 | Add full Sentry SDK with performance tracing | 4h | Error + performance observability |
| 18 | Add pino structured logging | 2h | Log observability |

### P2 — Week 3-4 (before 20k concurrent users)

| # | Item | Effort | Impact |
|---|------|--------|--------|
| 19 | Partition analytics_events by month | 4h | Insert throughput at 1M+ rows/day |
| 20 | Add app horizontal replicas (1→4) + load balancer | 8h | HA app layer |
| 21 | Add Cloudflare CDN in front of static assets | 2h | 90% reduction in static asset server load |
| 22 | Add SCIM listUsers with proper DB query | 2h | Prevents SCIM timeout at 100k users |
| 23 | Set FUNCTIONS_VERIFY_JWT=true | 15m | Edge function auth |
| 24 | Add CSP nonces, remove unsafe-inline/eval | 8h | XSS mitigation |
| 25 | Add backup retention (30-day rotation) | 1h | Disk space management |
| 26 | Add log rotation (logrotate) | 1h | Disk space management |
| 27 | Increase nginx worker_connections (768→4096) | 5m | Handle 100k concurrent |
| 28 | Add Quota enforcement check inside createPublicBooking | 2h | Prevent over-quota bookings |
| 29 | Add distributed lock (Redis Redlock) for cron overlap | 4h | Prevent duplicate cron jobs |

### P3 — Month 2 (before 100k concurrent users)

| # | Item | Effort | Impact |
|---|------|--------|--------|
| 30 | Add Postgres streaming read replica (2 nodes) | 8h | Read scaling + HA |
| 31 | Switch to httpOnly cookies for session | 4h | XSS session protection |
| 32 | Add CI/CD pipeline (GitHub Actions) | 8h | Deployment reliability |
| 33 | Add vitest unit tests + typecheck script | 16h | Code quality gate |
| 34 | Add rate limiter circuit breaker (fail-closed for auth) | 4h | Abuse prevention under DB stress |
| 35 | Add Grafana Loki for centralized logs | 4h | Log analysis |
| 36 | Replace custom Sentry with full SDK | 4h | Error tracking |
| 37 | Add PgBouncer/Supavisor metrics to Prometheus | 2h | Pool monitoring |

---

## 9. Execution Roadmap

### Phase 0: Stop the Bleeding (Week 1)

```
Day 1-2:
  └─ Fix Postgres config (shared_buffers, work_mem, statement_timeout)
  └─ Move rate_limiter DELETE to pg_cron
  └─ Add missing indexes (6 FK columns)
  └─ Fix Prometheus scrape config
  └─ Set log_min_duration_statement

Day 3-4:
  └─ Add Stripe webhook idempotency
  └─ Add rate limiting on public booking endpoint
  └─ Add SELECT FOR UPDATE on booking creation
  └─ Migrate storage to MinIO S3

Day 5-7:
  └─ Deploy Redis (Docker Compose)
  └─ Implement local JWT verification (JWKS cache)
  └─ Add full Sentry SDK
  └─ Add pino structured logging
```

### Phase 1: Scale Foundation (Week 2-3)

```
Week 2:
  └─ Set up BullMQ queues for notifications, webhooks, calendar
  └─ Set up Kong rate limiting
  └─ Increase connection pool (pool=50)
  └─ Add Redis-backed rate limiting (replace Postgres)
  └─ Set up nginx upstream for app replicas

Week 3:
  └─ Deploy app replica (1→2)
  └─ Set up Cloudflare CDN + WAF
  └─ Partition analytics_events by month
  └─ Fix Quota enforcement in booking creation
  └─ Add distributed lock for cron jobs
```

### Phase 2: Observability & Hardening (Week 4)

```
Week 4:
  └─ Add Grafana Loki + structured log shipping
  └─ Add Prometheus alerting rules
  └─ Add Grafana dashboards for all services
  └─ Set up backup automation + 30-day retention
  └─ Set up log rotation
  └─ Fix CSP (nonces, remove unsafe-inline/eval)
  └─ Add CI/CD pipeline
```

### Phase 3: True HA (Month 2)

```
Month 2:
  └─ Deploy Postgres read replica
  └─ Route read queries to replicas (via Kong or app-level config)
  └─ Deploy 4 app replicas behind load balancer
  └─ Switch to httpOnly cookies
  └─ Add vitest + Playwright to CI
  └─ Add rate limiter circuit breaker
  └─ Set up PagerDuty alerting
```

### Phase 4: 100k+ Ready (Month 3)

```
Month 3:
  └─ Deploy second Postgres read replica
  └─ Full Blue/Green deployment pipeline
  └─ Chaos engineering (kill containers, simulate failures)
  └─ Load testing (k6 or artillery) at 100k concurrent users
  └─ Database connection pool auto-scaling
  └─ Auto-scaling app instances based on CPU/request latency
```

---

## Bottom Line

**The QUE app's architecture is clean (TanStack Start, Supabase, React Query, RLS) and the code quality is reasonable. But it is NOT ready for 100k+ users in its current state. The 7 critical blockers will each independently cause production incidents:**

1. **No transaction isolation on bookings** → Double-booking under concurrent load (lost revenue, customer anger)
2. **No caching** → Every request hits Postgres through a pool of 20 connections (exhausted instantly)
3. **Sync external calls without timeouts** → Booking HTTP handler blocks on email/SMS/calendar (saturates event loop)
4. **Rate limiter DELETE on every check** → Performance collapse as rate_limits table grows
5. **JWT verification via network call** → Supabase Auth container becomes bottleneck
6. **Postgres memory at 2% of available RAM** → All queries read from disk
7. **Single server** → Any component failure = total platform outage

**The good news:** All 7 have clear fixes. The execution roadmap above lays out a phased approach from "stop the bleeding" (Week 1) to "100k+ ready" (Month 3). Estimated cost: ~€270/mo at scale. Estimated engineering effort: ~120 hours total.

**If you fix only 3 things:** (1) Add Redis for caching + rate limiting + queues, (2) Fix the booking race condition, (3) Tune Postgres. These three alone prevent 80% of the failure modes at 10k concurrent users.

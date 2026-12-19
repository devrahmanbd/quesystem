# QUE Architecture

**Status:** Current-state audit + target design, 2026-12-19. Audited at main
`777d35f0` (production, PR #91). Production inspection was read-only.
**Scope:** QUE only — the app at que.qubickle.com and its Supabase stack
(quebase.qubickle.com). QBX is a separate product and appears here only as a
dependency boundary. ShieldGate/Framique are out of scope.
**Relationship to other docs:** `SYSTEM.md` remains the constitution
(design contracts, product rules, security). This document is the
infrastructure/scaling architecture: topology, caching, queues, replication,
failover, resilience, and the phased path to scale. Where `SYSTEM.md` §6/§11
describe fleet/canary topology, its own 2026-11-15 amendment already states
those are targets, not production reality; this document records the measured
reality and the order in which to close the gap. When this document disagrees
with live production, production wins and this file is updated in the same
change.

**Evidence rule:** current-state claims cite `file:line`, config paths, or
measured command output from the 2026-12-19 audit. Estimates are labelled
*inferred* with their assumptions. Companion report:
`architecture-audit-2026-12-19.md` (workspace copy) holds the full evidence.

---

## 1. What QUE is, architecturally

QUE is a multi-tenant booking operating system: one shared Postgres database,
shared schema, tenant isolation by `company_id` + row-level security, one
TanStack Start (React 19, Nitro node-server) application process, and a
self-hosted Supabase stack (Kong, PostgREST, GoTrue, Realtime, Storage,
Supavisor) — all on a single host shared with other Qubickle products.

Scale today (measured 2026-12-19): database 26 MB, 4 companies, 5 bookings,
162 public tables, 218 migrations. QUE is pre-launch/beta. Every scaling
statement in this document is therefore *inferred from schema and code*, not
observed under load. The design goal is not to build for 100× today; it is to
remove the specific single points of failure and per-request waste that would
hurt at 10×, in the order they would hurt, and to name the metric that
triggers each later phase.

### Principles

1. **Postgres is authoritative for booking admission.** Availability reads may
   be cached briefly; the write path (admission RPC + advisory-lock
   serialization + idempotency key) is never cached, never queued, never
   eventually consistent.
2. **Cache reads, never writes.** Config-shaped reads (plans, site settings,
   tenant services/staff/nav) are cached with short TTLs and explicit
   invalidation. Auth, booking admission, and rate-limit decisions for
   sensitive buckets fail closed.
3. **Stateless app tier.** No server-side sessions (JWT per request), uploads
   in Supabase Storage, background work external (timers/cron routes). The
   remaining in-process state is inventoried in §6 and must stay
   divergence-tolerant (≤ TTL) or move to shared storage before a second
   instance.
4. **Queue side effects, not requests.** Provider dispatch (email/SMS/etc.),
   webhook delivery, exports, and AI batch work belong behind a durable
   queue/outbox with idempotency, bounded retries, and dead-letter visibility.
   The booking request itself stays synchronous and transactional.
5. **One host is a phase, not an architecture.** Redundancy is added in
   order of blast radius: off-host backups first, then a second app
   instance, then a read replica, then a second host. Sharding and
   Kubernetes are explicitly not on the roadmap until metrics demand them
   (§11).
6. **Honest surfaces.** A cache that is never populated, a circuit breaker
   with no writer, and a queue nobody drains are worse than absence because
   they read as protection. Dead machinery is either wired or removed.

---

## 2. Current topology (measured)

```
                         ┌──────────────────── single host (8 vCPU, 62 GiB, RAID1 436 G, 84% used)
                         │
  internet ── :443 ──► HAProxy (TLS termination, TCP health checks only)
                         │  bk_openresty_protected: OpenResty 127.0.0.1:4443 (primary)
                         │                          Caddy     127.0.0.1:4444 (backup)
                         ├─► OpenResty :4443 vhosts (8 workers, gzip, no proxy_cache, no limit_req)
                         │     ├─ que.qubickle.com ──► upstream que { 127.0.0.1:3100 }  (one server)
                         │     │     └─ static try_files from /opt/quesystem2/.output/public
                         │     └─ quebase.qubickle.com ──► upstream quebase_supabase { 127.0.0.1:8013 }
                         ├─► que.service: bun → ONE node process (.output/server/index.mjs)
                         │     HOST=0.0.0.0 PORT=3100, Restart=always, no watchdog, ~60–116 MB RSS
                         └─► quebase Supabase (Docker, all single-instance, unless-stopped)
                               Kong 3.9.1 :8013 ─► PostgREST v14.12 (default pool, ~10)
                               GoTrue v2.189 · Realtime v2.102 · Storage v1.60 · imgproxy
                               Supavisor 2.9.5 :5442/:6547 (transaction mode; app does not use it)
                               Postgres 17.6 (26 MB, stock tuning, WAL archive local-only)
  app ── DB access: HTTPS to quebase.qubickle.com (hairpins HAProxy→OpenResty→Kong;
        no direct pg client, no keep-alive agent tuning, 60 s fetch timeout)
  browsers ── also call quebase directly (publishable key) → same PostgREST pool
  timers: que-confirm-release-prod (5 min) · que-backup-prod (02:30 UTC) · que-wal-prune (daily)
  pg_cron: 5 jobs (abandoned checkouts, rate-limit cleanup, trash/autosave purge, observability prune)
  observability: Prometheus/Loki/Grafana/Alertmanager/GlitchTip — duplicated (containers + systemd)
  neighbours on host: QBX/FreeSWITCH, Framique, ShieldGate-era stacks, Bitcart, Homer, LiteLLM…
```

Key measured facts:

- **Load balancing does not exist in effect.** HAProxy declares
  `balance roundrobin` (`/etc/haproxy/haproxy.cfg:62`) but each backend has
  one active server (Caddy is `backup`); OpenResty upstreams
  (`nginx.conf:455,582`) each have one server, no `least_conn`, no
  `max_fails`, no upstream keepalive (`proxy_http_version`/empty `Connection`
  absent → HTTP/1.0 close per request to Node). Health checks are TCP-connect
  only (`httpchk` count 0); `/api/public/healthz` exists but nothing polls it.
- **No edge cache, no edge rate limit, no CDN, no HTTP/2** on the QUE path
  (`proxy_cache`/`limit_req`/`limit_conn` counts 0 in live OpenResty;
  HAProxy ALPN http/1.1 only; gzip level 5 on, brotli absent). Hashed static
  assets are correctly `immutable` and served from disk by OpenResty.
- **App port exposed:** `0.0.0.0:3100` bypasses HAProxy/OpenResty (TLS, ACLs,
  any future edge limits). The repo example unit
  (`deploy/que.service.example`) specifies loopback + dedicated user +
  hardening; the live unit has none of those (runs as root via bun).
- **Deploy is in-place:** `deploy.yml` (workflow_dispatch only, gate-pinned
  SHA) resets `/opt/quesystem2`, builds in place, restarts the single
  `que.service`, health-gates on healthz, rolls back via reset+restart
  (without rebuild — `.output` may not match rolled-back source). Every
  deploy has a restart window with no second instance. A blue/green script
  exists (`scripts/deploy/update.sh`) but the live workflow does not use it.
- **Host headroom is real but shared:** 8 vCPU / 62 GiB (39 GiB available),
  load ~2.5–3.0, swap 7.3 GiB used, disk 84% (69 G free; `/var/lib/docker`
  90 G). QUE's node process uses ~1 core for JS; the other cores are
  unavailable to SSR/server functions. Neighbour interference is a
  demonstrated failure mode: `que-cpu-guard` runs every ~15 min because
  quebase containers were previously CPU-capped by QBX neighbour settings.

---

## 3. Data tier: tenant model, pooling, tuning

**Tenant model — strong.** Shared DB/schema, `company_id` on 106/162 tables
(core tables NOT NULL + FK cascade), RLS enabled on 162/162 tables (0 FORCE),
308 live policies, writes to bookings pushed through definer RPCs
(direct UPDATE/DELETE revoked from `authenticated`). No shard routing, no
per-tenant schema/DB. Tables without `company_id` are mostly genuinely global
(`plans`, `platform_settings`, …), identity, or child-of-tenant via parent FK;
notable gaps with no tenant key: `audit_log`, `analytics_events`,
`security_events`, `marketing_leads`, `rate_limits`, `job_queue`,
`inbound_webhook_events`, `support_tickets` — per-tenant audit/retention/
erasure on those needs payload joins or is impossible.

**Double-booking prevention — partial.** No exclusion constraint
(`btree_gist`/`tstzrange` absent; explicitly considered and not added,
`20261125040000…:616-619`). Safety rests on admission RPCs +
`pg_advisory_xact_lock` + `FOR UPDATE` + idempotency keys. Sound if every
write path goes through those RPCs; direct table writes bypass it. Write
throughput per hot staff member is lock-bound by design; contention scope is
narrow, so this is a latency shape, not a throughput wall, at foreseeable
scale.

**Pooling — the first saturation point is PostgREST, not Node.** App has no
direct pg client; all access is HTTP via Kong→PostgREST (plus browsers
directly). PostgREST has no `PGRST_DB_POOL*` env set → default pool
(*inferred* 10) caps concurrent DB queries from *all* API traffic.
Supavisor is present (transaction mode, default pool 20, max client 100) but
unused by the app. Postgres `max_connections=100`; 16 backends at audit.

**Tuning — stock defaults.** `shared_buffers=128 MB`,
`effective_cache_size=128 MB`, `work_mem=4 MB`, `random_page_cost=4` on a
62 GiB host. Harmless at 26 MB; wrong well before growth. 494 indexes live,
423 never scanned (expected at this volume); near-duplicate bookings indexes
(`bookings_company_time_idx` vs `bookings_company_scheduled_idx` partial);
no `(staff_id, scheduled_at)` index — availability overlap leans on
company+time. Polling pattern visible: 100k+ seq scans on 5-row `bookings`
(planner-correct today; verify predicates are index-friendly before volume).

**Partitioning — absent** (0 partitioned tables; one commented-out example in
migrations). Retention exists for observability (`analytics_events` 90 d,
`platform_errors` 30 d, `notification_log` 90 d, rate limits 2 d, trash
30 d) but **absent** for `bookings`, `audit_log`, `conversation_messages`,
`notifications`, `workspace_notifications`, `booking_lifecycle_events`,
`security_events`, `api_key_usage`, `webhook_deliveries` — unbounded growth
by design; without partitioning, future pruning is large DELETEs + vacuum
pressure on hot tables.

---

## 4. Hot paths (query counts measured from code)

| Path | DB round trips | Shape |
|---|---|---|
| Marketing home SSR | 1 | Root loader fetches GTM id via RPC `get_gtm_id`, uncached, every HTML render (`__root.tsx:71-74`). Page itself: 0 queries. |
| Pricing | 1 + 1 | Root RPC + client `listPlans` (`plans` select, `admin.functions.ts:67-76`), no server cache, default 30 s client staleTime. |
| Tenant booking page | ~9–10 | Theme 1 + booking config 5 (3 sequential phases; `companies` fetched 2–3× across theme/config/nav) + nav 3 sequential + embed-policy RPC 1. Zero caching. |
| Tenant home page | ~15–18 + signing | Builder/page resolution ~6 sequential phases, 7-table parallel read, then per-staff/per-gallery signed-URL fan-out (parallel N+1, 7-day URLs regenerated every request). Edge `s-maxage` headers exist but no shared cache consumes them. |
| Availability slots | 1 RPC | `availability_slots_authoritative` — computation in Postgres, timestamps only. Best-shaped hot path. |
| Create booking | ~10–15 sequential | 3 rate-limit checks (DB RPC each today), blocklist, company, service, idempotency RPC, capacity counts ×0–2, identity resolution, 1 admission RPC, then inline `planReminderWaves` + state readback. No provider dispatch in-request (correct). |
| Dashboard Today | 30+ across 2 requests | Decision deck (18 `.from` sites, bookings queried ~7× in one parallel block + more sequentially) + today-schedule composer (12 `.from` sites, in-memory 14-day × staff slot generation, up to 16 parallel slot RPCs). Plus per-server-fn `getClaims` + `current_session_active` RPC. Heaviest authenticated read. |
| Dashboard overview | 3 parallel fns | Reporting + bookings-in-range + recovery queue, 60 s staleTime. |

Client cache posture is reasonable (TanStack Query `staleTime` 30 s default,
54 explicit sites, no refetch-on-focus). The cost is server-side fan-out.

---

## 5. Cache and in-memory (owner's point: stop sending everything to DB)

### What exists

- Static hashed assets: `immutable`, disk-served. Correct.
- Route-level headers: sitemap/tenant-content/OG/theme-CSS carry
  `s-maxage`/SWR — **inert**, because no `proxy_cache` and no CDN exist to
  honor them. HTML (`/`, `/pricing`) has no `Cache-Control`/ETag: every hit
  is full SSR.
- `platform_settings`: 10 s in-process TTL cache
  (`platform-settings.server.ts:6-7`), local invalidation only. The one real
  server cache.
- Two cache systems that do no work: `adapters/cache.ts` (Redis-over-HTTP if
  `REDIS_REST_*` set — not configured; `cacheGet/Set/Del` have no callers)
  and `native-cache.server.ts` (tag cache, 5,000 entries, 60 s + SWR —
  never populated or read; publish invalidates an empty cache). False
  assurance; wire or remove.
- Redis runs on the host but **not for QUE** (no `REDIS*` env in app/unit/
  `/etc/que.env`; containers belong to other products). Rate limiter
  therefore takes the Postgres path (§8).
- Feature flags/capabilities: static in-code registry. Good — no DB reads.

### In-process state inventory (multi-instance impact)

| State | Location | Divergence risk |
|---|---|---|
| platform_settings cache (10 s) | `platform-settings.server.ts` | ≤10 s; acceptable |
| rate-limit counters | DB RPC fallback (Redis path unconfigured) | Safe; costs a DB write per check |
| test-access token bucket | `test-access.server.ts:106` | Limit × instance count |
| circuit-breaker store | `integration-health.server.ts:55`, OpenRouter client | Per-instance view; acceptable if documented |
| HTTP metrics | `http-metrics.server.ts` | Fragmented per instance; scrape all |
| inflight concurrency guard | `integrations.functions.ts:296` | Duplicate parallel actions possible |
| error-report dedupe, last-error | observability modules | Cosmetic duplicates |
| MCP rate limiter | `apps/mcp-server/src/rate-limit.ts` | Per-process; resets on restart |

Sessions need no stickiness (JWT per request, server clients sessionless).
Uploads are in Storage. No in-app timers (systemd timers POST cron routes —
multi-instance-safe only if exactly one timer fires; cron routes must be
idempotent/leased before a second instance, §7). Admin surfaces reading
local backup/evidence dirs tie those pages to this host's filesystem.

### Cache design: what to cache, TTL, invalidation

| Data | Cache layer | TTL | Invalidation | Notes |
|---|---|---|---|---|
| `plans` / pricing | In-process + edge | 5 min | On plan write (platform admin) + TTL | Canonical pricing; stale ≤5 min acceptable, or purge on write |
| Site settings / GTM id | In-process | 5 min | TTL | Kills 1 RPC per SSR render |
| `platform_settings` | In-process (exists) | 10 s → 60 s | Local invalidate exists; cross-instance via TTL | Secrets by name only; never log values |
| Tenant config: company, services, staff, locations, hours, nav, theme | In-process per tenant (or Redis Phase 1) | 30–60 s | On workspace write to those entities (tag by company_id) + TTL | Booking page 9–10 queries → ~1–2; never cache slot availability with it |
| Tenant public pages (CMS) | Edge `proxy_cache` honoring existing `s-maxage=60, swr=600` | 60 s | Publish purge via existing `cache_version` write (give it a consumer) | Headers already correct; only the cache is missing |
| Marketing HTML | Prerender or edge micro-cache | 60 s–1 h | Deploy/purge | Home/pricing/features are static-shaped |
| Signed media URLs | In-process | < URL expiry (e.g. 1 h of 7 d) | TTL | Kills per-image Storage fan-out |
| Dashboard projections | Client staleTime (exists); server only via consolidated RPC (§10) | 30–60 s | TTL | Private data: never edge-cache; `no-store` stays |
| Availability slots | **No cache** (or ≤5 s micro-cache per tenant/service/date if measured hot) | — | — | Admission re-checks under lock regardless; stale slots = failed booking UX |
| Booking admission, auth/session validity, sensitive rate limits | **Never cached** | — | — | Fail closed |
| Feature flags | In-code (exists) | deploy | — | Keep |

Rule: cache key always includes tenant where tenant-scoped; cached value
never contains another tenant's data; cache failure = fall through to DB,
never fail the request (except fail-closed surfaces above, which are not
cached).

---

## 6. Queue and async work

**What runs:** one real lifecycle loop — `que-confirm-release-prod.timer`
every 5 min POSTs the confirm-release sweep (release overdue, expire offers,
offer waitlist, dispatch due reminders). Reminder dispatch is **sequential**:
up to 500 due rows, one provider call awaited at a time, fresh SMTP transport
per send, no pooling (`reminder-orchestration.ts:788-895`,
`notifications.server.ts:63-116`). Throughput ceiling ≤500/5 min before
latency; one hanging provider stalls the batch. pg_cron runs 5 maintenance
jobs. `cron.workflows` is deliberately unscheduled (double-send defects);
domain-verify crons fail-closed (no secret); reminders/webhooks cron routes
are retired boundaries.

**Queue machinery exists but is unwired:** `adapters/queue.ts` (RabbitMQ HTTP
if configured — it is not; else Postgres `job_queue`, currently empty).
`claimJobs` has **no lease** (`SELECT … LIMIT n`, no `FOR UPDATE SKIP
LOCKED`, no visibility timeout) — concurrent drainers double-process.
Webhook-retry (exponential backoff, max 8, dead-letter + admin visibility)
and ACME-retry drainers have **no caller anywhere**; outbound webhook
delivery itself is retired (`deliverWebhook` always returns not-enabled).
No outbox (explicitly deferred in migrations). Booking idempotency is real
(client UUID, fingerprint check, 24 h TTL); queue jobs have no dedupe key.

**Synchronous-in-request that should be queued:** reminder planning is
inline post-booking (DB writes, best-effort — acceptable, but belongs in the
outbox); AI chat completions awaited in server functions (45 s timeout —
bulkhead/queue candidate); CSV export built synchronously. Provider dispatch
is correctly out of the booking request.

**Target:** durable Postgres outbox written in the same transaction as the
state change (booking confirmed → outbox row), one worker process claiming
with `FOR UPDATE SKIP LOCKED` + lease + attempts + dead-letter, idempotency
key per job, provider calls with timeouts (§8) and bounded concurrency.
Postgres-as-queue is correct at QUE's scale; RabbitMQ/Redis Streams only if
job volume or fan-out outgrows it (metric in §10).

---

## 7. Replication, backup, failover

**Verdict: replication absent, failover absent, backup partial.**

- Single Postgres primary; `pg_stat_replication` = 0, no slots in use, no
  replica container/host. WAL archiving is **on but local-only**
  (`archive_command` copies into the data dir, same disk): 3.7 GB / 234
  segments ≈ 140× the 26 MB database, pruned at 7 days. With no physical
  base backup, WAL cannot be replayed onto logical dumps — **PITR does not
  exist**; the archive currently buys disk consumption (~460 MB/day).
- Daily `pg_dump -Fc` 02:30 UTC, sha256 + `pg_restore --list` verified,
  14-day retention, mode 600 — all on the **same RAID volume as the live
  DB**. No off-host copy for QUE (QBX/Framique on the same host have
  off-host timers; QUE has none). Storage objects not in backup (volume
  empty today).
- **Effective RPO ≈ up to 24 h; host/disk loss = total loss.** RTO
  unmeasured for real scenarios (rehearsal restored near-empty dump in 8 s;
  freshness window closes 2026-12-30). Runbook claims (RPO ≤15 min, WAL to
  object storage) do not match measured reality — fix the runbook or the
  reality; §10 does reality first.
- **SPOF inventory:** host, disk (RAID1, 84% full), HAProxy, OpenResty,
  app process (no watchdog — hung-but-alive never restarts), Kong,
  PostgREST, GoTrue, Postgres, confirm-release timer (whole lifecycle loop),
  neighbour products (demonstrated CPU interference). Restart policies exist
  everywhere (`Restart=always` / `unless-stopped`); redundancy nowhere.
  Caddy backup covers OpenResty-process failure only.
- Healthz is honest but shallow: one `plans` select through
  app→Kong→PostgREST→Postgres; no auth/storage/SMTP/timer/backup/disk
  checks; no timeout on the DB query itself; unauthenticated, un-rate-limited,
  hits DB per call. Nothing auto-remediates from it.

---

## 8. Circuit breaker, timeouts, rate limiting

**Outbound resilience — partial, uneven.** 58 `fetch(` sites; no breaker/
bulkhead library. Best: OpenRouter client (45 s timeout, jittered backoff
honoring `Retry-After`, real in-memory breaker: open after 5, half-open
after cooldown) and SMTP (10/10/30 s timeouts; no pool, no sender retry —
router/sweep retry bounded). Missing timeouts: Twilio/WhatsApp/Telegram/
Discord senders (channels off in beta v1; code exists), Stripe raw-fetch
admin path + SDK unconfigured, calendar/CalDAV/iCal, GitHub releases,
Namecheap registrar, PayPal, domain verifier probes, cache/queue/mail
adapters (cache adapter sits in the rate-limit path). Integration
`circuit_state` columns/UI are **display-only** — no writer opens/closes a
circuit; launch-gate copy claiming "circuit breaker" overstates it.

**Rate limiting — app layer mature, edge absent.** Fixed-window limiter
(`rate-limit.server.ts`, 411 lines): tiers 60/300/120/1000 per min;
sensitive buckets fail closed; hashed keys; trusted-proxy IP resolution;
429 + `Retry-After` on HTTP routes (server-fn surfaces throw generic errors;
no `RateLimit-*` headers). Coverage is strong where it matters: booking
create (IP 10/h, tenant 300/h, email+tenant 10/h), waitlist, lead form
(+honeypot), newsletter, SCIM, content/workspace buckets, AI messages.
Two structural problems:

1. **Counters live in the primary DB.** Redis path exists but unconfigured;
   measured live path is `check_rate_limit` RPC writes — `rate_limits` is
   already the 2nd-largest table. Under booking-spam attack the limiter
   loads the booking database. Booking create pays 3 sequential limiter RPCs.
2. **Auth guard is browser-invoked** (`auth.tsx` calls `guardLimit()` then
   GoTrue directly) — direct GoTrue calls bypass the app layer; backstop is
   Kong's rate-limiting plugin (9 instances) + GoTrue limits. Live OpenResty
   has zero `limit_req` (repo `ops/edge` config has proper zones but is not
   deployed — do not credit it).

**Known gap:** `validateCoupon` is unauthenticated, un-rate-limited,
service-role backed, returns discount vs null — a coupon enumeration oracle.
(Flagged for the security lane; architecture notes it as an abuse surface
needing edge + app limits.)

**Target:** edge `limit_req` zones (auth, booking POST, lead, healthz) in
live OpenResty; counters in Redis (Phase 1) with DB fallback only for
fail-closed buckets; server-side auth throttling that cannot be bypassed by
calling GoTrue directly (edge limit on GoTrue paths + Kong values reviewed);
uniform outbound timeout (default 5–10 s, AI 45 s) + jittered retry only on
idempotent calls + breaker per provider (generalize the OpenRouter pattern);
bulkhead: provider dispatch concurrency capped in the worker, never in the
request path.

---

## 9. Feature / service scaling matrix

### Features

| Feature | Shape | DB load | Cacheable | Async need |
|---|---|---|---|---|
| Marketing | Read-only, spike-prone | ~0 (GTM RPC + plans) | Fully (prerender/edge) | None |
| Tenant public pages/CMS | Read-heavy | 15–18 queries + signing | Edge 60 s SWR (headers exist) | Publish purge |
| Booking config/slots | Reads ≫ writes | 9–10 + 1 RPC | Config yes; slots no | None |
| Booking create | Write, lock-serialized | 10–15 sequential | Never | Outbox for side effects |
| Dashboard/reporting | Read-heavy, per-tenant | 30+ (Today) | Client 30–60 s only | Consolidate to RPC/projection |
| Notifications/reminders | Scheduled dispatch | Sweep + sequential sends | n/a | Queue + worker, bounded concurrency |
| Waitlist/recovery | Sweep-driven | In confirm-release sweep | n/a | Same worker; lease the sweep |
| Platform control plane | Low volume, aggregates | Read-heavy, AAL2 | Private, short TTL | Exports queued |
| Agent/MCP/SDK | Programmatic | API-key auth; MCP separate process, in-memory limiter | Per-key limits shared store | Heavy tools queued |
| CMS/builder/media | Public read, rare write | Builder tables + signing | Edge + signed-URL cache | Image variants via imgproxy (present) |
| Billing (Stripe parked) | Fail-closed today | — | Plans cached | Webhook inbox + outbox when unparked |
| Realtime | Support queue only (2 channels) | Negligible | n/a | Booking/dashboard poll/refetch — keep |

### Services

| Service | Role | Scaling limit | SPOF |
|---|---|---|---|
| App (1× Node) | SSR + server fns | ~1 core JS; restart drops in-flight | Yes |
| HAProxy | TLS + proxy failover | TCP checks only; single host | Yes |
| OpenResty | Vhosts, static, gzip | No cache/limit/keepalive to app | Yes (Caddy backup) |
| Kong | Supabase API gateway | Single container | Yes |
| PostgREST | REST/RPC → Postgres | Default pool ~10 = first ceiling | Yes |
| GoTrue | Auth | Single container; browser-direct | Yes |
| Realtime | Support channels | Negligible load | Yes (low blast) |
| Storage + imgproxy | Media | Volume not backed up | Yes |
| Postgres | Everything | Stock tuning; single primary | Yes |
| Supavisor | Pooler (unused by app) | — | No (bypassed) |
| Redis | Not configured for QUE | — | n/a |
| Observability | Metrics/logs/alerts | Duplicated stacks; disk | No (but noisy) |

---

## 10. Capacity model (inferred, assumptions stated)

Assumptions per tenant per day: 30 booking-page views, 3 slot checks per
view, 15 bookings created, 10 dashboard loads, 20 reminder/notification
dispatches. Marketing: 5,000 page views/day independent of tenants.
Peak hour = 15% of daily traffic. Query counts from §4 (booking page 10,
slots 1, create 12, dashboard 30, marketing 1). No cache (current state).

| Tenants | DB queries/day | Avg qps | Peak-hour qps | Bookings/day | Verdict |
|---|---|---|---|---|---|
| 50 | ~55k | 0.6 | ~3 | 750 | Trivial; current stack idle |
| 500 | ~450k | 5 | ~25 | 7,500 | Fine after Phase 0 (pool, tuning, caches); dashboard is top cost |
| 5,000 | ~4.4M | 51 | ~230 | 75,000 | Needs Phase 1–2: cache config reads (−60–70% public queries), consolidate dashboard (30→~5), Redis counters, read replica for reporting, partition bookings/notifications |

Write load is never the wall (75k bookings/day = <1 write/s average;
advisory-lock contention is per staff member). Read fan-out and the
PostgREST pool are. With Phase 0 caches, booking-page cost drops from
~10 to ~2 queries and marketing to ~0; with dashboard consolidation the
5,000-tenant peak falls to roughly 60–90 qps — within a tuned single
Postgres + replica. Sharding is not required by these numbers.

---

## 11. Target design and phased roadmap

### Target topology (Phase 2 end-state)

```
  internet ─► HAProxy (TLS, HTTP health checks) ─► OpenResty (proxy_cache, limit_req,
                │                                     upstream keepalive, least_conn)
                │                                       ├─► app instance A :3100 (loopback)
                │                                       └─► app instance B :3101 (loopback)
                │                                             │  in-process TTL caches (config)
                ├─► quebase Kong ─► PostgREST (explicit pool) ─► Postgres primary
                │                                                     ├─► read replica (reporting/dashboard reads)
                │                                                     └─► WAL → off-host object storage (PITR)
                ├─► Redis (rate-limit counters, shared cache, locks) — QUE-owned
                └─► worker process (outbox drain, reminder dispatch, webhook retry;
                      SKIP LOCKED claim + lease + dead-letter)
  backups: daily pg_dump + WAL, off-host, restore rehearsed quarterly
  deploys: build once → start new instance → health-gate → drain old (zero-downtime)
```

### Phase 0 — quick wins (days; no new infrastructure)

Trigger: now. All config/code-local, low risk.

1. **Off-host backups** (highest blast-radius fix): ship daily dump + WAL
   archive to object storage/another host; add physical base backup so WAL
   = real PITR; rehearse restore; fix DR runbook to match reality.
   *Metric:* backup age off-host < 26 h, rehearsal ≤ 90 days old.
2. **Postgres tuning:** `shared_buffers` ~8–16 GB, `effective_cache_size`
   ~32–48 GB, `work_mem` 16–32 MB, `random_page_cost` 1.1 (NVMe),
   `max_connections` sized with pools; explicit `PGRST_DB_POOL` (e.g. 25–40)
   under it. Restart-window change; measure before/after.
3. **In-process TTL caches** per §5 table (plans, GTM/site settings, tenant
   config/nav, signed URLs); wire or delete native/adapter caches.
4. **Edge:** upstream keepalive + HTTP health check on healthz; `limit_req`
   zones (auth/booking/lead/healthz); `proxy_cache` micro-cache honoring
   existing `s-maxage` for marketing + tenant public pages; bind app to
   loopback; point app `SUPABASE_URL` at loopback Kong (kill hairpin) with
   keep-alive agent.
5. **Outbound timeouts everywhere** (default 5–10 s) + generalize breaker;
   SMTP connection pool; parallelize reminder dispatch with bounded
   concurrency (e.g. 10) inside the sweep.
6. **Indexes:** add `(staff_id, scheduled_at)`; drop near-duplicate bookings
   index after `idx_scan` evidence; review polling predicates.
7. **Healthz:** timeout on DB check, add timer/backup/disk freshness to a
   separate deep-health endpoint (not the public one); watchdog or external
   poller that restarts a hung app.
8. Disk hygiene: WAL archive retention vs value (until PITR lands, it is
   3.7 GB of nothing), `.output.prev-*` pruning, duplicated observability
   stack consolidation. Disk 84% is the nearest hard wall.

### Phase 1 — second instance + shared state + durable queue (weeks)

Trigger: sustained peak > ~50% of one core in app CPU, deploy downtime
complaints, or tenant count > ~200 — whichever first. (Zero-downtime deploy
alone may justify it earlier.)

1. Two app instances behind OpenResty `least_conn`; build-once deploy with
   drain; cron routes leased (advisory lock) so exactly one sweep runs.
2. QUE-owned Redis: rate-limit counters (DB fallback fail-closed only),
   shared tenant-config cache, MCP limiter store. Eviction `allkeys-lru`,
   persistence optional (cache/counters are reconstructible; fail-closed
   buckets must not depend on it alone).
3. Durable outbox + worker (§6): booking side effects, reminders, webhook
   delivery/retry (wire or retire the existing machinery), exports, AI
   batch. Dead-letter + admin visibility.
4. Dashboard Today consolidation: single RPC or materialized per-tenant
   projection (30+ queries → ~5); move 14-day slot generation server-side
   into the availability RPC family.
5. Server-side auth throttling at edge/Kong for GoTrue paths.

### Phase 2 — replica, partitioning, CDN (when metrics demand)

Trigger: primary CPU/IO sustained >60%, reporting queries measurably
contending with booking writes, bookings table > ~10M rows, or marketing/
tenant-page traffic dominated by distant geographies.

1. Streaming read replica (same host first for read offload; second host
   when host-loss RTO matters); route reporting/dashboard reads to it with
   replica-lag guard; primary stays authoritative for admission.
2. Partition `bookings`, `notifications`/`notification_log`,
   `booking_lifecycle_events`, `audit_log`, `analytics_events` by month
   (time) — retention becomes partition drop; add tenant key to audit/
   analytics/security tables first.
3. CDN in front of marketing + tenant public pages + media (existing
   `s-maxage` headers become effective); brotli + HTTP/2 at edge.
4. Second host for app+edge (HAProxy pair / DNS failover) when single-host
   blast radius exceeds owner tolerance — decision point, §12.

### Phase 3 — only when metrics demand

Sharding (tenant→shard routing), multi-region, Kubernetes, microservice
extraction. **Not before:** sustained > ~5,000 tenants with Phase 2 in place,
or a single tenant whose load cannot be isolated by rate limits/partitions.
The tenant model (`company_id` everywhere + RLS) is shard-ready in shape;
the cost is operational, and §10 shows a tuned single primary + replica
carries the foreseeable range. Premature sharding/Kubernetes/microservices
would trade today's real risks (backups, SPOF, fan-out) for distributed-
systems risks QUE does not yet have.

### What not to build yet

- Kubernetes / service mesh / microservices: one app, one DB, one host;
  systemd + Docker is the right weight.
- RabbitMQ/Kafka: Postgres outbox + SKIP LOCKED covers job volume for
  years at §10 rates.
- Exclusion-constraint rewrite of admission: advisory-lock RPCs are sound;
  revisit only if write paths multiply outside RPCs.
- Realtime everywhere: polling + staleTime is cheaper and sufficient;
  realtime stays support-only.
- Per-tenant databases/schemas: isolation is already RLS-enforced;
  per-tenant DBs multiply migration/backup cost by tenant count.

---

## 12. Open owner decisions

1. **Off-host backup destination** (object storage provider/account) and
   acceptable RPO/RTO targets — Phase 0 item 1 cannot finish without it.
2. **Second host** timing/cost tolerance: Phase 2 item 4 vs accepting
   single-host blast radius through beta/pilot.
3. **Disk:** 84% used on a host shared with other products — expand volume,
   or move QUE/neighbours apart? Affects every phase.
4. **Redis ownership:** QUE-owned instance (Phase 1) vs shared host Redis
   (isolation vs simplicity).
5. **CDN provider** when Phase 2 triggers (also decides where TLS/edge
   limits live long-term).
6. **Coupon validation oracle** and browser-invoked auth guard: security
   lane fixes, noted here because edge limits (Phase 0) mitigate both.

---

## Appendix: verdict table (2026-12-19)

| Dimension | Verdict | One-line basis |
|---|---|---|
| Scaling / app tier | Partial | Stateless-ish single Node process, ~1 core ceiling, no replicas |
| Load balancer | Partial | HAProxy+OpenResty+Caddy backup; one server per upstream, TCP checks, no keepalive/cache/limits |
| Cache + in-memory | Partial | Assets/client good; HTML/config uncached; two dead cache systems; Redis unconfigured |
| Replication | Absent | No replica; WAL local-only, no base backup → no PITR |
| Backup / RPO-RTO | Partial | Daily verified dump, same disk, no off-host; RPO ~24 h, host loss = total loss |
| Failover / SPOF | Absent | Every tier single-instance, single shared host; restart policies only |
| Queue | Partial | Live 5-min sweep; job_queue empty/unleased, drainers unwired, no outbox |
| Sharding | Absent (not needed) | Tenant model strong; §10 shows no need before ~5k tenants + Phase 2 |
| Partitioning | Absent | 0 partitioned tables; retention gaps on growth tables |
| Circuit breaker | Partial | Real breaker only for OpenRouter; timeouts uneven; integration circuit state cosmetic |
| Rate limiter | Partial | App layer mature but DB-backed counters; edge absent; auth guard bypassable direct-to-GoTrue |
| DB tuning/pooling | Absent | Stock Postgres settings; PostgREST default pool is first ceiling |

---

## 13. Strategic optimization: the DeepSeek philosophy applied to QUE

Added 2026-12-19 at the owner's direction: *"DeepSeek is inspiration,
don't twist it."* This section takes DeepSeek's actual engineering
philosophy — as published in the DeepSeek-V2/V3 technical reports and
their open-source infrastructure releases (FlashMLA, DeepEP, DeepGEMM,
DualPipe/EPLB, 3FS) — and maps each principle faithfully onto QUE's
constraints. It does not borrow their vocabulary for decoration; every
mapping below names the DeepSeek mechanism, the QUE mechanism it implies,
the expected gain (labelled estimate), the risk/guardrail, and the phase.

### 13.1 What DeepSeek actually did

DeepSeek's constraint was hardware: export-restricted H800 GPUs with
cut-down interconnect bandwidth, and a budget far below frontier labs.
Their response was never "buy more." It was, in order:

1. **Attack the memory bottleneck, not the compute.** MLA (Multi-head
   Latent Attention) compresses each token's keys/values into one small
   latent vector (512 + 64 values) from which every head reconstructs
   what it needs on the fly. Result in V2: **93.3% smaller KV cache,
   5.76× generation throughput** — from storing a compressed
   representation instead of the full state.
2. **Sparsity: capacity is not compute.** DeepSeekMoE holds 671B
   parameters but activates only ~37B per token (8 of 256 routed experts
   + 1 shared). You pay for what fires, not for what exists.
3. **Mixed precision with discipline.** FP8 for the bulk of the math,
   fine-grained per-tile/per-block scaling to handle outliers, and
   high-precision accumulation exactly where error would compound.
   Cheap representation everywhere it is safe; precision only where it
   is load-bearing.
4. **Overlap everything.** DualPipe interleaves computation and
   communication from both ends of the pipeline so the interconnect —
   their scarcest resource — is never waited on idle. Near-zero
   communication overhead at a ~1:1 compute-to-communication ratio.
5. **Balance by bias, not by penalty.** Auxiliary-loss-free load
   balancing nudges a per-expert routing bias up or down based on
   observed load. No loss term distorting the objective; the system
   steers itself with a cheap feedback signal.
6. **Predict ahead, verify cheaply.** Multi-Token Prediction trains the
   model to draft future tokens; speculative decoding verifies drafts
   in one pass. Work is done before it is asked for, and checked
   cheaply when it is.
7. **Disaggregate phases with different shapes.** Prefill and decode
   run on separate clusters with different parallelism (EP32 vs EP144)
   because they are different workloads pretending to be one.
8. **Redundancy where it is hot.** EPLB replicates the hottest experts
   (32 redundant experts per deployment unit) and rebalances placement
   from measured load, so no single GPU waits on a popular expert.
9. **Go below the framework.** DeepEP (communication), DeepGEMM (~300
   lines of core logic outperforming expert-tuned kernels), FlashMLA,
   3FS (a filesystem built to saturate SSD + RDMA bandwidth): when the
   generic layer wastes the scarce resource, they write the layer.
10. **One governing metric.** Cost per token. Every design choice is
    priced against it, and the constraint (interconnect, memory
    bandwidth) is treated as a design input, not an obstacle.

The philosophy in one sentence: **find the resource that is actually
scarce, redesign the representation so you need orders of magnitude
less of it, keep the scarce resource busy by overlapping, and price
every decision against cost per unit of work.**

### 13.2 QUE's scarce resources (measured, §2–§10)

QUE is not GPU-bound; its scarcities are different but just as concrete:

- **Database round trips.** Booking page 9–10 uncached queries, tenant
  home 15–18, dashboard Today 30+. PostgREST pool ~10 connections,
  shared with browsers, is the first ceiling.
- **One Node process** (~1 core) on **one host** (62 GiB RAM, disk 84%),
  shared with neighbour products.
- **Money and development budget.** No cloud budget to speak of; every
  managed service is a recurring cost and an operational dependency.
- **But:** the entire production database is **26 MB**. The host has
  62 GiB of RAM. QUE's whole working set fits in memory roughly
  **2,400 times over**. That asymmetry — tiny data, huge RAM, scarce
  round trips — is QUE's version of DeepSeek's H800 interconnect, and
  the design should be built around it.

Owner decisions already recorded: **off-host backup and another server
for load balancing are later, post-MVP** (§12 items 1–2 are superseded
by this decision; revisit at MVP launch / first paying tenants).
Everything below respects that: same-host second instance stays
Phase 1; nothing here requires a second server.

### 13.3 The mappings

#### 1. Data hoarding: the in-memory read model (MLA's lesson, inverted)

- **DeepSeek principle:** the KV cache was the bottleneck, so they
  redesigned what is stored. The general form: *the representation is
  the optimization.*
- **QUE mechanism:** invert the usual SaaS shape. The database becomes
  the durability and WAL layer — the system of record — but **not the
  read path**. On boot, the app loads the tenant working set into
  memory as version-stamped snapshots: company config, branches,
  services, staff + schedules, plans, site settings, and a rolling
  window of bookings (e.g. −7/+60 days). Reads serve from memory.
  Writes go to Postgres first (durability), then update the in-memory
  snapshot and bump its version (write-through). Every snapshot carries
  a monotonic version per tenant; any read can state which version it
  saw. Rebuild-on-boot is a full reload (26 MB today; even 100× data
  is a seconds-scale load). Multi-instance coherence in Phase 1:
  version checks + Redis pub/sub invalidation, or short-TTL revalidation
  per tenant — never distributed locking on the read path.
- **What stays DB-authoritative, non-negotiable:** booking admission
  (the slot-conflict decision), auth/session validation, payments and
  ledger writes, anything where two writers must not both win. Memory
  proposes; the database disposes. Availability *display* can be
  memory-served; availability *commit* is a DB transaction.
- **Expected gain (estimate):** booking page 9–10 queries → 0–1;
  tenant home 15–18 → 0–1; dashboard Today 30+ → 0–2. PostgREST pool
  pressure collapses; read latency becomes in-process (microseconds to
  low milliseconds) instead of network + SQL + RLS evaluation per query.
- **Risk/guardrail:** stale reads. Guarded by version stamps, write-
  through ordering (DB commit → memory update → response), and a
  periodic reconciliation sweep comparing snapshot versions/checksums
  against the DB, alerting on drift. A snapshot that cannot prove
  freshness degrades to DB reads for that tenant, never to wrong data.
- **Phase:** 0 (single instance, config/plans/services/staff first),
  1 (bookings window + multi-instance coherence).

#### 2. The tenant latent (MLA analog proper)

- **DeepSeek principle:** store the compressed latent; reconstruct the
  full state on demand. 576 values per token instead of ~2M.
- **QUE mechanism:** define a compact per-tenant latent from which the
  hot views are reconstructed:
  - **Availability bitsets:** per staff-day, 96 quarter-hour slots =
    12 bytes. A 10-staff tenant's full year of availability is
    ~44 KB. Slot search becomes bit operations over a few cache lines,
    not SQL over booking rows.
  - **Dashboard aggregate latents:** per tenant-day counters (booked,
    confirmed, pending, cancelled, revenue-intent, capacity) maintained
    incrementally on each booking event; Today view reconstructs from
    ~30 counters, not 30+ queries.
  - **Config latent:** services/staff/prices as flat typed arrays, not
    JSONB documents re-parsed per request.
  Set a **bytes-per-request budget** per surface (booking page,
  dashboard, tenant home) the way DeepSeek budgets KV bytes per token,
  and measure it.
- **Expected gain (estimate):** availability computation from an RPC
  round trip to in-process bit ops; dashboard payload and CPU down by
  an order of magnitude; memory footprint per tenant in kilobytes, so
  5,000 tenants' latents fit in a few hundred MB worst case.
- **Risk/guardrail:** latent/DB divergence. Latents are derived state,
  always rebuildable from the DB; rebuild + checksum verification is a
  tested code path, not an emergency script.
- **Phase:** 0–1 (bitsets + counters), budget enforced from Phase 0.

#### 3. Sparsity: activate only what fires (MoE analog)

- **DeepSeek principle:** 671B total, 37B active. Capacity is cheap;
  activation is what costs.
- **QUE mechanism:** shared core (booking, calendar, customers — the
  "shared expert" every tenant uses) plus routed vertical/feature
  modules (CMS/page builder, agent/MCP, platform control plane,
  reporting) that load, initialize, and consume resources **only for
  tenants who have them enabled and only on routes that use them**.
  Lazy-load route modules; do not hydrate a tenant's CMS/agent/reporting
  state into memory because they booked a haircut. Per-tenant memory
  and per-request CPU scale with enabled features, not with the whole
  product surface. This also formalizes the owner's staging rule:
  backend-ahead-of-frontend modules exist, but they cost nothing until
  routed to.
- **Expected gain (estimate):** smaller resident set, faster boot and
  rebuild, fewer cache evictions of hot booking data by cold modules.
- **Risk/guardrail:** routing bugs exposing disabled features — the
  lifecycle gate and permissions already enforce this server-side;
  sparsity must never become the security boundary.
- **Phase:** 0 (lazy routes), 1 (per-tenant feature-scoped snapshots).

#### 4. Mixed precision: right-size every representation (FP8 analog)

- **DeepSeek principle:** FP8 bulk, fine-grained scaling, FP32
  accumulation where error compounds.
- **QUE mechanism:** audit hot-path types the way they audited number
  formats. Times as integer minutes since midnight (or epoch minutes),
  money as integer cents, durations as small ints, status as small
  enums, tenant/staff/service references as compact integer ids on hot
  paths instead of UUID text, no JSONB on anything read per-request.
  Partial and covering indexes sized to the actual query, not the
  table. **High precision retained exactly where load-bearing:** money
  arithmetic, identity, timestamps of record, audit trail — the FP32
  accumulation points.
- **Expected gain (estimate):** smaller rows → more of the working set
  in Postgres shared buffers and CPU cache; smaller payloads → less
  serialization CPU in the single Node process; index scans touching
  fewer pages.
- **Risk/guardrail:** type migrations are schema changes — batched,
  rehearsed, and only where measurement shows the column is hot. Never
  lossy-convert anything financial or evidentiary.
- **Phase:** 0 (new code + payload trimming), 1–2 (column migrations
  where justified).

#### 5. Overlap: never wait idle on the scarce resource (DualPipe analog)

- **DeepSeek principle:** compute and communication proceed
  simultaneously; the interconnect is never the reason a GPU idles.
- **QUE mechanism:** the scarce resource is round trips and the single
  core. (a) Independent fetches in a request run concurrently, never
  sequentially awaited — the audit's sequential chains (create booking
  10–15 sequential steps) are pipeline bubbles. (b) Stream SSR: shell
  and static regions flush while data regions resolve. (c) Prefetch
  the next likely screen's latent while the user reads the current
  one. (d) Reminder/notification dispatch as dual-lane: lane A sends
  while lane B prepares the next batch, bounded-parallel instead of
  today's sequential sweep. (e) Cache warming overlaps with boot
  instead of blocking first requests.
- **Expected gain (estimate):** create-booking and dashboard latency
  down by the sum of the sequential waits removed; reminder sweep
  wall-clock down roughly by the parallelism factor, bounded by
  provider rate limits.
- **Risk/guardrail:** unbounded parallelism stampedes the ~10-connection
  pool. Overlap is budgeted per lane (§13.3.8); concurrency limits are
  part of the design, not an afterthought.
- **Phase:** 0.

#### 6. Balance by bias, not by penalty (auxiliary-loss-free analog)

- **DeepSeek principle:** steer load with a cheap feedback bias; never
  distort the main objective to achieve balance.
- **QUE mechanism:** apply bias nudges where QUE currently would reach
  for hard rules: staff assignment (bias toward less-loaded staff
  without overriding customer choice), waitlist offers (bias by wait
  time and fill probability, not rigid FIFO that leaves slots empty),
  request load-shedding (bias admission probability by lane priority
  under pressure instead of hard 429 cliffs), cache eviction (bias
  retention toward tenants with measured traffic). Each bias is a
  small, observable, tunable number with a feedback loop — the EPLB
  pattern of rebalancing from measured load.
- **Expected gain (estimate):** fuller calendars (the product promise)
  and smoother degradation, without correctness rules being bent.
- **Risk/guardrail:** bias must never override consent, fairness
  commitments, or paid entitlements; every bias decision is logged and
  explainable ("offered to X because wait-time bias"), or it does not
  ship.
- **Phase:** 1 (waitlist/staff), 0 (load-shed bias at the edge).

#### 7. Speculation: draft ahead, verify cheaply (MTP analog)

- **DeepSeek principle:** predict future tokens during training;
  speculative decoding drafts cheaply and verifies in one pass.
- **QUE mechanism:** precompute what tomorrow will ask for, during
  tonight's idle cycles: tomorrow's dashboard aggregates, likely slot
  grids for the next 14 days per tenant, reminder payloads rendered
  ahead of send time, marketing/tenant pages pre-rendered on config
  change rather than on first visitor. Verification is a version check:
  if the tenant snapshot version hasn't moved, the draft is served;
  if it has, recompute only the delta. Idle CPU on a 62 GiB host is
  free; peak-hour round trips are not.
- **Expected gain (estimate):** morning dashboard and first-visitor
  latency approach static-file speed; peak load flattened into idle
  windows.
- **Risk/guardrail:** speculative work is always droppable — lowest
  priority lane, cancelled under load, never allowed to delay a real
  booking. Stale drafts are detected by version, never served blind.
- **Phase:** 1 (needs the snapshot/version machinery from §13.3.1).

#### 8. Disaggregate the lanes (prefill/decode analog)

- **DeepSeek principle:** prefill and decode are different workloads;
  they get different clusters and different parallelism.
- **QUE mechanism:** three lanes with separate concurrency and pool
  budgets, even on one host: **public read lane** (booking pages,
  marketing, tenant sites — cacheable, high volume, sheddable),
  **booking write lane** (admission, confirm/decline, payments —
  low volume, never shedded, reserved pool connections), **background
  lane** (reminders, sweeps, speculation, exports — bounded, pausable).
  A marketing traffic spike or a reminder storm must be physically
  unable to starve booking admission of connections or CPU. This is
  bulkheading with DeepSeek's reasoning: different shapes, different
  budgets.
- **Expected gain (estimate):** tail latency of the write lane becomes
  independent of read/background load; capacity planning per lane
  instead of one blended average.
- **Risk/guardrail:** lane budgets are enforced (semaphores, pool
  partitions), not advisory; misclassification of a route is a review
  checklist item.
- **Phase:** 0 (budgets in-process), 1 (separate worker process for
  background lane).

#### 9. Redundancy where it is hot (EPLB analog)

- **DeepSeek principle:** replicate hot experts; rebalance placement
  from measured load so popularity never creates a queue.
- **QUE mechanism:** when the second same-host instance lands
  (Phase 1), hot tenant snapshots are replicated to both instances
  (they are kilobytes — replication is nearly free), cold tenants live
  on one. Hot-slot contention (many customers chasing one Saturday
  slot) is handled by the admission design in §13.3.11, not by hoping.
  Placement/rebalancing decisions come from measured per-tenant
  traffic, reviewed like EPLB's load statistics.
- **Expected gain (estimate):** no single instance becomes the hot
  tenant's bottleneck; instance loss degrades to cache-miss, not outage,
  for replicated tenants.
- **Risk/guardrail:** replication is of derived snapshots only; the DB
  remains the single writer of record, so there is no split-brain
  write problem to solve.
- **Phase:** 1. (Second *server* remains post-MVP per owner decision;
  this is same-host redundancy.)

#### 10. Go below the framework where it wastes the scarce resource

- **DeepSeek principle:** DeepEP/DeepGEMM/FlashMLA/3FS — when the
  generic layer burns the bottleneck resource, write the layer
  (DeepGEMM's core is ~300 lines).
- **QUE mechanism, in order of waste:** (a) server-side data access
  goes direct to Postgres over loopback with prepared statements
  instead of hairpinning through the public hostname → Kong →
  PostgREST for every query; PostgREST remains for browser/RLS paths
  where it earns its keep. (b) One-RPC round trips for composite reads
  that remain DB-bound — the slots RPC (1 query, best in audit) is the
  template. (c) OpenResty edge logic for what the edge does cheapest:
  proxy cache, limit_req, tenant-host routing, static tenant pages.
  (d) Compact payloads on hot paths (latent-derived, §13.3.2) instead
  of ORM-shaped JSON. Each bypass is small, owned, and measured —
  300-line kernels, not a rewrite.
- **Expected gain (estimate):** removes per-query HTTP/Kong/PostgREST
  overhead from the server path; pool ceiling rises because server
  traffic stops competing with browsers for the same ~10 connections.
- **Risk/guardrail:** bypassing PostgREST bypasses its RLS enforcement
  on that path — direct-PG code must carry explicit tenant scoping and
  is held to the WS12 rule (authorization inside the protected
  boundary). Any path that cannot prove tenant isolation stays on
  PostgREST.
- **Phase:** 0 (loopback + prepared statements), 1 (RPC consolidation).

#### 11. Race conditions: serialize the decision, not the system

- **DeepSeek principle:** correctness under massive parallelism comes
  from designing the synchronization, not from locking everything —
  deterministic reduction order, exactness gates.
- **QUE mechanism:** the only truly contended decision is slot
  admission. Design: (a) **single-writer actor per tenant** in-process
  serializes booking mutations for that tenant (a promise chain /
  mailbox — no locks, no contention between tenants); (b) admission
  itself is a DB transaction with a uniqueness/exclusion constraint as
  the final arbiter — the actor makes conflicts rare, the constraint
  makes double-booking impossible; (c) **CAS versions** on booking
  state transitions (confirm/decline/cancel carry expected version;
  stale actors fail loudly, never overwrite); (d) **idempotency keys**
  on every mutating API so retries are free; (e) advisory locks only
  for cross-instance coordination in Phase 1, scoped per tenant, held
  for milliseconds. Proof sketch: two concurrent admissions for one
  slot either serialize in the tenant actor (second sees the first's
  committed state) or race to the DB constraint (exactly one commits);
  there is no interleaving in which both commit, and no path that
  confirms a booking whose version has moved.
- **Expected gain (estimate):** double-booking eliminated by
  construction rather than by testing; contention cost paid only by
  the contended tenant, never globally.
- **Risk/guardrail:** actor mailbox must be bounded with backpressure
  (§13.3.12); a wedged tenant actor must be detectable and restartable
  without affecting other tenants.
- **Phase:** 0 (actor + CAS + idempotency audit), 1 (cross-instance).

#### 12. Throughput: batch, coalesce, backpressure

- **DeepSeek principle:** batch size is throughput — EP exists to make
  batches large enough for the hardware; communication is coalesced
  and overlapped.
- **QUE mechanism:** group-commit booking-adjacent writes where
  semantics allow (audit/telemetry/notification rows batched per
  tick); coalesce notifications per tenant-window instead of one send
  per event; multiplex DB access through the prepared-statement pool
  (§13.3.10); explicit backpressure everywhere a queue exists — bounded
  queues, shed-speculation-first, then shed-reads, never shed writes.
  Rate-limit counters move in-memory (Phase 0) / Redis (Phase 1) so
  limiting stops writing to the primary DB it protects.
- **Expected gain (estimate):** write amplification and per-event
  overhead down; the primary DB's write load becomes proportional to
  bookings, not to bookkeeping about bookings.
- **Risk/guardrail:** batching never delays anything a customer is
  waiting on; group-commit windows are milliseconds and stated per
  table; audit records are batched, never dropped.
- **Phase:** 0–1.

#### 13. Governing metrics: cost per booking (cost-per-token analog)

- **DeepSeek principle:** one metric prices every decision; identify
  the roofline — the actual bottleneck — before optimizing anything.
- **QUE mechanism:** adopt and instrument, per surface: **queries per
  request, bytes per request, p95 latency budget, and cost per
  booking** (host cost ÷ attended bookings). Every optimization PR
  states which metric it moves and by how much, measured before/after
  — the exactness-gate discipline. Roofline check before each phase:
  is the binding constraint round trips, pool size, single-core CPU,
  disk, or provider rate limits? Optimize that one; the rest is
  decoration. This is also the trigger discipline for Phase 2 and for
  revisiting the post-MVP items: second server and off-host backup
  return to the table when measured metrics — not anxiety — say so,
  with MVP launch as the scheduled review point.
- **Expected gain:** prevents the classic failure of optimizing what
  is visible instead of what is binding; makes "insane optimization"
  auditable instead of vibes.
- **Risk/guardrail:** metrics must come from production telemetry, not
  fixtures; a metric that cannot be measured does not gate anything.
- **Phase:** 0, continuous.

### 13.4 What this philosophy forbids for QUE

Faithfulness cuts both ways. DeepSeek's approach also says no:

- **No buying the bottleneck away** before redesigning the
  representation — no bigger host, no managed Redis/Kafka/Elasticsearch
  bill, while 26 MB of data is being re-queried 30 times per page.
- **No generic scale-out theatre:** Kubernetes, microservices,
  sharding, per-tenant databases — §11's deferrals stand, now with a
  stronger reason: they spend the scarce budget on coordination QUE
  does not need at 2,400× memory headroom.
- **No precision where it doesn't compound, no approximation where it
  does:** availability display may be seconds-stale; admission,
  money, and audit may not be approximate at all.
- **No framework loyalty:** if PostgREST/ORM/queue-library overhead is
  the measured bottleneck on a path, that path gets a small owned
  layer — and if it isn't, the framework stays.
- **No optimization without the metric:** unmeasured "performance
  work" is how dead caches and unwired queues (§5–§6) happened.
  Wire it, measure it, or remove it.

### 13.5 Revised phase summary (supersedes §11 ordering where they differ)

- **Phase 0 (days, no new infra):** in-memory read model for
  config/plans/services/staff; availability bitsets; lane budgets;
  overlap fixes (parallel fetches, streaming, dual-lane reminders);
  loopback direct-PG prepared statements; edge cache/limits/keepalive;
  Postgres + PostgREST pool tuning; tenant-actor + CAS + idempotency
  audit; metrics instrumentation (queries/bytes/p95 per surface);
  disk hygiene.
- **Phase 1 (weeks, same host):** bookings-window snapshots +
  coherence; second app instance with hot-tenant snapshot replication;
  QUE-owned Redis (rate-limit counters, invalidation pub/sub);
  durable outbox + background-lane worker; speculation jobs;
  dashboard latent consolidation; bias-based waitlist/staff balancing.
- **Phase 2 (metric-triggered):** read replica, partitioning +
  retention, CDN.
- **Post-MVP (owner decision 2026-12-19):** off-host backup + PITR,
  second server for load balancing/failover. Risks accepted until
  then, stated plainly in issue #93: same-disk backups, RPO ~24 h,
  single-host blast radius. Review trigger: MVP launch / first paying
  tenants, or earlier if §13.3.13 metrics demand it.

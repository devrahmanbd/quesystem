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

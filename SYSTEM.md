# SYSTEM.md — Self-Hosted Architecture Plan

Target: run Que fully on your own infrastructure. No Lovable Cloud, no
Cloudflare Workers, no managed Supabase. All open-source, all reproducible
from `scripts/ops/install-ops-stack.sh`.

---

## 1. Goals

- **Zero vendor lock-in.** Every runtime component runs on Linux boxes we own.
- **Reproducible.** One installer script per host role; state in Postgres + object storage.
- **Horizontally scalable app tier.** Stateless Node containers behind OpenResty.
- **Observability first.** Metrics, logs, traces, alerts included in the base install.
- **Automatic TLS.** On-demand ACME via OpenResty + `lua-resty-auto-ssl` (wildcard + custom domains).
- **Async jobs off the request path.** Redis for cache/locks, RabbitMQ for durable jobs.

---

## 2. Component Map

```text
                              ┌──────────────────────────┐
     Internet ── DNS/Anycast ─│  OpenResty (443/80)      │  on-demand ACME
                              │  - TLS termination        │  (lua-resty-auto-ssl)
                              │  - Rate limits, WAF, CSP  │  Redis-backed cert store
                              │  - Routes by Host header  │
                              └────────────┬─────────────┘
                    ┌──────────────────────┼─────────────────────────┐
                    ▼                      ▼                         ▼
        app.<domain>            supabase.<domain>          grafana|prom|sentry.<domain>
        Node app (TanStack)     Kong → Supabase stack      Observability stack
        (2..N replicas)         (loopback-bound)           (loopback-bound)
                    │
     ┌──────────────┼──────────────┬─────────────────┐
     ▼              ▼              ▼                 ▼
   Postgres      Redis         RabbitMQ         Object storage
   (Supabase)    cache/locks   durable jobs     (MinIO or S3-compat)
                 sessions      webhooks         media + backups
                 rate limits   reminders
                               calendar sync
```

---

## 3. Host Roles

| Role | Services | Sizing (start) |
|---|---|---|
| **edge** | OpenResty, `lua-resty-auto-ssl`, fail2ban | 2 vCPU / 2 GB |
| **app** | Node runtime (systemd or Docker), 2+ replicas | 4 vCPU / 8 GB |
| **data** | Postgres 15 (Supabase), PgBouncer/Supavisor, MinIO | 8 vCPU / 32 GB / NVMe |
| **queue** | Redis, RabbitMQ | 2 vCPU / 4 GB |
| **obs** | Prometheus, Loki, Grafana, Sentry (self-hosted), Alertmanager | 4 vCPU / 16 GB |

Small deploy: collapse `queue` + `obs` onto one box; keep `data` isolated.

---

## 4. Runtime Changes vs Current Repo

The app already builds as a plain Node SSR bundle (`.output/server/index.mjs`).
Cloudflare-specific bits to remove/ignore for self-host:

1. **Drop Workers-only assumptions.** No `nodejs_compat` gating; use full Node built-ins freely on the app tier.
2. **Runtime container.** `Dockerfile` runtime stage stays `oven/bun:alpine` — swap to `node:20-alpine` if you want pure Node. Both work.
3. **Session/cache store.** Move rate-limit + short-lived state from Postgres to Redis (`ioredis`) with Postgres fallback.
4. **Background jobs.** Replace `pg_cron`-only paths with RabbitMQ consumers for: reminders, webhook fan-out, calendar sync, workflow runs, notification email. Keep `pg_cron` as a scheduler that enqueues.
5. **Object storage.** Point `media` bucket + backups at MinIO via the S3-compatible endpoint (already supported by `scripts/backup/backup-sync.sh`).
6. **Error reporting.** `src/lib/sentry-init.ts` already reads `SENTRY_DSN` — point it at self-hosted Sentry.
7. **Metrics.** `/api/public/metrics` scraped by Prometheus (already wired).

---

## 5. OpenResty + On-Demand ACME

Replace the current nginx vhost setup with OpenResty so we get Lua and on-demand cert issuance for tenant custom domains.

```nginx
# /usr/local/openresty/nginx/conf/nginx.conf (excerpt)
lua_shared_dict auto_ssl 20m;
lua_shared_dict auto_ssl_settings 64k;

init_by_lua_block {
  auto_ssl = (require "resty.auto-ssl").new({
    storage_adapter = "resty.auto-ssl.storage_adapters.redis",
    redis = { host = "127.0.0.1", port = 6379, db = 1 },
    allow_domain = function(domain)
      -- Query the app to confirm domain is a verified tenant
      local http = require "resty.http"
      local res = http.new():request_uri(
        "http://127.0.0.1:3000/api/public/domain-allowed?host=" .. domain,
        { method = "GET" })
      return res and res.status == 200
    end,
  })
  auto_ssl:init()
}

server {
  listen 443 ssl;
  ssl_certificate_by_lua_block { auto_ssl:ssl_certificate() }
  ssl_certificate     /etc/ssl/resty-auto-ssl-fallback.crt;
  ssl_certificate_key /etc/ssl/resty-auto-ssl-fallback.key;

  # Rate limits, security headers, WAF rules (ModSecurity or naxsi optional)
  include snippets/security-headers.conf;
  limit_req zone=public burst=120 nodelay;

  location / {
    proxy_pass http://app_upstream;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}

upstream app_upstream {
  least_conn;
  server 10.0.0.11:3000 max_fails=2 fail_timeout=5s;
  server 10.0.0.12:3000 max_fails=2 fail_timeout=5s;
  keepalive 64;
}
```

**Add** `GET /api/public/domain-allowed?host=` — returns 200 if `host` matches
a verified row in `custom_domains` or a `<slug>.<WILDCARD_BASE_DOMAIN>`, else 404.
Prevents random domains from triggering ACME rate limits.

---

## 6. Redis Usage

Single-node Redis 7 with AOF persistence. Namespaces:

| DB | Purpose |
|---|---|
| 0 | App cache (settings, plan matrix, tenant theme JSON) |
| 1 | `lua-resty-auto-ssl` cert storage |
| 2 | Rate-limit counters (replace `public.rate_limits` hot path) |
| 3 | Session/short-lived tokens (magic link nonces, CSRF) |
| 4 | BullMQ / job coordination locks |

Client: `ioredis`, wrapped in `src/lib/redis.server.ts` with a `MEMORY` fallback for local dev.

---

## 7. RabbitMQ Job Bus

Exchanges (topic):

- `que.notifications` → routing keys `email.*`, `sms.*`, `push.*`
- `que.webhooks` → `outbound.*`
- `que.calendar` → `sync.google`, `sync.msft`, `sync.caldav`
- `que.workflows` → `run.*`
- `que.system` → `deploy.*`, `backup.*`

Producers: server functions publish; never do fan-out inline.
Consumers: separate Node workers (`scripts/workers/*.ts`), one systemd unit each, scaled by count.

Delivery: `publisher confirms` + `manual ack` + DLX (`que.dlx`) with a poison queue viewer in `/admin/queues`.

`pg_cron` schedules trigger endpoints that just publish messages — no heavy work in the DB.

---

## 8. Data Tier

- **Postgres 15** via Supabase's OSS stack (Kong, GoTrue, PostgREST, Realtime, Storage), all bound to `127.0.0.1`, fronted by OpenResty at `supabase.<domain>`.
- **Supavisor** transaction-mode pooler for the app; session mode for migrations.
- **WAL archiving** to MinIO via `wal-g`; base backup nightly, WAL every 5 min → PITR window 7d.
- **Logical replica** (optional) for analytics reads to keep OLAP off primary.

---

## 9. Object Storage

- **MinIO** in distributed mode (or single-node to start) exposing an S3 API.
- Buckets: `media` (private, signed URLs via Supabase Storage), `backups` (versioned + object lock), `wal` (wal-g archives).
- Lifecycle rules: `backups` → move to cold tier after 30d, expire after 365d.

---

## 10. Observability

| Layer | Tool | Notes |
|---|---|---|
| Metrics | Prometheus | Scrapes `/api/public/metrics`, node_exporter, postgres_exporter, redis_exporter, rabbitmq_exporter, nginx-vts |
| Dashboards | Grafana | Provisioned from `ops/grafana/` (already in repo) |
| Alerts | Alertmanager | Routes to email + webhook (Slack/Discord) |
| Logs | Loki + Promtail | Container + OpenResty + Postgres logs, 30d retention |
| Errors | Sentry (self-hosted) | `getsentry/self-hosted`, min 16 GB — put on `obs` box or a dedicated one |
| Traces | (optional) Tempo | Wire OpenTelemetry SDK from Node later |

---

## 11. Deploy Flow (unchanged UX)

Super Admin `/admin/system` UI keeps working — only the worker changes:

1. UI enqueues row in `system_updates`.
2. `scripts/deploy/deploy-worker.sh` on each **app** host claims the job.
3. `scripts/deploy/update.sh <tag>`: pull release tarball → `bun install` → run migrations (once, leader-elected via Redis lock) → build → warm health check → symlink swap → `systemctl reload`.
4. Post-swap `/healthz` gate, auto-rollback on failure.
5. OpenResty needs no reload; upstream health checks drain failing replicas.

---

## 12. Security Baseline

- All service ports bound to `127.0.0.1` or private VLAN; only 80/443 public.
- `ufw` default deny; explicit allow for SSH (key-only, non-standard port) + 80/443.
- CSP with per-request nonce (already implemented in `src/start.ts`).
- WAF: ModSecurity + OWASP CRS on OpenResty (opt-in via env).
- fail2ban jails for SSH + repeated 401/429 on `/auth`.
- Secrets: `.env` files `chmod 600`; consider `sops`+`age` for repo-tracked encrypted config.
- Rotate: Postgres password, JWT secret, service-role key, Grafana admin, RabbitMQ admin quarterly.

---

## 13. Migration Path from Current Repo

Phased so the app keeps running:

1. **Phase A — Infra parity.** Stand up new `data`, `queue`, `obs` boxes. Restore latest backup into new Postgres. Point a staging OpenResty at it. Verify with `scripts/ops/smoke.sh`.
2. **Phase B — Redis + RabbitMQ.** Add `src/lib/redis.server.ts` and `src/lib/queue.server.ts`. Move rate limiter and one job type (reminders) behind them with a feature flag `USE_QUEUE=true`. Ship, watch metrics.
3. **Phase C — Cut over remaining jobs.** Webhooks, calendar sync, workflows, notifications. Delete inline fan-out from server functions once queues are green.
4. **Phase D — OpenResty on-demand ACME.** Replace nginx with OpenResty on the edge box. Migrate tenant custom domains — first verified ones, then wildcard.
5. **Phase E — Sentry self-host + MinIO.** Flip `SENTRY_DSN` and `S3_ENDPOINT`. Re-run backups end-to-end.
6. **Phase F — DNS cutover.** Lower TTL 24h prior. Switch A/AAAA to new edge. Keep old stack warm for 72h rollback.

---

## 14. Environment Additions

Append to `.env.example`:

```bash
# Redis
REDIS_URL=redis://127.0.0.1:6379
REDIS_TLS=false

# RabbitMQ
AMQP_URL=amqp://que:CHANGEME@127.0.0.1:5672/que
QUEUE_PREFETCH=16

# MinIO / S3
S3_ENDPOINT=https://s3.internal
S3_REGION=us-east-1
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_BUCKET_MEDIA=media
S3_BUCKET_BACKUPS=backups

# OpenResty on-demand ACME
ACME_CONTACT_EMAIL=admin@example.com
WILDCARD_BASE_DOMAIN=example.com

# Sentry (self-hosted)
SENTRY_DSN=https://<key>@sentry.example.com/1

# Feature flags
USE_QUEUE=true
USE_REDIS_RATELIMIT=true
```

---

## 15. Acceptance Criteria

- [ ] `scripts/ops/install-ops-stack.sh` provisions a fresh Ubuntu 24.04 host end-to-end.
- [ ] `curl https://app.<domain>/api/public/healthz` returns 200 within 3s.
- [ ] New tenant custom domain issues a cert within 60s of DNS pointing.
- [ ] Killing any single app replica causes zero user-visible errors.
- [ ] A reminder scheduled via UI is delivered by a RabbitMQ consumer, not the request thread.
- [ ] Prometheus alert fires within 2 min of `/healthz` failing.
- [ ] `scripts/backup/restore.sh` on a clean box reproduces the DB from MinIO.
- [ ] No traffic to `cloudflare.com`, `lovable.dev`, or `supabase.co` from any host (verified via `tcpdump`).

---

## 16. Open Decisions

1. **Node vs Bun runtime** on app tier — Bun is faster cold-start; Node has broader observability tooling. Default: **Node 20** for prod, keep Bun for build.
2. **BullMQ vs raw amqplib** — BullMQ (Redis) is simpler but couples jobs to Redis; RabbitMQ gives true durable topic routing. Default: **RabbitMQ** for cross-service events, **BullMQ** only for short-lived per-user jobs if needed.
3. **Sentry hardware** — self-hosted Sentry needs 16 GB minimum. If constrained, use **GlitchTip** (Sentry-API-compatible, 2 GB) as a drop-in.
4. **WAF** — ModSecurity+CRS out of the box, or start with just rate limits + fail2ban and add WAF after first pen test.

---

Once you approve this plan I'll start Phase A: add `src/lib/redis.server.ts`,
`src/lib/queue.server.ts`, the `/api/public/domain-allowed` endpoint, and an
`scripts/ops/install-openresty.sh` that stands up on-demand ACME.

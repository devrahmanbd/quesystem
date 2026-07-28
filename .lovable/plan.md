# QUE — Self-Hosted, Zero-Vendor-Lock SaaS Plan (100k+ traffic)

### v2 — adds on-demand TLS for tenant custom domains via OpenResty + lua-resty-acme

Goal: run QUE end-to-end on infrastructure you own. No Lovable Cloud, no Cloudflare Workers, no Supabase.com, no Sentry SaaS, no Vercel. Everything swappable behind open protocols (Postgres, S3, SMTP, OIDC, AMQP, Redis, ACME, OTLP).

---

## 1. Target architecture

```text
                Users (apex, www, tenant.que.app, customer-domain.com)
                                     │
                          [ Anycast DNS — PowerDNS ]
                                     │
                    ┌────────── OpenResty edge tier ──────────┐
                    │  * HTTP/2 + HTTP/3                       │
                    │  * lua-resty-acme  ← on-demand TLS       │
                    │  * shared-dict cert cache + Redis        │
                    │  * WAF (modsecurity), rate-limit         │
                    │  * Varnish-style micro-cache             │
                    └───────────────────┬──────────────────────┘
                                        │
                     ┌──────────────────┼──────────────────┐
                     │                  │                  │
              [ Node app tier ]  [ Static CDN ]   [ WebSocket tier ]
                     │                                     │
                     └──── Redis (cache, sessions, RL, cert cache) ───┘
                                        │
                            [ RabbitMQ — jobs, webhooks, ACME retries ]
                                        │
                     ┌──────────────────┼──────────────────┐
              [ Worker pool ]   [ Cron scheduler ]   [ Domain-verifier worker ]
                     │                  │                     │
                     └────── PgBouncer ─┴──── Postgres (Patroni HA) ──┐
                                                     │                │
                                          [ MinIO (S3) cluster ]      │
                                                     │                │
                                    Backups → off-site S3 / rclone
```

Observability: Prometheus + Alertmanager + Loki + Promtail + Tempo + Grafana + GlitchTip (Sentry-API compatible)/sentry both compatible

Auth: self-hosted Supabase (GoTrue + PostgREST) or Keycloak behind the same OIDC contract; `@supabase/supabase-js` points at your URL.

---

## 2. On-demand TLS for tenant domains (new)

### 2.1 Why OpenResty + `fffonion/lua-resty-acme`

- Issues Let's Encrypt / ZeroSSL certs at first TLS handshake for any hostname we're allowed to serve — no restart, no per-domain nginx config.
- Certs stored in a pluggable backend; we use **Redis** (shared across every edge node), with a local `lua_shared_dict` L1 cache to skip Redis on hot paths.
- Handles HTTP-01 challenge via a `/.well-known/acme-challenge/*` location; falls back to TLS-ALPN-01 for edge cases.
- Renewal loop runs in the same worker on a timer — no external cron.

### 2.2 Allow-list gate (critical — prevents cert-flood abuse)

`lua-resty-acme`'s `allow_domain(name)` callback is the security seam. We MUST answer "yes" only for hostnames a tenant has **connected and verified**:

```lua
-- edge/lua/allow_domain.lua  (called by lua-resty-acme for every SNI)
local red   = require("resty.redis"):new()
local ok, _ = red:connect(os.getenv("REDIS_HOST"), 6379)
if not ok then return false end
red:auth(os.getenv("REDIS_PASS"))
-- Domains land in this set only after the app verifies TXT + A ownership.
local allowed = red:sismember("tls:allowed_domains", ngx.arg[1])
red:set_keepalive(60000, 100)
return allowed == 1
```

Redis set `tls:allowed_domains` is the single source of truth for what the edge is permitted to mint certs for. The app populates/removes it — never the edge, never the user.

### 2.3 Rate limits at the edge (defense-in-depth)

- Per-SNI ACME attempt limit: 5 issuances / hour / domain (shared-dict counter).
- Per-IP TLS handshake burst: `limit_conn` + `limit_req` on port 443.
- Global ACME order concurrency cap so a spike can't blow the Let's Encrypt account rate limit; excess orders queue in RabbitMQ (`acme.retry`).

### 2.4 Certificate storage

- Primary: Redis (`resty.acme.storage.redis`), TTL never — renewed in place.
- Backup: nightly `redis-cli --rdb` dump → MinIO (encrypted, KMS-wrapped).
- Recovery: any edge node warms from Redis on cold start.

### 2.5 OCSP stapling

`ssl_stapling on; ssl_stapling_verify on;` — `lua-resty-acme` handles the OCSP responder queries and caches responses in the shared dict.

---

## 3. Domain add-on / connect system

### 3.1 Data model (extends existing `companies` fields)

Add table `tenant_domains` (many-to-one with `companies`) so a tenant can attach multiple hostnames (root + www + regional):


| column                                                                             | purpose                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------- |
| `id` (uuid, pk)                                                                    | &nbsp;                                    |
| `company_id` (fk companies)                                                        | tenant                                    |
| `hostname` (citext, unique)                                                        | e.g. `acme.com`, `www.acme.com`           |
| `is_primary` (bool)                                                                | one primary per company; others 301 to it |
| `verification_token` (text)                                                        | random, TXT record value                  |
| `verification_method` (enum: `txt`, `http`, `cname`)                               | &nbsp;                                    |
| `status` (enum: `pending`, `verifying`, `verified`, `active`, `failed`, `removed`) | &nbsp;                                    |
| `last_checked_at`, `check_attempts`                                                | rate-limit rechecks                       |
| `cert_status` (enum: `none`, `pending`, `issued`, `renew_failed`)                  | mirrors edge state                        |
| `cert_last_issued_at`, `cert_renews_at`                                            | for UI + alerts                           |
| `created_at`, `updated_at`                                                         | &nbsp;                                    |


RLS: tenant reads their rows; super-admin reads all; edge/verifier uses service role via a security-definer RPC (`tenant_domain_edge_check(hostname)` returns `{ allowed, company_id }`).

Keep existing `companies.custom_domain*` columns as a legacy view over the new table for backward compatibility.

### 3.2 User flow (Domain add-on UI in tenant dashboard)

1. Tenant clicks **Connect Domain** → enters hostname.
2. App calls `requestTenantDomain` server fn → inserts row, returns:
  - TXT: `_que-verify.<host>` = `<token>`
  - A / AAAA: apex → edge anycast IPs
  - CNAME: `www.<host>` → `edge.que.app`
3. Tenant adds DNS at their registrar (or, if bought through us — see §3.4 — we set records automatically).
4. `verifyTenantDomain` fn polls DNS (`node:dns`); when TXT matches and A/CNAME resolves to our edge, status → `verifying`.
5. App calls internal RPC `tls_allow_domain(hostname)` which:
  - `INSERT` into `tenant_domains.status = 'verified'`,
  - `SADD tls:allowed_domains <hostname>` in Redis.
6. Next TLS handshake from a browser triggers `lua-resty-acme` to issue a cert. Status → `active`, `cert_status = 'issued'`.
7. Domain-verifier worker (RabbitMQ consumer) rechecks DNS every 6h; if it drifts → status → `failed`, `SREM tls:allowed_domains`, cert left to expire naturally (no revoke to avoid flapping).

### 3.3 Add-on billing (plan-gated)

- `plans.allow_custom_domain` (exists) → soft gate in UI + hard gate in `requestTenantDomain` (quota_enforce).
- Optional per-domain add-on SKU (`domain_addon`) so tiers get N domains free, extras billed per-month via Stripe subscription item. Enforced by counting `tenant_domains` per company.
- Uses existing `wallet_ledger` for pro-ration on downgrades.

### 3.4 Optional registrar integration

- Pluggable `registrar` adapter (`src/lib/registrar/`): first driver = OpenSRS or Namecheap API for tenants who want us to buy + configure DNS in-app (mirrors the "Buy new domain" UX).
- Adapter interface: `search`, `register`, `renew`, `setRecords`. Registrar-less deploys still work — just hides the "Buy" button.

### 3.5 Failure modes we handle

- LE rate-limit hit → order queued in RabbitMQ `acme.retry` with exponential backoff, tenant sees `cert_status = pending` with ETA.
- ACME order fails 3× in 24h → alert (`domain_addon_cert_failed` Prometheus rule) + tenant email.
- Hostname collision (same host on two companies) → unique constraint blocks; UI prompts to release first.
- Wildcard requests → only issued when a tenant proves DNS control via DNS-01 (opt-in feature; needs DNS API credentials from tenant).

---

## 4. Runtime portability (unchanged from v1)

- Dual build: Node 22 target for self-hosted (`bun run build:node`), Worker target optional.
- `RUNTIME=node|worker` flag; default self-host = Node behind PM2/systemd.
- Handler-scoped `process.env` reads (already the norm).

---

## 5. Data & storage layer (unchanged)

Postgres 16 + Patroni + etcd, PgBouncer, Redis 7 Sentinel (also backs edge cert cache), RabbitMQ 3-node quorum queues, MinIO 4-node EC, Meilisearch (future), backups via existing `scripts/backup/*`.

---

## 6. Application changes

1. Adapters under `src/lib/adapters/` — `queue` (RabbitMQ), `cache` (Redis), `storage` (S3/MinIO), `mail` (SMTP), `sms` (HTTP), `errors` (OTLP + GlitchTip).
2. Rate limiter → Redis token-bucket (replaces Postgres RPC in `rate-limit.server.ts`).
3. Realtime → self-hosted Supabase Realtime container or polling behind feature flag.
4. Cron → internal scheduler w/ Redis leader election; remove reliance on external pinger of `/api/public/cron.*`.
5. Media → `imgproxy` in front of MinIO.
6. **New**: `src/lib/tenant-domains.functions.ts` (request/verify/list/remove), `src/lib/registrar/*` adapters, background `domain-verifier` RabbitMQ consumer.
7. **New**: internal admin RPC `tls_allow_domain` / `tls_deny_domain` that mutates Redis `tls:allowed_domains` — never called from the browser.

---

## 7. Scaling for 100k+ visitors (edge additions)

- Edge tier: 3× OpenResty nodes (4 vCPU / 8 GB), each with 1 GB `lua_shared_dict` cert cache — handles ~250k cached SNIs per node.
- Redis for certs: dedicated 3-node Sentinel cluster, RDB+AOF, 8 GB — separate from app-session Redis so cert traffic never evicts sessions.
- Micro-cache at edge: 5 s for `Cache-Control: public`, `stale-while-revalidate=60`, keyed by `Host + path + Accept-Encoding` → typical hit ratio 85 %+.
- App tier: 3× Node hosts (4 vCPU / 8 GB), HAProxy or OpenResty upstream, sticky by cookie for auth only.
- DB: 1 primary + 2 replicas; `DATABASE_URL_RO` for public reads.
- k6 target: 500 rps sustained, 2000 rps 60 s burst, p95 < 300 ms.
- SNI storm test: 5000 fresh hostnames in 10 minutes — must all issue without breaching LE `new-orders per account` limit (queue absorbs).

---

## 8. Observability & security

- Existing scaffolding (`ops/prometheus`, `ops/grafana`, `ops/loki`, `ops/sentry`) reused.
- New dashboards: **TLS Edge** (issuance rate, renewal lag, cache hit, allow-list size, ACME 4xx/5xx), **Tenant Domains** (pending/verifying/active counts, TTV p95).
- Alerts: cert expiring < 7 days, ACME failure rate > 2 %, allow-list size vs `tenant_domains.status='verified'` drift, edge 5xx > 1 %.
- Apply `remediate-infra-critical.sh` on every host; edge tier gets its own hardened profile (only 80/443 public).
- Secrets: filesystem `0600` via `LoadCredential=`; ACME account key stored in Redis, encrypted, wrapped by KMS key on MinIO.

---

## 9. Deploy & CI/CD

- Ansible roles: `postgres+patroni`, `pgbouncer`, `redis-sentinel`, `rabbitmq`, `minio`, `openresty-edge` (new), `app-node`, `observability`, `glitchtip`.
- `docker-compose.dev.yml` brings up the full stack incl. OpenResty edge with `lua-resty-acme` in staging-CA mode for local dev.
- Kubernetes (k3s) manifests optional; compose+systemd scales to ~50k DAU.
- GitHub Actions (self-hosted runners) → build image → push to Harbor → SSH deploy → health-gated rollout.

---

## 10. Milestones (execution order)

1. **M1 — Node runtime**: dual build, remove Worker-only assumptions.
2. **M2 — Adapters + dev compose**: Redis / RabbitMQ / MinIO wired; interfaces landed.
3. **M3 — Self-hosted auth**: GoTrue+PostgREST (or Keycloak) migration.
4. **M4 — OpenResty edge + on-demand TLS**: LE staging first; allow-list gate; Redis cert store; renewal loop; metrics.
5. **M5 — Domain add-on system**: `tenant_domains` schema, request/verify UI, verifier worker, allow-list sync, plan gates, billing.
6. **M6 — HA data plane**: Patroni + PgBouncer + Redis Sentinel + RabbitMQ cluster + MinIO EC on 3-node staging.
7. **M7 — Registrar adapter (optional)**: OpenSRS/Namecheap "Buy domain" in-app.
8. **M8 — Observability & load/chaos**: TLS edge dashboards; k6 to 2 k rps; SNI storm test; kill-node drills; restore drill.
9. **M9 — Multi-tenant scale-out & docs**: DR playbook, operator runbook, per-tenant sharding hooks.

---

## Technical details

- **Env additions**: `EDGE_REDIS_URL`, `ACME_DIRECTORY_URL` (`https://acme-v02.api.letsencrypt.org/directory` prod, staging URL dev), `ACME_ACCOUNT_EMAIL`, `ACME_ACCOUNT_KEY_REDIS_KEY`, `EDGE_ALLOWED_DOMAINS_KEY=tls:allowed_domains`, `EDGE_ANYCAST_IPS`, `REGISTRAR_PROVIDER`, `REGISTRAR_API_KEY`.
- **OpenResty config skeleton**:
  ```nginx
  init_by_lua_block { require("resty.acme.autossl").init({
    tos_accepted = true, account_email = os.getenv("ACME_ACCOUNT_EMAIL"),
    storage_adapter = "redis", storage_config = { host = os.getenv("REDIS_HOST") },
    allow_domain = require("allow_domain"),
  }) }
  init_worker_by_lua_block { require("resty.acme.autossl").init_worker() }
  server {
    listen 443 ssl http2;
    ssl_certificate_by_lua_block { require("resty.acme.autossl").ssl_certificate() }
    ssl_certificate     certs/fallback.crt;
    ssl_certificate_key certs/fallback.key;
    location /.well-known/acme-challenge/ {
      content_by_lua_block { require("resty.acme.autossl").serve_http_challenge() }
    }
    location / { proxy_pass http://app_upstream; }
  }
  ```
- **Allow-list sync**: app writes both Postgres row and Redis set inside one server fn; a nightly reconciler diffs Postgres `status='verified'` vs Redis membership and fixes drift.
- **Zero-lock CI job**: bring up full compose with no external egress except Let's Encrypt staging → run `tests/e2e/*` and a new `tests/e2e/tenant-domain.spec.ts` that issues a cert against Pebble (local ACME).
- **DR**: losing Redis cert store = re-issuance storm; mitigated by RDB+AOF replicas, MinIO nightly snapshot, and the LE 300-orders/3h account limit absorbed by the RabbitMQ retry queue.

---

Confirm and I'll start with **M4 (OpenResty edge + on-demand TLS) + M5 (`tenant_domains` schema and connect flow)** since those are the parts blocking real customer domains.
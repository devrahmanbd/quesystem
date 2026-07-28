# OpenResty edge tier

On-demand TLS for tenant custom domains via
[`fffonion/lua-resty-acme`](https://github.com/fffonion/lua-resty-acme).

## Files

| Path | Purpose |
|---|---|
| `Dockerfile` | OpenResty 1.25 + `lua-resty-acme` + `lua-resty-redis` + self-signed fallback cert. |
| `nginx.conf` | Global config: shared dicts, ACME init, HTTP-01 challenge location, HTTPS server with `ssl_certificate_by_lua_block`. |
| `lua/allow_domain.lua` | Gate called by `lua-resty-acme` for every SNI. Returns `true` **only** when the hostname is in Redis set `tls:allowed_domains`. Fail-closed on Redis errors. |
| `conf.d/upstream-app.conf` | Catch-all HTTPS server → Node app tier with micro-cache and per-IP rate limit. |

## Environment

| Var | Default | Notes |
|---|---|---|
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASS` | `127.0.0.1` / `6379` / — | Cert + allow-list store. |
| `ACME_ACCOUNT_EMAIL` | required | LE account contact. |
| `ACME_DIRECTORY_URL` | LE prod | Set to staging in dev. |
| `ACME_STAGING` | `0` | `1` forces LE staging even if URL is missing. |
| `EDGE_ALLOWED_DOMAINS_KEY` | `tls:allowed_domains` | Redis set name the app writes into. |
| `APP_UPSTREAM` | `app:3000` | Node app tier. |

## App contract

The app is the sole writer to Redis set `tls:allowed_domains`:

- On `tenant_domains.status = 'verified'` → `SADD tls:allowed_domains <hostname>`.
- On removal / DNS drift → `SREM tls:allowed_domains <hostname>`.

A nightly reconciler (`src/lib/tenant-domains.functions.ts`) diffs Postgres
against Redis membership to fix drift.

## Ports

Only `80` (ACME HTTP-01 + redirect) and `443` (TLS + app) are public. Redis
and the app upstream are on the private network only.

## Local ACME drill (Pebble)

Proves on-demand TLS end-to-end without touching Let's Encrypt:

```bash
./scripts/ops/pebble-drill.sh tenant.que.local
```

What it does:
1. Boots `redis`, `pebble`, `pebble-challtestsrv`, `webdis` from
   `docker-compose.dev.yml` + `docker-compose.pebble.yml`.
2. Fetches the Pebble root from `https://localhost:15000/roots/0` and appends it to
   `ops/pebble/trusted.pem`, which the edge mounts as `lua_ssl_trusted_certificate`.
3. Builds and starts the edge pointed at `ACME_DIRECTORY_URL=https://pebble:14000/dir`.
4. `SADD tls:allowed_domains <host>` — the same write the app's domain verifier makes.
5. Opens a TLS handshake with that SNI and asserts the served cert is Pebble-issued.
6. Negative check: an SNI that is *not* in the set must keep the fallback cert.

Webdis is exposed on `:7379` so the app can drive the allow-list over HTTP locally:

```
REDIS_REST_URL=http://localhost:7379
REDIS_REST_TOKEN=que:quedev
REDIS_REST_FLAVOR=webdis
```

Tear down: `docker compose -f docker-compose.dev.yml -f docker-compose.pebble.yml down`

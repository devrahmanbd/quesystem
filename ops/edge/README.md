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

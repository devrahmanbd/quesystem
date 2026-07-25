# Phase D — OpenResty Edge Cutover

Replaces nginx/Cloudflare fronting with a self-hosted OpenResty edge that
issues TLS certs on demand for tenant subdomains and verified custom
domains.

## What ships in Phase D

- `scripts/ops/install-openresty.sh` (production-hardened)
  - `lua-resty-auto-ssl` + Redis DB 1 cert storage
  - HTTP→HTTPS redirect, ACME `/.well-known/acme-challenge/`
  - HTTP/2 + TLS 1.2/1.3, session cache
  - Security headers snippet (HSTS, X-CTO, XFO, Referrer-Policy, Permissions-Policy, COOP)
  - Per-IP rate limits: `public` 30 r/s, `auth` 5 r/s, 100 concurrent conns
  - Optional ModSecurity+CRS via `INSTALL_MODSECURITY=1`
  - Multi-replica upstream via `APP_UPSTREAMS="10.0.0.11:3000 10.0.0.12:3000"`
- `src/routes/api/public/domain-allowed` — allow-list hook the ACME plugin
  calls before issuing a cert (prevents Let's Encrypt rate-limit abuse).

## CSP note

CSP is emitted per-request by the app (`src/start.ts`) with a nonce.
Do **not** add `Content-Security-Policy` at the edge — it would break the
nonce contract.

## Cutover steps

1. **Prep DNS.** Lower TTL on the affected hostnames to 300 s at least
   24 h before cutover (Phase F does the actual swing; here we only prep
   the box).
2. **Install.**
   ```bash
   ACME_CONTACT_EMAIL=ops@example.com \
   APP_UPSTREAMS="10.0.0.11:3000 10.0.0.12:3000" \
   sudo -E bash scripts/ops/install-openresty.sh
   ```
3. **Set `WILDCARD_BASE_DOMAIN`** in the app `.env` (e.g. `apps.que.io`)
   so `domain-allowed` accepts `<slug>.apps.que.io`.
4. **Verified custom domains only.** Rows in `companies` need
   `custom_domain_status = 'verified'` before ACME will issue. Marketing
   and unverified pending rows are refused (returns 404 to the hook).
5. **Smoke test from a client that resolves to the new edge:**
   ```bash
   curl -I https://<tenant>.apps.que.io/       # first hit issues cert
   curl -I https://<tenant>.apps.que.io/       # second hit is instant
   ```
6. **Watch logs:** `/var/log/openresty/{access,error}.log`. Cert issuance
   lines are logged at `notice`.
7. **Rollback:** point DNS back to the old edge. Certs already issued
   remain in Redis DB 1 and are re-used on the next Phase D attempt.

## Firewall

```bash
ufw allow 80/tcp
ufw allow 443/tcp
ufw deny  6379    # Redis stays loopback
```

## Ops verification

`scripts/ops/verify-ops-security.sh` already checks:
- Only 80/443 public
- Redis bound to 127.0.0.1
- OpenResty `server_tokens off`

Re-run after install; the script exits non-zero on any regression.

## Next: Phase E

Flip `SENTRY_DSN` to the self-hosted Sentry, point `S3_ENDPOINT` at MinIO,
then re-run `scripts/backup/*` to validate end-to-end.

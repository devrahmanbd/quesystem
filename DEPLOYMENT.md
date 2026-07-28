# Self-Host & Docker Deployment

The app is a TanStack Start SSR bundle that talks to Supabase over standard
env vars. It runs unchanged against **self-hosted Supabase** (Docker, k8s,
bare metal) — only environment values change.

## 1. Prepare self-hosted Supabase

Follow https://supabase.com/docs/guides/self-hosting/docker. After it's up:

```bash
# Apply schema (run from project root, against your self-hosted DB)
supabase db push --db-url "postgres://postgres:PASSWORD@db.your-domain.com:5432/postgres"

# Or apply migrations directly
for f in supabase/migrations/*.sql; do psql "$DB_URL" -f "$f"; done
```

Create a private storage bucket named `media` in Supabase Studio.

## 2. Environment variables

Copy `.env.example` → `.env` and fill in values from your Supabase instance
(`Settings → API`):

| Var | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | build | Browser Supabase URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | build | Browser anon key |
| `VITE_SUPABASE_PROJECT_ID` | build | Auth storage namespace |
| `SUPABASE_URL` | runtime | Server Supabase URL |
| `SUPABASE_PUBLISHABLE_KEY` | runtime | Server anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | runtime | Admin/service-role key |
| `STRIPE_SECRET_KEY` | runtime | Optional, payments |
| `STRIPE_WEBHOOK_SECRET` | runtime | Optional, Stripe webhook verify |
| `LOVABLE_API_KEY` | runtime | Optional, AI Gateway |

> `VITE_*` are baked into the JS bundle at build time — rebuild the image
> after changing them.

## 3. Build & run with Docker

```bash
docker compose --env-file .env up -d --build
# App: http://localhost:3000
# Health: http://localhost:3000/api/public/healthz
```

Direct Docker (no compose):

```bash
docker build \
  --build-arg VITE_SUPABASE_URL="$VITE_SUPABASE_URL" \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" \
  --build-arg VITE_SUPABASE_PROJECT_ID="$VITE_SUPABASE_PROJECT_ID" \
  -t que-saas:latest .

docker run -d -p 3000:3000 --env-file .env que-saas:latest
```

## 4. Realtime

The app uses Supabase Realtime via the `useRealtime(table, queryKey)` hook
(`src/hooks/use-realtime.ts`). Tables in the `supabase_realtime` publication
push live updates to subscribers and trigger TanStack Query refetches.

The migration `enable_realtime_on_core_tables` adds: `bookings`,
`notification_log`, `marketing_leads`, `cms_posts`, `analytics_events`,
`newsletter_subscribers`, `wallet_ledger`. To add another table:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.your_table;
```

Then in any component:

```tsx
useRealtime("bookings", ["bookings", companyId]);
```

## 5. Cron jobs

Wire `/api/public/cron/reminders` (and any other `/api/public/cron/*`) to a
scheduler. Two options:

**pg_cron (inside Supabase):**

```sql
SELECT cron.schedule(
  'send-reminders',
  '0 * * * *',
  $$ SELECT net.http_post(
       url := 'https://your-domain.com/api/public/cron/reminders',
       headers := '{"Content-Type":"application/json","apikey":"YOUR_ANON_KEY"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
```

**External (GitHub Actions, systemd timer, k8s CronJob):** simple HTTP POST.

## 6. Webhooks

Point Stripe → `https://your-domain.com/api/public/webhook.stripe` and paste
the signing secret into `STRIPE_WEBHOOK_SECRET`.

## 7. Reverse proxy (TLS)

Front the container with Caddy / nginx / Traefik for HTTPS. Example Caddyfile:

```
your-domain.com {
  reverse_proxy localhost:3000
}
```

## 8. Verifying the deploy

```bash
curl https://your-domain.com/api/public/healthz   # → 200 ok
curl https://your-domain.com/sitemap.xml          # → XML
```

### 8a. HTTPS / SNI / cookie sweep across subdomains

If you run the ops stack from `scripts/ops/install-ops-stack.sh`, you will have
several subdomains (`app`, `supabase`, `grafana`, `prometheus`, `sentry`). A
common mistake is one cert covering only one host while nginx falls back to it
for every SNI — browsers then flag the embed widget and the tenant dashboard.

The installer prevents that in two supported modes:

- **Default nginx mode:** every subdomain gets its own certificate with
  `certbot certonly --webroot`, then nginx points that host's `server_name` to
  `/etc/letsencrypt/live/<subdomain>/...`.
- **Wildcard mode:** run with `WILDCARD=cloudflare CF_API_TOKEN=...` to issue a
  single DNS-01 `*.example.com` certificate and reuse it only because the SAN
  covers all subdomains.

### Tenant subdomains (`<slug>.example.com`)

To let every tenant claim a free `<slug>.example.com` subdomain on your own
root domain, set the runtime env on the app server:

```bash
WILDCARD_BASE_DOMAIN=example.com
```

The host resolver (`src/lib/tenant.functions.ts`) then matches any
`<slug>.example.com` request against `companies.slug` and serves that
tenant's site in-place. Unknown subdomains return a friendly 404 instead of
the platform landing.

Pair this with a wildcard DNS record (`*.example.com  A  <server-ip>`) and a
wildcard TLS cert (run the installer with `WILDCARD=cloudflare
CF_API_TOKEN=...` to issue `*.example.com` via DNS-01). Custom domains keep
working in parallel — they take precedence over the wildcard match.

### Scheduled domain re-verification

Custom-domain DNS often propagates after a user clicks "Verify". A cron
endpoint re-checks every `pending` domain on a schedule and flips them to
`verified` automatically. Schedule it with `pg_cron`:

```sql
select cron.schedule(
  'recheck-pending-domains',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<your-host>/api/public/cron.domain-verify',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'apikey', '<SUPABASE_ANON_KEY>'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

Every check (manual or cron) writes an audit row to `domain_audit_log` with
actor, action (`domain.requested|verified|recheck`), outcome, and the raw DNS
probe — visible to company members and super admins.


Run the dedicated Playwright sweep after any TLS or proxy change:

```bash
BASE_URL=https://app.example.com \
EMBED_TENANT=tenant-a \
SUBDOMAINS=app,supabase,grafana,prometheus,sentry \
bunx playwright test tests/e2e/https-subdomains.spec.ts
```

What it asserts:

- Each subdomain is covered by its served certificate — `subject.CN` or a SAN
  matches the host, including wildcard SANs. Catches the "all subdomains serve
  grafana's cert" regression.
- No `net::ERR_CERT_*`, `SSL_ERROR_*`, or `Mixed Content` entries in the
  browser console while loading `/u/<tenant>/book?embed=1`.
- App session cookies are scoped to the app origin only — no
  `Domain=.example.com` leak into `supabase.example.com` or other tooling.
- The embedded booker (mounted on a third-party host page) fetches slots over
  HTTPS without triggering CORS, SameSite, or HSTS warnings.

Fail-loud: any cert mismatch, console SSL warning, or cross-subdomain cookie
leak fails the suite. Re-run after rotating certs or DNS-01 wildcard issuance.

That's the full self-host path — no app code changes required.

---

## Node dual-target runtime (self-hosted)

The app builds for two targets from the same source:

| Target | Command | Output | Notes |
| --- | --- | --- | --- |
| Worker (default) | `bun run build` | Cloudflare/workerd bundle | Lovable hosting |
| Node | `bun run build:node` | `.output/server/index.mjs` | self-hosted VM/container |

`bun run build:node` sets `NITRO_PRESET=node-server` and `RUNTIME=node`. At
runtime, `src/lib/runtime.ts` exposes `currentRuntime()` / `isNodeRuntime()`
for any code that needs to branch. Server code must stay free of Worker-only
globals and of Node-only native addons so both targets keep working; all
`process.env` reads happen inside handlers.

Run it:

```bash
bun install --frozen-lockfile
bun run build:node
RUNTIME=node PORT=3000 node .output/server/index.mjs
```

### systemd unit

```ini
[Unit]
Description=QUE app (Node runtime)
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/srv/que
EnvironmentFile=/etc/que/app.env
Environment=RUNTIME=node
Environment=PORT=3000
ExecStart=/usr/bin/node .output/server/index.mjs
Restart=always
RestartSec=3
User=que
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

### PM2 alternative

```bash
pm2 start .output/server/index.mjs --name que -i max --env production
pm2 save && pm2 startup
```

Put OpenResty (`ops/edge/`) in front for TLS, the tenant allow-list gate, and
micro-caching; the Node process itself should only listen on 127.0.0.1.

## Tenant domain operations

- Verifier + ACME retry + drift check run from `/api/public/cron/tenant-domain-verify`
  (scheduled via `pg_cron` every 10 minutes).
- Metrics are exported on `/api/public/metrics` (`que_tenant_domains`,
  `que_tenant_domain_certs`, `que_tls_allowlist_size`, `que_tls_allowlist_drift`,
  `que_tls_cert_expiring_soon`); alert rules live in `ops/prometheus/alerts.yml`
  and dashboards in `ops/grafana/dashboards/`.
- Redis allow-list sync stays a safe no-op until `REDIS_REST_URL`,
  `REDIS_REST_TOKEN` and `REDIS_REST_FLAVOR` are set.
- Registrar features are hidden unless `REGISTRAR_PROVIDER=namecheap` plus
  `NAMECHEAP_API_USER` / `NAMECHEAP_API_KEY` / `NAMECHEAP_CLIENT_IP` are set.

### Drills

- Allow-list drift: delete a hostname from Redis, wait one cron cycle, confirm
  `que_tls_allowlist_drift` rises and the reconciler restores it.
- ACME failure: point a verified domain at a bad A record, confirm retries back
  off and `cert_status` lands on `renew_failed` after 6 attempts.
- SNI storm: `BASE=https://edge.example.com k6 run tests/load/sni-storm.k6.js`.

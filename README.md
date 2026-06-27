# QUE — Booking + CMS + Page Builder SaaS

QUE is a multi-tenant booking, CMS, and visual page-builder platform. It ships
with white-labeling, embeddable widgets, payments, calendar sync, RBAC,
SCIM/SAML, plan-based feature gating, and a full observability stack.

- **Stack:** TanStack Start (React 19, Vite 7), Tailwind v4, Supabase (Postgres + Auth + Storage + Realtime).
- **Runtime:** Cloudflare Workers (production) / Node (self-host) — both backed by the same Supabase project.

---

## Quick start (local dev)

```bash
bun install
bun run dev          # http://localhost:8080
```

Default seeded accounts live in [`CREDS.md`](./CREDS.md).

---

## Deployment

### 1. One-click (Lovable Cloud)

Click **Publish** in the editor. Frontend ships on Cloudflare Workers; the
backend (Postgres, edge functions, storage) is already live.

- Custom domain → Project Settings → Domains.
- Publish visibility → Project Settings → Publishing.

### 2. Docker / self-hosted Supabase

```bash
docker compose -f docker/docker-compose.yml up -d
```

The compose file boots: app, Supabase (db + auth + storage + realtime + kong),
pg_cron, MinIO (S3-compatible backups), and the `deploy-worker.sh` daemon for
WordPress-style atomic deploys.

Full walkthrough: [`DEPLOYMENT.md`](./DEPLOYMENT.md).

### 3. Atomic deploys & rollback

`scripts/deploy/deploy-worker.sh` polls the `system_updates` queue and performs:

1. Snapshot backup (logged to `backup_runs` with SHA-256).
2. Build → migrate → health-check.
3. Atomic symlink swap → auto-rollback to previous release on health failure.

Trigger from **Dashboard → Admin → System** or via the API:

```bash
POST /api/public/system/deploy   # body: { tag, requested_by }
GET  /api/public/system/deploy/:id
```

Live progress streams into `DeployProgressPanel` (stages: backup → build →
migrate → health-check → swap). All actions are written to `audit_log`.

---

## Environment

Required server-side variables (set in Lovable Cloud, `.env`, or the runtime
of your choice — most can also be edited live from **Admin → Settings**):

| Group | Keys |
|------|------|
| Supabase | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| Cron | `BACKUP_CRON_SECRET`, `NOTIFICATIONS_CRON_SECRET` |
| Observability | `SENTRY_DSN`, `PROJECT_NAME`, `NODE_ENV`, `METRICS_TOKEN` |
| AI | `LOVABLE_API_KEY` |

Browser-side keys use the `VITE_` prefix.

---

## Monitoring & observability

| Surface | Where | Notes |
|---|---|---|
| Health check | `GET /api/public/healthz` | JSON; 200 = OK, 503 = degraded. Wire to UptimeRobot / Pingdom. |
| Prometheus metrics | `GET /api/public/metrics` | Token-protected via `METRICS_TOKEN`; carries `project`, `env`, `release` labels. |
| Sentry | auto-init in `src/lib/sentry-init.ts` | Release = git SHA, environment = `NODE_ENV`. |
| GTM / GA4 | Admin → Settings → Analytics | Drops the GTM container site-wide and on tenant subdomains. |
| DB hotspots | Dashboard → Admin → DB Health | `pg_stat_statements` view via `get_db_hotspots`. |
| Deploy history | Dashboard → Admin → System | Streams `system_updates` + `audit_log`. |
| Backups | Dashboard → Admin → Backups | SHA-256 verified, S3/OneDrive upload, one-click restore. |
| Audit log | `public.audit_log` | Every CMS edit, deploy, integration change, role grant. |
| Uptime cron | `pg_cron` job `uptime-ping` | Calls `/api/public/healthz` every minute, alerts on 3 consecutive failures. |

Recommended external monitors: UptimeRobot on `/api/public/healthz`, Sentry
for runtime errors, Grafana Cloud scraping `/api/public/metrics`.

Ready-made templates live in [`ops/`](./ops/README.md):
[`ops/prometheus/prometheus.yml`](./ops/prometheus/prometheus.yml),
[`ops/prometheus/alerts.yml`](./ops/prometheus/alerts.yml),
[`ops/grafana/datasources.yml`](./ops/grafana/datasources.yml),
[`ops/grafana/dashboard-que.json`](./ops/grafana/dashboard-que.json),
[`ops/sentry/sentry.example.env`](./ops/sentry/sentry.example.env).
A full env reference matching the table above is in
[`.env.example`](./.env.example).

---

## Testing

```bash
bun run test            # Vitest unit tests
bunx playwright test    # E2E + persona matrix (164+ tests)
bunx tsgo --noEmit      # Strict typecheck
```

### HTTPS / SNI / cookie checks across subdomains

The ops installer issues TLS safely by default: nginx gets a separate
Let's Encrypt certificate per subdomain using HTTP-01 webroot validation. If
you prefer one certificate for every subdomain, run it with
`WILDCARD=cloudflare CF_API_TOKEN=...` to issue `*.example.com` via DNS-01.
It never reuses the `grafana.example.com` certificate for other hosts.

After connecting custom domains (e.g. `app.example.com`, `supabase.example.com`,
`grafana.example.com`), run the cross-subdomain TLS sweep. It loads the embed
widget on a 3rd-party host, opens the tenant dashboard, and fails on any
certificate, SNI mismatch, mixed-content, or cross-domain cookie warning:

```bash
BASE_URL=https://app.example.com \
EMBED_TENANT=tenant-a \
SUBDOMAINS=app,supabase,grafana,prometheus,sentry \
bunx playwright test tests/e2e/https-subdomains.spec.ts
```

The spec asserts: (a) each subdomain is covered by its served certificate
(`subject.CN` or SAN matches the host, including wildcard SANs), (b) no
`net::ERR_CERT_*` or `SSL_ERROR_*` in the console, (c) session cookies stay
scoped to the app origin (no `Domain=.example.com` leak), and (d) the
iframe-mounted booker completes a slot fetch over HTTPS.

CI workflow: `.github/workflows/ci.yml` (lint → typecheck → unit → Playwright →
Lighthouse → k6 smoke).

---

## Documentation

In-app docs live at **`/docs`** (command palette `⌘K`, scrollspy TOC,
persona guides for Beginner / Advanced / Developer).

### Role-based guides (with checklists)

- [Super Admin Guide](./docs/SUPER_ADMIN_GUIDE.md) — operate, secure, and grow the platform.
- [Developer Guide](./docs/DEVELOPER_GUIDE.md) — stack rules, shipping checklist, release flow.
- [Marketer Guide](./docs/MARKETER_GUIDE.md) — SEO, A/B testing, content engine, 90-day growth plan.

| Topic | Link |
|---|---|
| Deployment (Docker + self-hosted Supabase) | [`DEPLOYMENT.md`](./DEPLOYMENT.md) |
| Ops templates (Prometheus / Grafana / Sentry) | [`ops/README.md`](./ops/README.md) |
| Environment variable reference | [`.env.example`](./.env.example) |
| Launch checklist | [`LAUNCH_CHECKLIST.md`](./LAUNCH_CHECKLIST.md) |
| Seeded credentials | [`CREDS.md`](./CREDS.md) |
| Dashboard walkthrough | `/docs/dashboard-walkthrough` |
| API reference | `/docs/api` |
| Embed widget | `/docs/embed` |
| Page builder | `/docs/builder` |
| SEO engine | `/docs/seo` |
| Lovable platform docs | https://docs.lovable.dev |
| Lovable Cloud (backend) | https://docs.lovable.dev/features/cloud |
| Self-hosting | https://docs.lovable.dev/tips-tricks/self-hosting |

---

## Support

- In-app: **Dashboard → Tickets** (tenant) / **Admin → Tickets** (platform).
- Status: `/status` (public) — backed by `/api/public/healthz` + recent
  `system_updates`.
- Security disclosures: see `SECURITY.md`.

License: proprietary. © QUE.

# QUE — Booking + CMS + Page Builder SaaS

QUE is a multi-tenant booking, CMS, and visual page-builder platform. It ships
with white-labeling, embeddable widgets, payments, calendar sync, RBAC,
SCIM/SAML, plan-based feature gating, and a full observability stack.

QUE is a **booking-led** product: the booking core (availability, booking,
confirmation, reminders, deposits, recovery) comes first. Voice, Telegram,
Discord, and MCP are sequenced after booking-core correctness. See
[`ROADMAP.md`](./ROADMAP.md) for the priority order and
[`TODO.md`](./TODO.md) for the current execution plan.

- **Stack:** TanStack Start (React 19, Vite), Tailwind v4, self-hosted
  Supabase (Postgres + Auth + Storage + Realtime), Redis.
- **Runtime (production):** Node 22 via systemd (`que.service`) on
  `0.0.0.0:3100`, behind HAProxy (TLS `:443`) → OpenResty
  (`127.0.0.1:4443`, primary) / Caddy (`127.0.0.1:4444`, fallback).
  Single instance: a QUE restart is downtime for QUE.
- **Status:** pre-beta rewrite (from PHP). Not production-ready for
  real businesses yet. Health check and staging status: see `TODO.md`
  Step 0.

> **Caddy is production-only.** Developer/developing agents must not
> touch Caddy. OpenResty is the path for development work, with zero
> downtime for other services. This system is case-sensitive:
> filenames, domains, and SNI are case-sensitive.

---

## Quick start (local dev)

```bash
bun install
bun run dev          # http://localhost:8080
```

There are no seeded accounts in this repo. Create local test accounts
through the dashboard. Never commit credentials: keys live in
`platform_settings` or environment only, never in docs, code, or chat.

---

## Deployment (production truth)

The deployment map lives on the server at `/root/DEPLOYMNT_MAP.md`
(it is not in this repo and it contains live secrets — do not copy it
into the repo). Summary of the live topology, verified 2026-11-15:

```
Internet → HAProxy :443 (TLS, SNI routing)
             ├── OpenResty 127.0.0.1:4443 (primary app ingress)
             └── Caddy 127.0.0.1:4444 (fallback for protected hosts)
QUE: systemd que.service → bun run start:node → node .output/server/index.mjs (:3100)
Supabase (self-hosted, Docker): Kong 127.0.0.1:8001 (QUE/ShieldGate),
  Kong 127.0.0.1:8007 (Framique). Staging stack is down.
QBX telephony: FreeSWITCH container + Go services on the same host.
```

Build and restart (on the server; single instance, so this is brief
QUE downtime):

```bash
bun run build:production   # multi-step: scripts + patch + verify
systemctl restart que.service
```

Blue-green/canary deployment is a **target architecture**, not current
reality: there is one QUE instance and no green fleet. Do not claim
zero-downtime QUE deploys until a second instance exists. The
canary/expand-contract specs live in [`SYSTEM.md`](./SYSTEM.md) §11
and `TODO.md` Part B (historical).

---

## Environment

Required server-side variables (systemd `Environment=` on the service,
or `.env` for local dev — most can also be edited live from
**Admin → Settings**, backed by the `platform_settings` table):

| Group | Keys |
|------|------|
| Supabase | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| Cron | `BACKUP_CRON_SECRET`, `NOTIFICATIONS_CRON_SECRET` |
| Observability | `SENTRY_DSN`, `PROJECT_NAME`, `NODE_ENV`, `METRICS_TOKEN` |
| AI | `OPENROUTER_API_KEY` (via `platform_settings` or env; never in docs) |

Browser-side keys use the `VITE_` prefix. `systemd Environment=` takes
no quotes or angle brackets — see the deployment map.

> Stripe is untested as of 2026-11-15. Test with test keys in staging,
> never in production. The platform Stripe key's runtime source is an
> open Step 0 item in `TODO.md`.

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
for runtime errors, Grafana scraping `/api/public/metrics`.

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

Typecheck is currently non-blocking in CI (see `TODO.md` Step 0.10 —
re-enabling strict CI is a stabilisation item). The repository has a
recorded unit-test result at commit `d4b3db7b` (2,687 passed / 9 skipped /
0 failed), plus a passing bounded TLA+ check and a successful scratch
Vite build. This is code-level evidence, not a current staging release
baseline. The staging stack was documented as down in the 2026-11-15
runtime snapshot; verify the live environment before making staging or
production claims. See `AGENTS.md` for evidence levels and the formal,
property-based, and UI-exploration testing boundaries.

### HTTPS / SNI / cookie checks across subdomains

TLS is terminated by HAProxy with per-host PEMs; OpenResty/Caddy sit
behind it. After connecting custom domains, run the cross-subdomain
TLS sweep. It loads the embed widget on a 3rd-party host, opens the
tenant dashboard, and fails on any certificate, SNI mismatch,
mixed-content, or cross-domain cookie warning:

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

CI workflows: `.github/workflows/` (lint → typecheck → unit → Playwright →
hardening gate → security → smoke).

---

## Documentation

In-app docs live at **`/docs`** (command palette `⌘K`, scrollspy TOC,
persona guides for Beginner / Advanced / Developer).

- [`ROADMAP.md`](./ROADMAP.md) — canonical planning document, priority
  order, current state, phases and exit criteria.
- [`TODO.md`](./TODO.md) — current execution plan (Part A) + preserved
  2026-09-10 program (Part B).
- [`SYSTEM.md`](./SYSTEM.md) — system constitution: design system,
  architecture, hardening, contracts.
- [`SECURITY.md`](./SECURITY.md) — vulnerability disclosure policy.

### Role-based guides (with checklists)

- [Super Admin Guide](./docs/SUPER_ADMIN_GUIDE.md) — operate, secure, and grow the platform.
- [Developer Guide](./docs/DEVELOPER_GUIDE.md) — stack rules, shipping checklist, release flow.
- [Marketer Guide](./docs/MARKETER_GUIDE.md) — SEO, A/B testing, content engine, 90-day growth plan.

| Topic | Link |
|---|---|
| Ops templates (Prometheus / Grafana / Sentry) | [`ops/README.md`](./ops/README.md) |
| Environment variable reference | [`.env.example`](./.env.example) |
| Dashboard walkthrough | `/docs/dashboard-walkthrough` |
| API reference | `/docs/api` |
| Embed widget | `/docs/embed` |
| Page builder | `/docs/builder` |
| SEO engine | `/docs/seo` |

---

## Support

- In-app: **Dashboard → Tickets** (tenant) / **Admin → Tickets** (platform).
- Status: `/status` (public) — currently static marketing text; it does
  not query `/api/public/healthz`. Wiring it to the health check is a
  Step 0 item in `TODO.md`.
- Security disclosures: see `SECURITY.md`.

License: proprietary. © QUE.

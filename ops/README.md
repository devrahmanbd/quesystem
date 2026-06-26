# Ops templates

Reference configs for the observability stack described in the project
[`README.md`](../README.md#monitoring--observability).

| File | Purpose |
|---|---|
| `../.env.example` | Full environment variable reference (matches README "Environment" table). |
| `prometheus/prometheus.yml` | Scrape config for `/api/public/metrics` + `/api/public/healthz`. Auth via `METRICS_TOKEN`. |
| `prometheus/alerts.yml` | Default alert rules (app down, healthz failing, 5xx > 5%). |
| `grafana/datasources.yml` | Grafana provisioning for Prometheus + Sentry datasources. |
| `grafana/dashboard-que.json` | Importable dashboard — request rate, 5xx, p95 latency. Filtered by `project` / `env` labels. |
| `sentry/sentry.example.env` | Sentry DSN + release/env tags consumed by `src/lib/sentry-init.ts`. |

## Quick wiring

1. Set `METRICS_TOKEN`, `SENTRY_DSN`, `PROJECT_NAME`, `NODE_ENV` in your runtime
   (see `.env.example`).
2. Point Prometheus at `prometheus/prometheus.yml` (substitute `${METRICS_TOKEN}`).
3. Mount `grafana/datasources.yml` under `/etc/grafana/provisioning/datasources/`
   and import `dashboard-que.json` via Grafana UI or provisioning.
4. Sentry events auto-tag `release` (git SHA) and `environment` (`NODE_ENV`)
   so they line up with Prometheus `external_labels`.

External monitor recommendations (from the README): UptimeRobot on
`/api/public/healthz`, Sentry for runtime errors, Grafana Cloud scraping
`/api/public/metrics`.

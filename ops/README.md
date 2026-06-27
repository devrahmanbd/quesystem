# Ops templates

Reference configs for the observability stack described in the project
[`README.md`](../README.md#monitoring--observability).

| File | Purpose |
|---|---|
| `../.env.example` | Full environment variable reference (matches README "Environment" table). |
| `prometheus/prometheus.yml` | Scrape config for `/api/public/metrics` + `/api/public/healthz`. Auth via `METRICS_TOKEN`. |
| `prometheus/alerts.yml` | Alert rules: app down, healthz failing, 5xx > 5%, low/critical disk, container restart loops, host memory. |
| `grafana/datasources.yml` | Grafana provisioning for Prometheus + Loki + Sentry datasources. |
| `grafana/dashboards.yml` | Grafana dashboard provider — auto-loads JSON from `/var/lib/grafana/dashboards`. |
| `grafana/dashboards/que-overview.json` | Provisioned copy of `dashboard-que.json` — survives a wiped Grafana volume. |
| `loki/loki-config.yml` | Loki single-binary config (filesystem store, 30-day retention). |
| `loki/promtail-config.yml` | Promtail scrape config for Docker container logs + `/var/log/nginx/*.log`. |
| `sentry/sentry.example.env` | Sentry DSN + release/env tags consumed by `src/lib/sentry-init.ts`. |

## Quick wiring

1. Set `METRICS_TOKEN`, `SENTRY_DSN`, `PROJECT_NAME`, `NODE_ENV` in your runtime
   (see `.env.example`).
2. Point Prometheus at `prometheus/prometheus.yml` (substitute `${METRICS_TOKEN}`)
   and mount `prometheus/alerts.yml` alongside it — `rule_files: [alerts.yml]`
   is already wired.
3. Mount `grafana/datasources.yml` at `/etc/grafana/provisioning/datasources/`,
   `grafana/dashboards.yml` at `/etc/grafana/provisioning/dashboards/`, and
   `grafana/dashboards/` at `/var/lib/grafana/dashboards` (read-only). Dashboards
   are reloaded every 60s and survive volume loss.
4. Run Loki + Promtail with the configs under `loki/`. Promtail needs the host
   Docker socket and `/var/log/nginx` mounted read-only; queries via the Loki
   datasource in Grafana.
5. Sentry events auto-tag `release` (git SHA) and `environment` (`NODE_ENV`)
   so they line up with Prometheus `external_labels`.

### Self-hosted Supabase

Set `FUNCTIONS_VERIFY_JWT=true` in your Supabase stack `.env` so the Edge
Functions gateway enforces JWT verification at the edge. App-internal logic
in this project runs on TanStack Start server functions (not Supabase Edge
Functions), so flipping this on does not break the app — and it closes the
unauthenticated-invoke hole on any custom edge functions you later deploy.

External monitor recommendations: UptimeRobot on `/api/public/healthz`,
Sentry for runtime errors, Grafana Cloud (or self-hosted) scraping
`/api/public/metrics`.

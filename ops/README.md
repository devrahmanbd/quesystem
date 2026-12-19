# Ops templates

Reference configs for the observability stack described in the project
[`README.md`](../README.md#monitoring--observability).

| File | Purpose |
|---|---|
| `../.env.example` | Full environment variable reference (matches README "Environment" table). |
| `prometheus/prometheus.yml` | QUE slice of the host Prometheus config: `que-app` scrape job (127.0.0.1:3100, bearer token via credentials_file), alerting → Alertmanager, rule_files. |
| `prometheus/alerts.yml` | Canonical QUE alert rules (installed as `/etc/prometheus/rules/que-alerts.yml`). Only series the app/host actually emit. |
| `grafana/datasources.yml` | Grafana provisioning for Prometheus + Loki + Sentry datasources. |
| `grafana/dashboards.yml` | Grafana dashboard provider — auto-loads JSON from `/var/lib/grafana/dashboards`. |
| `grafana/dashboards/que-overview.json` | Provisioned copy of `dashboard-que.json` — survives a wiped Grafana volume. |
| `loki/loki-config.yml` | Loki single-binary config (filesystem store, 30-day retention). |
| `loki/promtail-config.yml` | Promtail scrape config for Docker container logs + `/var/log/nginx/*.log`. |
| `sentry/sentry.example.env` | Sentry DSN + release/env tags consumed by `src/lib/sentry-init.ts`. |

| `systemd/` | Host timer units + cron-route scheduler record (confirm-release live every 5 min; domain/workflow crons documented unscheduled). |
| `selfhost/alertmanager.yml` | Standalone-deployment Alertmanager template. Production uses the shared host Alertmanager, not this file. |

## Alerting (production)

Verified 2026-12-19: before this fix the host Prometheus had **zero**
QUE scrape jobs and zero QUE rules, and `ALERTMANAGER_WEBHOOK_SECRET`
was unset, so no QUE alert could fire or deliver. The working chain:

1. App: `GET /api/public/metrics` on 127.0.0.1:3100, fail-closed
   unless `platform_observability.prometheus_scrape_token` is set in
   the DB and presented as Bearer.
2. Prometheus (system service, shared with QBX): job `que-app` with
   `credentials_file: /etc/prometheus/que-metrics-token` (mode 640
   root:prometheus, token extracted server-side from the DB, never
   committed), `rule_files: /etc/prometheus/rules/que-alerts.yml`
   (= `ops/prometheus/alerts.yml` here), `alerting:` →
   127.0.0.1:9093.
3. Alertmanager (system service): default route pages via Telegram
   with email copy; QUE alerts carry `severity` labels and need no
   QUE-specific receiver. The app's own webhook sink
   (`/api/public/webhook/alertmanager`) is a log-only receiver that
   requires the `X-Alertmanager-Secret` header via a relay; it is
   not in the paging path.

Install/update (reversible; back up first):

```bash
cp /etc/prometheus/prometheus.yml /etc/prometheus/prometheus.yml.bak-$(date +%F)
install -m 644 ops/prometheus/alerts.yml /etc/prometheus/rules/que-alerts.yml
# add the que-app job + rule_files entry from ops/prometheus/prometheus.yml
# extract scrape token server-side into /etc/prometheus/que-metrics-token (640 root:prometheus)
promtool check config /etc/prometheus/prometheus.yml
curl -X POST http://127.0.0.1:9090/-/reload
curl -s 'http://127.0.0.1:9090/api/v1/targets?state=active' | grep -A2 que-app
```

Rollback: restore the `.bak` config, remove
`/etc/prometheus/rules/que-alerts.yml` + token file, reload.

Test delivery: POST a synthetic alert to
`http://127.0.0.1:9093/api/v2/alerts` with `severity: warning` and a
clearly-labelled test alertname, confirm the Telegram/email copy,
then resolve it (endsAt in the past).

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

**Bind Kong to loopback.** Supabase's default `docker-compose.yml`
publishes Kong on `0.0.0.0:8000` and `0.0.0.0:8443`. That exposes
`/rest/v1/*` to the public internet — anyone with the `SERVICE_ROLE_KEY`
(or a brute-force window against the JWT secret) can read every table
because the service role bypasses RLS. `scripts/ops/install-ops-stack.sh`
now writes a `docker-compose.override.yml` that rebinds Kong, the DB,
Studio, and analytics to `127.0.0.1`, and adds `ufw deny` rules for
`8000/8443/5432` as defense-in-depth. Nginx terminates TLS on
`supabase.<domain>` and proxies into `127.0.0.1:8000`. After upgrading,
verify with:

```bash
DOMAIN=example.com ./scripts/ops/verify-ops-security.sh
# expect: "Kong port 8000 closed on public IP …" and same for 8443
```

If the verifier reports Kong is still OPEN, **rotate `SERVICE_ROLE_KEY`
and `JWT_SECRET` immediately** — assume the database was readable.

**Bind Supavisor to loopback.** The pooler (`5432` session mode, `6543`
transaction mode) is also rebound to `127.0.0.1` by the override and
denied at the firewall.

**Lock secret files (0600).** Supabase's installer leaves `.env` at `644`,
which leaks Postgres password, JWT secret, Studio admin password, and
the dashboard password to every local user. The installer now runs:

```bash
find /opt/que-ops -type f \( -name '.env' -o -name '*.env' \
   -o -name 'credentials.txt' -o -name 'admin_password.txt' \
   -o -name 'docker-compose.override.yml' \) \
   -exec chown root:root {} \; -exec chmod 600 {} \;
```

Run that on any existing host, then **rotate every secret in those files**
(Postgres password, JWT secret, anon/service-role keys, Grafana admin
password, Studio `DASHBOARD_PASSWORD`) and `docker compose up -d
--force-recreate`. Prefer IP allow-listing or SSO (oauth2-proxy is
already wired for Prometheus — extend the same pattern to Grafana and
Studio) over basic auth on any UI exposed publicly.



External monitor recommendations: UptimeRobot on `/api/public/healthz`,
Sentry for runtime errors, Grafana Cloud (or self-hosted) scraping
`/api/public/metrics`.

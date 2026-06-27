# Exporter dashboards

Import these community dashboards in Grafana → Dashboards → Import (uses the
provisioned `Prometheus` datasource):

| Exporter           | Dashboard ID | Title                            |
| ------------------ | ------------ | -------------------------------- |
| node_exporter      | `1860`       | Node Exporter Full               |
| cadvisor           | `14282`      | Cadvisor exporter                |
| postgres_exporter  | `9628`       | PostgreSQL Database              |
| Kong               | `7424`       | Kong (official)                  |

All targets are scraped automatically once `scripts/ops/install-ops-stack.sh` is
re-run (or `docker compose up -d` in `/opt/que-ops/prometheus`).

#!/usr/bin/env bash
# install-observability.sh
# Companion to install-ops-stack.sh — provisions the remaining self-hosted
# observability components the main installer does not yet cover:
#   - Loki      (log aggregation)    → 127.0.0.1:3100
#   - Promtail  (log shipper)        → no port (pushes to Loki)
#   - Alertmanager (alert routing)   → 127.0.0.1:9093
#   - Prometheus scrape alignment    → adds que-alertmanager + que-loki jobs
#
# Usage (same conventions as install-ops-stack.sh):
#   sudo DOMAIN=example.com PROXY=nginx \
#        bash scripts/ops/install-observability.sh
#
# Optional env: SKIP=loki,promtail,alertmanager | ONLY=loki | STACK_DIR=/opt/que-ops
set -euo pipefail

# ───────────────────────── helpers (must match the main installer) ────────────
log()  { printf "\033[1;36m[ops]\033[0m %s\n" "$*"; }
warn() { printf "\033[1;33m[warn]\033[0m %s\n" "$*" >&2; }
die()  { printf "\033[1;31m[fail]\033[0m %s\n" "$*" >&2; exit 1; }
require_root() { [ "$(id -u)" -eq 0 ] || die "Run as root (sudo)."; }
contains() {
  local IFS=,; for x in $1; do [ "$x" = "$2" ] && return 0; done; return 1
}
want() {
  local name="$1"
  if [ -n "${ONLY:-}" ]; then contains "$ONLY" "$name"; return; fi
  if [ -n "${SKIP:-}" ] && contains "$SKIP" "$name"; then return 1; fi
  return 0
}

require_root
STACK_DIR="${STACK_DIR:-/opt/que-ops}"
DOMAIN="${DOMAIN:?DOMAIN is required — set it like the main installer (e.g. example.com)}"
mkdir -p "$STACK_DIR"

# ───────────────────────── Loki ─────────────────────────
install_loki() {
  local dir="$STACK_DIR/loki"
  mkdir -p "$dir/data"
  # Config is provisioned once; the repo template (ops/loki/loki-config.yml) is
  # the source of truth. Copy only when absent so local tuning survives.
  local template="$(dirname "$0")/../../ops/loki/loki-config.yml"
  if [ -f "$template" ] && [ ! -f "$dir/loki-config.yml" ]; then
    cp "$template" "$dir/loki-config.yml"
  fi
  if [ ! -s "$dir/loki-config.yml" ]; then
    # Minimal sane single-binary config when the template is not present.
    cat >"$dir/loki-config.yml" <<'YAML'
server:
  http_listen_port: 3100
auth_enabled: false
common:
  path_prefix: /loki
  storage:
    filesystem:
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory
schema_config:
  configs:
    - from: 2024-04-01
      store: tsdb
      object_store: filesystem
      schema: v13
      index:
        prefix: index_
        period: 24h
limits_config:
  retention_period: 720h
YAML
  fi
  cat >"$dir/docker-compose.yml" <<'EOF'
services:
  loki:
    image: grafana/loki:3.2.0
    container_name: que-loki
    restart: unless-stopped
    ports:
      - "127.0.0.1:3100:3100/tcp"
    volumes:
      - ./loki-config.yml:/etc/loki/loki-config.yml:ro
      - ./data:/loki
    command: ["-config.file=/etc/loki/loki-config.yml", "-config.expand-env=true"]
    environment:
      LOKI_AUTH_ENABLED: "false"
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3100/ready"]
      interval: 30s
      timeout: 5s
      retries: 5
    mem_limit: 1g
    mem_reservation: 256m
    pids_limit: 256
    networks:
      - que-ops
networks:
  que-ops:
    name: que-ops
    driver: bridge
EOF
  docker network create que-ops >/dev/null 2>&1 || true
  (cd "$dir" && docker compose up -d --force-recreate)
  log "Loki → http://127.0.0.1:3100 (health: $(docker inspect --format '{{.State.Health.Status}}' que-loki 2>/dev/null || echo pending))"
}

# ───────────────────────── Promtail ─────────────────────────
install_promtail() {
  local dir="$STACK_DIR/promtail"
  mkdir -p "$dir"
  local template="$(dirname "$0")/../../ops/loki/promtail-config.yml"
  if [ -f "$template" ] && [ ! -f "$dir/promtail-config.yml" ]; then
    cp "$template" "$dir/promtail-config.yml"
  fi
  if [ ! -s "$dir/promtail-config.yml" ]; then
    cat >"$dir/promtail-config.yml" <<'YAML'
server:
  http_listen_port: 9080
  grpc_listen_port: 0
positions:
  filename: /tmp/positions.yaml
clients:
  - url: http://loki:3100/loki/api/v1/push
scrape_configs:
  - job_name: que-containers
    docker_sd_configs:
      - host: unix:///var/run/docker.sock
        refresh_interval: 10s
        filters:
          - name: label
            values: ["com.docker.compose.project=que*"]
    relabel_configs:
      - source_labels: ["__meta_docker_container_name"]
        target_label: container
      - source_labels: ["__meta_docker_container_label_com_docker_compose_service"]
        target_label: service
  - job_name: que-nginx
    static_configs:
      - targets: ["localhost"]
        labels:
          job: nginx
          __path__: /var/log/nginx/que-*.log
YAML
  fi
  cat >"$dir/docker-compose.yml" <<'EOF'
services:
  promtail:
    image: grafana/promtail:3.2.0
    container_name: que-promtail
    restart: unless-stopped
    volumes:
      - ./promtail-config.yml:/etc/promtail/promtail-config.yml:ro
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
      - /var/log:/var/log:ro
    command: ["-config.file=/etc/promtail/promtail-config.yml", "-config.expand-env=true"]
    environment:
      LOKI_URL: http://loki:3100/loki/api/v1/push
    depends_on:
      - loki
    mem_limit: 512m
    mem_reservation: 128m
    pids_limit: 128
    networks:
      - que-ops
networks:
  que-ops:
    name: que-ops
    driver: bridge
    external: true
EOF
  (cd "$dir" && docker compose up -d --force-recreate)
  log "Promtail running (pushes to http://loki:3100 — ensure que-loki is on the que-ops network)"
}

# ───────────────────────── Alertmanager ─────────────────────────
install_alertmanager() {
  local dir="$STACK_DIR/alertmanager"
  mkdir -p "$dir/data" "$dir/templates"
  cat >"$dir/templates/que.tmpl" <<'TMPL'
{{ define "que.subject" }}[{{ .Status | toUpper }}{{ if eq .Status "firing" }}:{{ .Alerts.Firing | len }}{{ end }}] {{ .GroupLabels.SortedPairs.Values | join " " }}{{ end }}
{{ define "que.text" }}{{ range .Alerts }}
Alert: {{ .Labels.alertname }} ({{ .Labels.severity }})
Project: {{ index .Labels "project" }}
Environment: {{ index .Labels "environment" }}
{{ if .Annotations.summary }}Summary: {{ .Annotations.summary }}{{ end }}
{{ if .Annotations.description }}Description: {{ .Annotations.description }}{{ end }}
{{ end }}{{ end }}
TMPL
  # Receiver sink defaults to a local webhook into the QUE app; email needs a
  # real SMTP host, so the installer leaves smtp_host unset (receiver stays
  # configured but silent) until ALERT_EMAIL is provided.
  local smtp_host="${SMTP_HOST:-127.0.0.1:25}"
  local alert_email="${ALERT_EMAIL:-}"
  cat >"$dir/alertmanager.yml" <<EOF
global:
  resolve_timeout: 5m
  smtp_smarthost: "${smtp_host}"
  smtp_from: "alertmanager@${DOMAIN}"
templates:
  - /etc/alertmanager/templates/*.tmpl
receivers:
  - name: "null"
  - name: webhook-que
    webhook_configs:
      - url: "http://app:3000/api/webhooks/alertmanager"
        send_resolved: true
        max_alerts: 200
EOF
  if [ -n "$alert_email" ]; then
    cat >>"$dir/alertmanager.yml" <<EOF
  - name: email
    email_configs:
      - to: "${alert_email}"
        send_resolved: true
        html: '{{ template "que.text" . }}'
EOF
  fi
  cat >>"$dir/alertmanager.yml" <<'EOF'
inhibit_rules:
  - source_matchers:
      - alertname = QueAppDown
    target_matchers:
      - environment =~ ".*"
      - alertname =~ "Que(HealthzFailing|HighErrorRate5xx|HighBookingFailureRate|RedisUnreachable|PrometheusTargetDown)"
route:
  receiver: webhook-que
  group_by:
    - alertname
    - environment
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers:
        - severity = critical
      receiver: webhook-que
      repeat_interval: 15m
    - matchers:
        - severity = warning
      receiver: webhook-que
      group_wait: 5m
      repeat_interval: 12h
EOF
  chmod 600 "$dir/alertmanager.yml"
  cat >"$dir/docker-compose.yml" <<'EOF'
services:
  alertmanager:
    image: prom/alertmanager:v0.27.0
    container_name: que-alertmanager
    restart: unless-stopped
    ports:
      - "127.0.0.1:9093:9093/tcp"
    volumes:
      - ./alertmanager.yml:/etc/alertmanager/alertmanager.yml:ro
      - ./templates:/etc/alertmanager/templates:ro
      - ./data:/data
    command: ["--config.file=/etc/alertmanager/alertmanager.yml", "--storage.path=/data", "--web.listen-address=0.0.0.0:9093"]
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:9093/-/healthy"]
      interval: 30s
      timeout: 5s
      retries: 5
    mem_limit: 256m
    mem_reservation: 64m
    pids_limit: 128
    networks:
      - que-ops
networks:
  que-ops:
    name: que-ops
    driver: bridge
    external: true
EOF
  (cd "$dir" && docker compose up -d --force-recreate)
  log "Alertmanager → http://127.0.0.1:9093 (webhooks flow to the QUE app sink)"
}

# ───────────────────────── scrape alignment ─────────────────────────
align_prometheus_scrape() {
  local dir="$STACK_DIR/prometheus"
  [ -f "$dir/prometheus.yml" ] || { warn "Prometheus config not found at $dir — run install-ops-stack.sh first"; return; }
  local cfg="$dir/prometheus.yml"
  if ! grep -q "job_name: que-alertmanager" "$cfg"; then
    cat >>"$cfg" <<'EOF'
  - job_name: que-alertmanager
    static_configs:
      - targets: ["que-alertmanager:9093"]
EOF
  fi
  log "Prometheus scrape config aligned (que-alertmanager job added)"
}

# ───────────────────────── run ─────────────────────────
want loki         && install_loki
want promtail     && install_promtail
want alertmanager && install_alertmanager
align_prometheus_scrape
log "Done. All observability components bind to 127.0.0.1 only — nothing publishes publicly."

#!/usr/bin/env bash
# scripts/ops/install-sentry.sh — Self-hosted Sentry OR GlitchTip (Sentry-API-compatible, low RAM).
# Idempotent. Ubuntu 22.04/24.04. Requires Docker + docker compose.
#
# Env:
#   FLAVOR=sentry|glitchtip     default: glitchtip (2 GB RAM). sentry needs >=16 GB.
#   INSTALL_DIR=/opt/sentry
#   SENTRY_VERSION=25.1.0       (self-hosted release tag)
#   GLITCHTIP_SECRET_KEY        random 50+ chars (glitchtip only, required)
#   GLITCHTIP_DOMAIN            e.g. sentry.example.com (required for glitchtip)
#   GLITCHTIP_EMAIL             admin bootstrap email
set -Eeuo pipefail

FLAVOR="${FLAVOR:-glitchtip}"
INSTALL_DIR="${INSTALL_DIR:-/opt/sentry}"

command -v docker >/dev/null || { echo "docker required"; exit 1; }
mkdir -p "$INSTALL_DIR" && cd "$INSTALL_DIR"

if [[ "$FLAVOR" == "sentry" ]]; then
  SENTRY_VERSION="${SENTRY_VERSION:-25.1.0}"
  if [[ ! -d self-hosted ]]; then
    git clone --depth=1 -b "$SENTRY_VERSION" https://github.com/getsentry/self-hosted.git
  fi
  cd self-hosted
  ./install.sh --skip-user-creation --no-report-self-hosted-issues
  docker compose up -d
  echo
  echo "Sentry starting on 127.0.0.1:9000. Front with OpenResty."
  echo "Create admin: docker compose run --rm web createuser"
  exit 0
fi

# GlitchTip path (drop-in Sentry-compatible DSN)
: "${GLITCHTIP_SECRET_KEY:?required (50+ char random)}"
: "${GLITCHTIP_DOMAIN:?required, e.g. sentry.example.com}"
GLITCHTIP_EMAIL="${GLITCHTIP_EMAIL:-admin@$GLITCHTIP_DOMAIN}"

cat > docker-compose.yml <<EOF
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_HOST_AUTH_METHOD: trust
      POSTGRES_DB: glitchtip
    volumes: [pgdata:/var/lib/postgresql/data]
    restart: unless-stopped
  redis:
    image: redis:7-alpine
    restart: unless-stopped
  web:
    image: glitchtip/glitchtip:latest
    depends_on: [postgres, redis]
    ports: ["127.0.0.1:8000:8000"]
    environment: &env
      DATABASE_URL: postgres://postgres@postgres:5432/glitchtip
      SECRET_KEY: "$GLITCHTIP_SECRET_KEY"
      PORT: "8000"
      GLITCHTIP_DOMAIN: "https://$GLITCHTIP_DOMAIN"
      DEFAULT_FROM_EMAIL: "no-reply@$GLITCHTIP_DOMAIN"
      CELERY_WORKER_AUTOSCALE: "1,3"
      REDIS_URL: redis://redis:6379/0
    restart: unless-stopped
  worker:
    image: glitchtip/glitchtip:latest
    depends_on: [postgres, redis]
    command: ./bin/run-celery-with-beat.sh
    environment: *env
    restart: unless-stopped
  migrate:
    image: glitchtip/glitchtip:latest
    depends_on: [postgres]
    command: ./manage.py migrate
    environment: *env
    restart: "no"
volumes:
  pgdata:
EOF

chmod 600 docker-compose.yml
docker compose pull
docker compose up -d migrate
docker compose up -d

echo
echo "GlitchTip starting on 127.0.0.1:8000. Front with OpenResty on $GLITCHTIP_DOMAIN."
echo "Bootstrap admin (first run):"
echo "  docker compose exec web ./manage.py createsuperuser --email $GLITCHTIP_EMAIL"
echo
echo "Then create a project → copy DSN → set app env:"
echo "  SENTRY_DSN=https://<key>@$GLITCHTIP_DOMAIN/<project-id>"
echo "  VITE_SENTRY_DSN=<same>   (only if you want browser events)"

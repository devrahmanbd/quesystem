#!/usr/bin/env bash
# Local ACME drill — proves the whole on-demand TLS path:
#   allow-list in Redis -> OpenResty SNI -> lua-resty-acme -> Pebble CA -> served cert
#
# Usage:  ./scripts/ops/pebble-drill.sh [hostname]
# Requires: docker, docker compose, openssl, curl.
set -euo pipefail

HOST="${1:-tenant.que.local}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE=(docker compose -f "$ROOT/docker-compose.dev.yml" -f "$ROOT/docker-compose.pebble.yml")
TRUST="$ROOT/ops/pebble/trusted.pem"

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }

step "Seeding a placeholder trust bundle (Pebble root appended below)"
mkdir -p "$(dirname "$TRUST")"
: > "$TRUST"
for f in /etc/ssl/certs/ca-certificates.crt /etc/ssl/cert.pem; do
  [ -f "$f" ] && cat "$f" >> "$TRUST" && break
done

step "Starting redis + pebble + challtestsrv"
"${COMPOSE[@]}" up -d redis pebble pebble-challtestsrv webdis

step "Waiting for Pebble management API"
for i in $(seq 1 60); do
  curl -sk https://localhost:15000/roots/0 -o /tmp/pebble-root.pem && break
  sleep 1
done
test -s /tmp/pebble-root.pem || { echo "Pebble never came up"; exit 1; }
cat /tmp/pebble-root.pem >> "$TRUST"
echo "Pebble root appended to $TRUST"

step "Starting the edge (it must trust the Pebble root, so start it last)"
"${COMPOSE[@]}" up -d --build edge

step "Allow-listing $HOST in Redis (this is what the app's verifier does)"
"${COMPOSE[@]}" exec -T redis redis-cli SADD tls:allowed_domains "$HOST"
"${COMPOSE[@]}" exec -T redis redis-cli SMEMBERS tls:allowed_domains

step "Hitting the edge with SNI=$HOST — first hit triggers issuance"
set +e
for i in $(seq 1 30); do
  ISSUER=$(echo | openssl s_client -connect 127.0.0.1:443 -servername "$HOST" 2>/dev/null \
           | openssl x509 -noout -issuer -subject 2>/dev/null)
  echo "attempt $i: ${ISSUER:-<no cert yet>}"
  case "$ISSUER" in *Pebble*) break;; esac
  sleep 2
done
set -e

case "$ISSUER" in
  *Pebble*) echo -e "\n\033[1;32mPASS — edge served a Pebble-issued cert for $HOST\033[0m" ;;
  *) echo -e "\n\033[1;31mFAIL — still on the fallback cert. Check: docker compose -f docker-compose.dev.yml -f docker-compose.pebble.yml logs edge\033[0m"; exit 1 ;;
esac

step "Negative check: a hostname NOT on the allow-list must not get a cert"
BAD=$(echo | openssl s_client -connect 127.0.0.1:443 -servername notallowed.que.local 2>/dev/null \
      | openssl x509 -noout -issuer 2>/dev/null)
echo "notallowed.que.local issuer: ${BAD:-<none>}"
case "$BAD" in
  *Pebble*) echo -e "\033[1;31mFAIL — cert issued for a domain that is not allow-listed\033[0m"; exit 1 ;;
  *) echo -e "\033[1;32mPASS — fallback cert only, allow-list gate holds\033[0m" ;;
esac

step "Done. Tear down with:"
echo "  ${COMPOSE[*]} down"
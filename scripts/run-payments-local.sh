#!/usr/bin/env bash
# Payments audit fixes — disposable-DB probe (H-2, H-6, M-1).
#
# Spins up a throwaway postgres:17 container, applies the fixture
# (pre-migration schema/policies/seed), then the REAL migration file,
# then the assertions. The container is removed on exit. Nothing here
# touches staging or production.
#
# Usage: SECURITY_TEST_TARGET=local bash scripts/run-payments-local.sh
set -euo pipefail

if [[ "${SECURITY_TEST_TARGET:-}" != "local" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=local for the disposable local payments test.' >&2
  exit 64
fi

docker_host="${P1_LOCAL_DOCKER_HOST:-${DOCKER_HOST:-}}"
if [[ -z "$docker_host" || "$docker_host" != unix://* ]]; then
  printf '%s\n' 'Refusing to run: P1_LOCAL_DOCKER_HOST or DOCKER_HOST must be a local Unix socket.' >&2
  exit 64
fi

container="${PAYMENTS_LOCAL_DB_CONTAINER:-que-payments-disposable}"
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fixture="$project_root/tests/security/payments-owner-guards.fixture.sql"
migration="$project_root/supabase/migrations/20261125061000_payments_owner_only_and_coupon_redemption.sql"
# WS21 merge dedupe: the wallet-ledger owner-only read policy is owned
# by the reporting migration, applied here in chain order before the
# payments migration — mirroring the merged repo chain.
ledger_migration="$project_root/supabase/migrations/20261125053000_wallet_ledger_owner_only_read.sql"
assertions="$project_root/tests/security/payments-owner-guards.local.sql"

for f in "$fixture" "$ledger_migration" "$migration" "$assertions"; do
  [[ -f "$f" ]] || { printf 'Missing file: %s\n' "$f" >&2; exit 69; }
done

export DOCKER_HOST="$docker_host"
docker rm -f "$container" >/dev/null 2>&1 || true
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

docker run -d --rm --name "$container" \
  -e POSTGRES_PASSWORD=payments-probe \
  -e POSTGRES_DB=payments_probe \
  postgres:17 >/dev/null

for _ in $(seq 1 60); do
  if docker exec "$container" pg_isready -U postgres -d payments_probe >/dev/null 2>&1 \
    && docker exec "$container" psql -U postgres -d payments_probe -Atqc 'select 1' >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec "$container" psql -U postgres -d payments_probe -Atqc 'select 1' >/dev/null 2>&1 \
  || { printf 'Disposable postgres did not become ready.\n' >&2; exit 69; }

export PGPASSWORD=payments-probe
psql_exec() {
  docker exec -i "$container" psql -U postgres -d payments_probe -v ON_ERROR_STOP=1 "$@"
}

psql_exec < "$fixture"
psql_exec < "$ledger_migration"
psql_exec < "$migration"
psql_exec < "$assertions"
printf 'Payments disposable-DB probe: PASS\n'

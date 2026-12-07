#!/usr/bin/env bash
# Real-Redis rate-limit integration verification (2026-11-28).
#
# Drives the REAL limiter (src/lib/rate-limit.server.ts +
# src/lib/adapters/cache.ts) against a REAL Redis through the
# adapter's REST seam. Gated: the test files skip unless the env
# below is provided, so the canonical unit suite never needs Redis.
#
# Disposable Redis used for the recorded 2026-11-28 run (throwaway
# containers on the dev server, removed afterwards; the host's own
# Redis on 127.0.0.1:6379 was NOT touched):
#   docker run -d --name qs-redis-it -p 127.0.0.1:6399:6379 redis:7-alpine
#   # Webdis (the adapter's "webdis" REST flavor) with a mounted
#   # config pointing at the disposable container:
#   #   {"redis_host":"qs-redis-it","redis_port":6379,...,"port":7379}
#   docker run -d --name qs-webdis-it --network <net> \
#     -p 127.0.0.1:7379:7379 -v /tmp/webdis.json:/etc/webdis.json \
#     nicolas/webdis:latest
#
# Usage:
#   REDIS_IT_REST_URL=http://127.0.0.1:7379 \
#   REDIS_IT_REST_TOKEN=<any-nonempty> REDIS_IT_REST_FLAVOR=webdis \
#   IT_ENV_FILE=/etc/que.env \   # optional: enables the Postgres-fallback
#                             # test against that Supabase (production env —
#                             # use only deliberately; staging is gone).
#   bash scripts/run-redis-rate-limit-it.sh
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH=/root/.bun/bin:$PATH

if [[ -z "${REDIS_IT_REST_URL:-}" ]]; then
  echo "REDIS_IT_REST_URL is not set — nothing to verify against." >&2
  exit 2
fi
export REDIS_IT_REST_TOKEN="${REDIS_IT_REST_TOKEN:-it-token}"
export REDIS_IT_REST_FLAVOR="${REDIS_IT_REST_FLAVOR:-webdis}"

if [[ -n "${IT_ENV_FILE:-}" ]]; then
  # Values are loaded, never printed (the file carries credentials).
  set -a
  # shellcheck disable=SC1090
  source <(grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$IT_ENV_FILE")
  set +a
  export IT_WITH_SUPABASE=1
fi

echo "== real-Redis limiter proofs =="
bun x vitest run tests/integration/redis-rate-limit.integration.test.ts
MAIN_EXIT=$?

echo "== both-stores-down fail-closed proof =="
IT_FAILCLOSED=1 bun x vitest run tests/integration/redis-rate-limit-failclosed.integration.test.ts
FC_EXIT=$?

echo "redis-it main exit: $MAIN_EXIT · fail-closed exit: $FC_EXIT"
[[ "$MAIN_EXIT" == "0" && "$FC_EXIT" == "0" ]]

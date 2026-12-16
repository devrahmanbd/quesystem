#!/usr/bin/env bash
set -euo pipefail
# Start the disposable local Supabase stack and verify fixtures.
# In the release gate, RUNNER_TEMP/GITHUB_ENV come from GitHub Actions.
# Locally (no GitHub variables) they default to a temp directory and a
# 0600 env file whose path is printed, so the same script is runnable
# outside CI:
#   bash scripts/ci/start-disposable-supabase.sh
#   QUE_QA_ENV_FILE=<printed path> bun run test:e2e:phase01
# "start" applies migrations from the repository to this machine's
# local Docker project. No linking, remote endpoint, or repository
# credentials are used; the stack is loopback-only.
RUNNER_TEMP="${RUNNER_TEMP:-$(mktemp -d)}"
export RUNNER_TEMP
if [[ -z "${GITHUB_ENV:-}" ]]; then
  GITHUB_ENV="${QUE_DISPOSABLE_ENV_FILE:-$RUNNER_TEMP/que-disposable.env}"
  export GITHUB_ENV
  : >"$GITHUB_ENV"
  chmod 600 "$GITHUB_ENV"
  echo "Disposable env file: $GITHUB_ENV"
fi
umask 077
docker info >/dev/null
supabase start >"$RUNNER_TEMP/que-supabase-start.log" 2>&1 || {
  echo "::error::Disposable Supabase failed to start or apply migrations."
  echo "----- supabase start log -----"
  cat "$RUNNER_TEMP/que-supabase-start.log"
  exit 1
}
supabase status -o json | bun scripts/ci/export-supabase-env.mjs
# Load the known keys individually as data, without evaluating the env file.
for name in SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY; do
  value="$(sed -n "s/^${name}=//p" "$GITHUB_ENV" | tail -1)"
  [[ -n "$value" ]] || { echo "::error::Missing local $name"; exit 1; }
  export "$name=$value"
done
bun run tests/scripts/seed-ci.ts

#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?GitHub runner temporary directory required}"
: "${GITHUB_ENV:?GitHub job environment file required}"

# "start" applies migrations from the repository to this runner's local Docker
# project. No linking, remote endpoint, or repository credentials are used.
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

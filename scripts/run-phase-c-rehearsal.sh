#!/usr/bin/env bash
# Full-chain migration rehearsal (TODO.md step 46).
#
# Boots a fresh disposable PostgreSQL (mock auth schema + the complete
# content-platform migration chain), runs EVERY SQL suite in order, then tears
# the cluster down. Exit 0 only if every suite passes.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PG_PHASEB_PORT:-54329}"
PSQL="psql -h 127.0.0.1 -p $PORT -U postgres -d phaseb -v ON_ERROR_STOP=1"

passed=0
failed=0

run_suite() {
  local spec="$1" file="$2" name="$3"
  local marker="${spec%%:*}" value="${spec##*:}"
  if $PSQL -c "SELECT set_config('$marker', '$value', false);" -f "$file" > /tmp/rehearsal-last.out 2>&1; then
    if grep -q "ROLLBACK" /tmp/rehearsal-last.out; then
      echo "PASS  $name"
      passed=$((passed + 1))
      return 0
    fi
  fi
  echo "FAIL  $name"
  grep -m1 "ERROR" /tmp/rehearsal-last.out || true
  failed=$((failed + 1))
  return 1
}

echo "── bootstrapping fresh cluster ──"
"$ROOT/scripts/dev-local-postgres.sh" stop >/dev/null 2>&1 || true
rm -rf /tmp/pg-phaseb
"$ROOT/scripts/dev-local-postgres.sh" boot || { echo "bootstrap failed" >&2; exit 1; }

echo "── running suites ──"
run_suite "p10.target_marker:p10-disposable" "$ROOT/tests/security/phase-b-content-roles.local.sql"          "Phase B roles authority"
run_suite "p11.target_marker:p11-disposable" "$ROOT/tests/security/phase-b-content-rls.local.sql"            "Phase B cross-tenant RLS"
run_suite "p12.target_marker:p12-disposable" "$ROOT/tests/security/phase-c-pages-canonical.local.sql"        "Phase C pages canonical"
run_suite "p13.target_marker:p13-disposable" "$ROOT/tests/security/phase-c-posts-taxonomies.local.sql"       "Phase C posts/taxonomies"
run_suite "p14.target_marker:p14-disposable" "$ROOT/tests/security/phase-c-redirects-menus-settings.local.sql" "Phase C redirects/menus/settings"
run_suite "p15.target_marker:p15-disposable" "$ROOT/tests/security/phase-c-post-operations.local.sql"        "Phase C post operations"
run_suite "p16.target_marker:p16-disposable" "$ROOT/tests/security/phase-c-search-integrity.local.sql"       "Phase C search/integrity"

echo "── teardown ──"
"$ROOT/scripts/dev-local-postgres.sh" stop >/dev/null 2>&1

echo "── rehearsal result: $passed passed, $failed failed ──"
[[ $failed -eq 0 ]]

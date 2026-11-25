#!/usr/bin/env bash
# Schema-fingerprint probe (Phase 7 proposal O1 / Phase 8 FS-5).
#
# Read-only drift detector: compares a target database's catalog against
# the committed per-migration signatures in
# scripts/schema-fingerprints/core-chain.txt and prints one verdict per
# migration — APPLIED / NOT-APPLIED / PARTIAL. This stack has no
# schema_migrations table, so catalog signatures are the only proof of
# applied state (the migration-apply pack's manual method, productized).
#
# The probe WRITES NOTHING: every check is a SELECT executed inside one
# READ ONLY transaction that is rolled back.
#
# Usage (pick exactly one target):
#   FINGERPRINT_CONTAINER=que-staging-supabase-db bash scripts/probe-schema-fingerprint.sh
#   FINGERPRINT_PSQL="psql -h host -U user -d db"  bash scripts/probe-schema-fingerprint.sh
#
# Exit codes: 0 = every migration APPLIED; 1 = drift (any NOT-APPLIED or
# PARTIAL); 2 = usage/probe error (no target, unreachable DB, bad output).
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SIG_FILE="${FINGERPRINT_SIGNATURES:-$ROOT/scripts/schema-fingerprints/core-chain.txt}"

if [[ ! -f "$SIG_FILE" ]]; then
  echo "probe error: signatures file not found: $SIG_FILE" >&2
  exit 2
fi
if [[ -n "${FINGERPRINT_CONTAINER:-}" && -n "${FINGERPRINT_PSQL:-}" ]]; then
  echo "probe error: set exactly one of FINGERPRINT_CONTAINER / FINGERPRINT_PSQL" >&2
  exit 2
fi
if [[ -z "${FINGERPRINT_CONTAINER:-}" && -z "${FINGERPRINT_PSQL:-}" ]]; then
  echo "probe error: no target — set FINGERPRINT_CONTAINER=<docker db container> or FINGERPRINT_PSQL='<psql command>'" >&2
  exit 2
fi

trim() { printf '%s' "$1" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'; }

# Build one read-only SQL batch from the signatures file. Each check emits
# "ID|ACTUAL" so results map back to migrations without ordering assumptions.
BATCH="$(mktemp)"
trap 'rm -f "$BATCH"' EXIT
{
  echo "BEGIN TRANSACTION READ ONLY;"
  while IFS='|' read -r id expected _desc sql; do
    id="$(trim "$id")"
    [[ -z "$id" || "$id" == \#* ]] && continue
    sql="$(trim "$sql" | sed -e 's/;$//')"
    echo "SELECT '$id' || '|' || COALESCE(($sql)::text, 'NULL');"
  done < "$SIG_FILE"
  echo "ROLLBACK;"
} > "$BATCH"

if [[ -n "${FINGERPRINT_CONTAINER:-}" ]]; then
  TARGET="container:$FINGERPRINT_CONTAINER"
  RAW="$(docker exec -i "$FINGERPRINT_CONTAINER" psql -U postgres -d postgres -Atq < "$BATCH" 2>&1)"
  RC=$?
else
  TARGET="psql:$FINGERPRINT_PSQL"
  # shellcheck disable=SC2086
  RAW="$($FINGERPRINT_PSQL -Atq < "$BATCH" 2>&1)"
  RC=$?
fi
if [[ $RC -ne 0 ]]; then
  echo "probe error: psql exited $RC against $TARGET" >&2
  echo "$RAW" >&2
  exit 2
fi

echo "== schema fingerprint probe $(date -u +%FT%TZ) =="
echo "target: $TARGET"
echo "signatures: $SIG_FILE"

DRIFT=0
while IFS='|' read -r id expected desc _sql; do
  id="$(trim "$id")"
  [[ -z "$id" || "$id" == \#* ]] && continue
  expected="$(trim "$expected")"
  desc="$(trim "$desc")"
  actual="$(echo "$RAW" | grep -E "^${id}\|" | tail -1 | cut -d'|' -f2)"
  if [[ -z "$actual" || "$actual" == "NULL" ]]; then
    echo "probe error: no result for migration $id" >&2
    exit 2
  fi
  if [[ "$actual" == "$expected" ]]; then
    verdict="APPLIED"
  elif [[ "$actual" == "0" ]]; then
    verdict="NOT-APPLIED"
    DRIFT=1
  else
    verdict="PARTIAL"
    DRIFT=1
  fi
  printf '%s  %-12s (%s/%s)  %s\n' "$id" "$verdict" "$actual" "$expected" "$desc"
done < "$SIG_FILE"

if [[ $DRIFT -ne 0 ]]; then
  echo "result: DRIFT — at least one migration is not fully applied"
  exit 1
fi
echo "result: IN SYNC — every signed migration is applied"
exit 0

#!/bin/bash
# check-tsc-baseline.sh — TypeScript regression gate.
#
# Runs the real compiler, preserves the full diagnostics, and fails when
# the error-site set grows beyond the committed baseline. The baseline is
# recorded evidence of pre-existing debt, not a pass: the diagnostic log
# is always written and the counts are always reported.
#
# Baseline: tests/baselines/tsc-error-sites.txt (sorted unique sites in
# raw `file(line,col): error TSxxxxx` format). Regenerating the baseline
# is a deliberate commit that must accompany the change that alters the
# site set; never regenerate it to silence a regression.
#
# Exit: 0 = no new error sites; 1 = regressions found; 2 = cannot verify.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASELINE="$ROOT/tests/baselines/tsc-error-sites.txt"
ARTIFACT_DIR="$ROOT/tests/.artifacts"
DIAG_LOG="$ARTIFACT_DIR/tsc-diagnostics.log"
TSC_BIN="$ROOT/node_modules/.bin/tsc"

fail_cannot_verify() { echo "TSC-BASELINE: CANNOT VERIFY: $1" >&2; exit 2; }

[ -x "$TSC_BIN" ] || fail_cannot_verify "tsc binary missing at $TSC_BIN (dependencies not installed?)"
[ -f "$BASELINE" ] || fail_cannot_verify "baseline file missing at $BASELINE"
mkdir -p "$ARTIFACT_DIR"

set +e
"$TSC_BIN" --noEmit > "$DIAG_LOG" 2>&1
TSC_EXIT=$?
set -e

NOW_SITES="$(mktemp)"
BASE_SORTED="$(mktemp)"
ADDED_FILE="$(mktemp)"
REMOVED_FILE="$(mktemp)"
trap 'rm -f "$NOW_SITES" "$BASE_SORTED" "$ADDED_FILE" "$REMOVED_FILE"' EXIT

# Raw-format site extraction only: full message strings vary with type
# display order and must never be compared.
grep -oE '^[^(]+\([0-9]+,[0-9]+\): error TS[0-9]+' "$DIAG_LOG" | LC_ALL=C sort -u > "$NOW_SITES" || true
LC_ALL=C sort -u "$BASELINE" > "$BASE_SORTED"

NOW_COUNT="$(wc -l < "$NOW_SITES" | tr -d ' ')"
BASE_COUNT="$(wc -l < "$BASE_SORTED" | tr -d ' ')"

if [ "$TSC_EXIT" -eq 0 ]; then
  if [ "$NOW_COUNT" -ne 0 ]; then
    fail_cannot_verify "tsc exited 0 but $NOW_COUNT error sites were extracted (parser mismatch?)"
  fi
  echo "TSC-BASELINE: PASS — compiler clean (0 sites; baseline had $BASE_COUNT and is stale, regenerate it)."
  exit 0
fi

# tsc failed: diagnostics must be present, or the run itself is suspect.
if [ "$NOW_COUNT" -eq 0 ]; then
  fail_cannot_verify "tsc exited $TSC_EXIT but no error sites were extracted — see $DIAG_LOG"
fi

LC_ALL=C comm -23 "$NOW_SITES" "$BASE_SORTED" > "$ADDED_FILE" || true
LC_ALL=C comm -13 "$NOW_SITES" "$BASE_SORTED" > "$REMOVED_FILE" || true
ADDED_COUNT="$(wc -l < "$ADDED_FILE" | tr -d ' ')"
REMOVED_COUNT="$(wc -l < "$REMOVED_FILE" | tr -d ' ')"

echo "TSC-BASELINE: baseline=$BASE_COUNT current=$NOW_COUNT added=$ADDED_COUNT removed=$REMOVED_COUNT (diagnostics: $DIAG_LOG)"
if [ "$REMOVED_COUNT" -gt 0 ]; then
  echo "TSC-BASELINE: NOTE — $REMOVED_COUNT baseline site(s) no longer error; regenerate the baseline with the fixing change."
fi
if [ "$ADDED_COUNT" -gt 0 ]; then
  echo "TSC-BASELINE: FAIL — $ADDED_COUNT new error site(s):"
  cat "$ADDED_FILE"
  exit 1
fi
echo "TSC-BASELINE: PASS — no new error sites."
exit 0

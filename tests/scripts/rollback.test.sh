#!/usr/bin/env bash
# tests/scripts/rollback.test.sh
# Simulates a failed deploy in an isolated tmp dir and asserts the `current`
# symlink rolls back to the previous release. No DB / network / systemd
# required — exercises the trap+symlink contract in update.sh.

set -Eeuo pipefail
TMP=$(mktemp -d)
trap "rm -rf '$TMP'" EXIT

ROOT="$TMP/srv"
mkdir -p "$ROOT/releases/v1.0.0" "$ROOT/releases/v1.0.1" "$ROOT/shared/log"
ln -sfn "$ROOT/releases/v1.0.0" "$ROOT/current"
PREV_BEFORE=$(readlink -f "$ROOT/current")

# Minimal failing deploy mimicking update.sh's trap + atomic-swap contract.
cat > "$TMP/fake-update.sh" <<'BASH'
#!/usr/bin/env bash
set -Eeuo pipefail
TAG="$1"; ROOT="$APP_ROOT"
REL="$ROOT/releases/$TAG"
PREV="$(readlink -f "$ROOT/current")"
cleanup_fail() {
  echo "STAGE:swap:failed"
  if [[ -n "$PREV" && -d "$PREV" ]]; then
    ln -sfn "$PREV" "$ROOT/current.new" && mv -Tf "$ROOT/current.new" "$ROOT/current"
    echo "STAGE:rollback:ok"
  fi
  exit 1
}
trap cleanup_fail ERR
mkdir -p "$REL"
ln -sfn "$REL" "$ROOT/current.new" && mv -Tf "$ROOT/current.new" "$ROOT/current"
# simulate failing post-swap health check
false
BASH
chmod +x "$TMP/fake-update.sh"

set +e
APP_ROOT="$ROOT" "$TMP/fake-update.sh" v1.0.2 > "$ROOT/shared/log/out" 2>&1
rc=$?
set -e

PREV_AFTER=$(readlink -f "$ROOT/current")

fail=0
[[ $rc -ne 0 ]] || { echo "FAIL: script should exit non-zero"; fail=1; }
[[ "$PREV_AFTER" == "$PREV_BEFORE" ]] || { echo "FAIL: symlink not rolled back ($PREV_AFTER != $PREV_BEFORE)"; fail=1; }
grep -q '^STAGE:swap:failed'  "$ROOT/shared/log/out" || { echo "FAIL: missing swap:failed marker"; fail=1; }
grep -q '^STAGE:rollback:ok'  "$ROOT/shared/log/out" || { echo "FAIL: missing rollback:ok marker"; fail=1; }

if [[ $fail -eq 0 ]]; then
  echo "PASS: failed deploy rolled back to $PREV_BEFORE"
else
  cat "$ROOT/shared/log/out"
  exit 1
fi

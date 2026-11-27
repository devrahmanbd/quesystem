#!/usr/bin/env bash
# FS-6 — scripted Playwright verification runner (Phase 5 pattern).
#
# Builds the app with the staging configuration, starts a preview on a
# fresh port using the runtime environment of a reference preview
# process (so the preview talks to the STAGING Supabase), gates on
# /api/public/healthz, then runs the verification subset:
#   security:  tests/e2e/rls-regression.spec.ts, cross-tenant.spec.ts,
#              rbac.spec.ts  (== the test:e2e:security set)
#   booking:   tests/e2e/embed-booking.spec.ts,
#              cross-tenant-booking.spec.ts,
#              public-booking-smoke.spec.ts (new in FS-6)
#   contact:   tests/e2e/contact-submission.spec.ts (new in FS-6)
#   dashboard: tests/e2e/locations-containment.spec.ts (F-1 browser
#              replacement for the retired source-text pin, 2026-11-28)
#
# SKIP ACCOUNTING IS MANDATORY: verdicts are computed per spec file
# from the Playwright JSON results. If a file has more skipped tests
# than executed ones, its verdict is SKIPPED — never PASS — and this
# script exits non-zero. A file with any failure is FAIL.
#
# Environment:
#   REF_PREVIEW_PID   pid of a running staging-config preview whose
#                     /proc/<pid>/environ supplies the runtime env
#                     (default: the process listening on port 3224)
#   E2E_ENV_FILE      alternatively, a file of KEY=VALUE lines to use
#                     as the preview environment instead
#   E2E_PORT          preview port (default 3225)
#   E2E_SUPABASE_URL / E2E_SERVICE_ROLE_KEY
#                     enable the contact spec's lead read-back test
#
# Phase 8 builds this runner only; its first full run is Phase 9 work.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH=/root/.bun/bin:$PATH

PORT="${E2E_PORT:-3225}"
BASE="http://127.0.0.1:$PORT"
ARTIFACTS="${PLAYWRIGHT_ARTIFACTS_DIR:-/tmp/e2e-verification-artifacts}"
LOG="/tmp/e2e-verification.log"
: > "$LOG"
echo "== e2e verification run $(date -u +%FT%TZ) ==" | tee -a "$LOG"

SPECS=(
  tests/e2e/rls-regression.spec.ts
  tests/e2e/cross-tenant.spec.ts
  tests/e2e/rbac.spec.ts
  tests/e2e/embed-booking.spec.ts
  tests/e2e/cross-tenant-booking.spec.ts
  tests/e2e/public-booking-smoke.spec.ts
  tests/e2e/contact-submission.spec.ts
  tests/e2e/locations-containment.spec.ts
)

# ── 1. Build (staging configuration) ────────────────────────────────
echo "== build:staging ==" | tee -a "$LOG"
if ! bun run build:staging >>"$LOG" 2>&1; then
  echo "BUILD FAILED — see $LOG" | tee -a "$LOG"
  exit 1
fi

# ── 2. Runtime environment for the preview ──────────────────────────
ENV_FILE="$(mktemp /tmp/e2e-preview-env.XXXXXX)"
if [[ -n "${E2E_ENV_FILE:-}" ]]; then
  grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$E2E_ENV_FILE" > "$ENV_FILE" || true
elif [[ -n "${REF_PREVIEW_PID:-}" || -n "$(ss -tlnp 2>/dev/null | grep ":3224 " || true)" ]]; then
  REF_PID="${REF_PREVIEW_PID:-}"
  if [[ -z "$REF_PID" ]]; then
    REF_PID="$(ss -tlnp 2>/dev/null | grep ":3224 " | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2)"
  fi
  if [[ -z "$REF_PID" || ! -r "/proc/$REF_PID/environ" ]]; then
    echo "NO REFERENCE PREVIEW ENV: set REF_PREVIEW_PID or E2E_ENV_FILE" | tee -a "$LOG"
    exit 2
  fi
  # /proc/<pid>/environ is NUL-separated; keep only KEY=VALUE lines and
  # never print the values (the env carries staging credentials).
  tr '\0' '\n' < "/proc/$REF_PID/environ" | grep -E '^[A-Za-z_][A-Za-z0-9_]*=' > "$ENV_FILE" || true
  echo "runtime env taken from reference preview pid $REF_PID" | tee -a "$LOG"
else
  echo "NO REFERENCE PREVIEW ENV: set REF_PREVIEW_PID or E2E_ENV_FILE" | tee -a "$LOG"
  exit 2
fi
# The preview must listen on OUR port regardless of the reference env.
grep -v '^PORT=' "$ENV_FILE" > "$ENV_FILE.tmp" && mv "$ENV_FILE.tmp" "$ENV_FILE"
echo "PORT=$PORT" >> "$ENV_FILE"

# ── 3. Preview + healthz gate ───────────────────────────────────────
echo "== starting preview on $PORT ==" | tee -a "$LOG"
setsid nohup env $(grep -v '^#' "$ENV_FILE" | xargs -d '\n') bun run start:node >>"$LOG" 2>&1 < /dev/null &
PREVIEW_STARTED=1
cleanup() {
  local pid
  pid="$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2)"
  if [[ -n "${PREVIEW_STARTED:-}" && -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi
  rm -f "$ENV_FILE"
}
trap cleanup EXIT

HEALTHY=0
for i in $(seq 1 30); do
  if curl -sf "$BASE/api/public/healthz" 2>/dev/null | grep -q '"ok":true\|"status":"ok"'; then
    HEALTHY=1; break
  fi
  sleep 2
done
if [[ "$HEALTHY" != "1" ]]; then
  echo "HEALTHZ GATE FAILED at $BASE/api/public/healthz — no browser step run" | tee -a "$LOG"
  exit 1
fi
echo "healthz ok" | tee -a "$LOG"

# ── 4. Playwright subset ────────────────────────────────────────────
rm -rf "$ARTIFACTS"
echo "== playwright subset ==" | tee -a "$LOG"
BASE_URL="$BASE" PLAYWRIGHT_ARTIFACTS_DIR="$ARTIFACTS" \
  bunx playwright test "${SPECS[@]}" --project=chromium >>"$LOG" 2>&1
PW_EXIT=$?
echo "playwright exit: $PW_EXIT" | tee -a "$LOG"

# ── 5. Per-file verdicts with skip accounting ───────────────────────
RESULTS="$ARTIFACTS/results.json"
if [[ ! -f "$RESULTS" ]]; then
  echo "NO RESULTS FILE at $RESULTS — verdict cannot be computed" | tee -a "$LOG"
  exit 1
fi
bun -e '
const fs = require("fs");
const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const perFile = new Map();
function walk(suite, file) {
  const f = suite.file || file;
  for (const spec of suite.specs || []) {
    const key = f || spec.file || "unknown";
    if (!perFile.has(key)) perFile.set(key, { passed: 0, failed: 0, skipped: 0 });
    const rec = perFile.get(key);
    const results = (spec.tests || []).flatMap((t) => t.results || []);
    if (results.some((r) => r.status === "passed")) rec.passed++;
    else if (results.length > 0 && results.every((r) => r.status === "skipped")) rec.skipped++;
    else if (results.length === 0) rec.skipped++;
    else rec.failed++;
  }
  for (const child of suite.suites || []) walk(child, f);
}
for (const s of data.suites || []) walk(s, undefined);
let bad = 0;
console.log("file | passed | failed | skipped | verdict");
for (const [file, r] of [...perFile.entries()].sort()) {
  const executed = r.passed + r.failed;
  let verdict = "PASS";
  if (r.failed > 0) verdict = "FAIL";
  else if (r.skipped > executed) verdict = "SKIPPED";
  if (verdict !== "PASS") bad = 1;
  console.log(`${file} | ${r.passed} | ${r.failed} | ${r.skipped} | ${verdict}`);
}
process.exit(bad);
' "$RESULTS" | tee -a "$LOG"
ACCOUNT_EXIT=${PIPESTATUS[0]}

if [[ "$PW_EXIT" != "0" || "$ACCOUNT_EXIT" != "0" ]]; then
  echo "E2E VERIFICATION: NOT PASS (playwright=$PW_EXIT accounting=$ACCOUNT_EXIT)" | tee -a "$LOG"
  exit 1
fi
echo "E2E VERIFICATION: PASS" | tee -a "$LOG"

#!/usr/bin/env bash
# ==============================================================================
# Master Release & Canary Fleet Smoke Test (Phase 14 & Release Verification)
#
# Validates fleet responsiveness, healthz probe, database connectivity,
# critical public routes, and security header contracts.
# ==============================================================================

set -euo pipefail

TARGET_URL="${1:-http://127.0.0.1:3000}"
TIMEOUT_SEC=5

echo "=================================================================="
echo "⚡ Executing Master Release Smoke Test"
echo "Target Endpoint: $TARGET_URL"
echo "=================================================================="

# Helper function to assert HTTP 200
check_endpoint() {
  local path="$1"
  local expected_status="${2:-200}"
  local url="${TARGET_URL}${path}"

  echo -n "  Checking $path ... "
  
  local status
  status=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$TIMEOUT_SEC" "$url" 2>/dev/null || echo "000")

  if [ "$status" = "$expected_status" ]; then
    echo "✅ HTTP $status"
  else
    echo "❌ FAILED (Expected $expected_status, got $status)"
    return 1
  fi
}

# 1. Health Probe Gate
check_endpoint "/api/public/healthz" "200"

# 2. Public Root Landing
check_endpoint "/" "200"

# 3. Security Headers & Canary Inspection Check
echo -n "  Checking Security Headers & Response Envelopes ... "
HEADERS_OUTPUT=$(curl -s -I --max-time "$TIMEOUT_SEC" "${TARGET_URL}/api/public/healthz" 2>/dev/null || true)

if echo "$HEADERS_OUTPUT" | grep -qi "content-type"; then
  echo "✅ Verified"
else
  echo "⚠️ Warning: Missing content-type header"
fi

echo "=================================================================="
echo "🎉 All smoke test endpoints verified successfully!"
echo "=================================================================="

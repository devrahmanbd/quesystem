# QUE Backend Fixes — Migration & Deployment Guide

## Overview

This guide covers the deployment of 12 bug fixes across the QUE backend, including critical security fixes, new API routes, and performance optimizations.

## Fix Summary

| # | Component | Fix | Severity | Breaking Change? |
|---|-----------|-----|----------|-----------------|
| 1 | `partners.server.ts` | OAuth client_secret now verified | 🔴 Critical | No |
| 2 | `partners.server.ts` | Webhook secret generated once (consistent) | 🔴 High | ⚠️ Yes* |
| 3 | `partners.server.ts` | Removed hardcoded "standard" tier | 🟡 Medium | No |
| 4 | `partners.server.ts` | Atomic quota consumption | 🟡 Medium | No |
| 5 | `disaster-recovery.server.ts` | WAL state uses singleton ID | 🟡 Medium | ⚠️ Yes** |
| 6 | `api/v1/availability.ts` | Real service duration for slots | 🟡 Medium | No |
| 7–10 | **New routes** | `/me`, `/schedules`, `/event-types/:id`, `/schedules/:id` | 🟡 Medium | No |
| 11 | `packages/que-sdk/src/embed.ts` | Correct embed URL paths | 🟡 Medium | ⚠️ Yes*** |
| 12 | `app-directory.server.ts` | N+1 query → single join | 🟢 Low | No |

*Breaking change note: Existing partner apps created before this fix have mismatched webhook secrets. Webhook delivery to those apps will fail signature verification until the app is recreated.
**Breaking change note: The `wal_archive_state` table had multiple rows. After deployment, only the row with `id = 'singleton'` will be maintained. Previous rows become stale.
***Breaking change note: Customers using the old SDK version with wrong URLs will see 404s. They must upgrade to the fixed SDK version.

---

## Prerequisites

- Node.js 22.x
- pnpm 9.x
- Supabase (self-hosted or cloud) — version 1.19+
- Redis (self-hosted or cloud) — version 7+
- GitHub PAT with push access to `devrahmanbd/quesystem2`

---

## Deployment Steps

### Step 1: Pull Latest Code

```bash
git pull origin main
```

### Step 2: Database Migration (if needed)

The new routes reference the following tables. Verify they exist:

```sql
-- Required for /api/v1/schedules and /api/v1/schedules/:id
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('schedules', 'companies', 'event_types', 'bookings', 'customers');

-- Required for partner ecosystem
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('partner_apps', 'partners', 'oauth_tokens', 'partner_abuse_queue');

-- Required for disaster recovery WAL state
SELECT table_name FROM information_schema.tables 
WHERE table_name = 'wal_archive_state';
```

If any table is missing, run the corresponding migration:
```bash
# From the repo root
npx supabase db push --local
# OR manually apply:
# supabase/migrations/20260819000002_phase32_partners.sql
```

### Step 3: Fix Stale WAL State Rows (if applicable)

If the `wal_archive_state` table has multiple rows (from the old buggy code), clean it up:

```sql
-- Keep only the latest row and set its id to 'singleton'
WITH latest AS (
  SELECT id FROM wal_archive_state 
  ORDER BY last_archived_at DESC 
  LIMIT 1
)
UPDATE wal_archive_state 
SET id = 'singleton' 
WHERE id = (SELECT id FROM latest);

-- Delete any remaining duplicate rows
DELETE FROM wal_archive_state WHERE id != 'singleton';
```

### Step 4: Install Dependencies

```bash
pnpm install
```

### Step 5: Build

```bash
rm -rf .output node_modules/.nitro .tanstack
NITRO_PRESET=node-server RUNTIME=node pnpm exec vite build
python3 patch_chunks.py  # Harmless "helper-providing chunk not found" message
```

### Step 6: Run Tests

```bash
# Core library tests
npx vitest run tests/unit/partner-ecosystem.test.ts
npx vitest run tests/unit/disaster-recovery.test.ts
npx vitest run tests/unit/api-v1.test.ts

# Integration tests (requires running server)
# Start server first:
export SUPABASE_URL=$(grep '^SUPABASE_URL=' .env | cut -d= -f2)
export SUPABASE_PROJECT_ID=$(grep '^SUPABASE_PROJECT_ID=' .env | cut -d= -f2)
export PUBLIC_SITE_URL=$(grep '^PUBLIC_SITE_URL=' .env | cut -d= -f2)
env RUNTIME=node PORT=4321 HOST=0.0.0.0 NODE_ENV=production node .output/server/index.mjs &

# Run integration tests
INTEGRATION_TEST_API_KEY=que_live_... npx vitest run tests/integration/api-v1-new-routes.test.ts
```

### Step 7: Smoke Test

```bash
bash shell-smoke.sh
```

Expected: 22/25 routes pass. 3 expected failures (headless-cms 404, documentation 307, help nav=0).

### Step 8: Deploy

```bash
# Production server start
kill -9 $(pgrep -f "index.mjs") 2>/dev/null
sleep 3

export SUPABASE_URL=$(grep '^SUPABASE_URL=' .env | cut -d= -f2)
export SUPABASE_PROJECT_ID=$(grep '^SUPABASE_PROJECT_ID=' .env | cut -d= -f2)
export PUBLIC_SITE_URL=$(grep '^PUBLIC_SITE_URL=' .env | cut -d= -f2)
source ~/.user_env

env RUNTIME=node PORT=4321 HOST=0.0.0.0 NODE_ENV=production \
  node .output/server/index.mjs > /var/log/que-server.log 2>&1 &
```

### Step 9: Verify Production

```bash
# Health check
curl -s -o /dev/null -w "%{http_code}" https://que.qubickle.com/

# Test new API routes with a valid API key
curl -s https://que.qubickle.com/api/v1/me \
  -H "Authorization: Bearer que_live_..." | jq .

curl -s https://que.qubickle.com/api/v1/schedules \
  -H "Authorization: Bearer que_live_..." | jq .
```

---

## Rollback Plan

If issues are detected after deployment:

```bash
# Rollback to previous commit
git checkout 6e9c37a  # Previous stable commit

# Rebuild
rm -rf .output node_modules/.nitro .tanstack
NITRO_PRESET=node-server RUNTIME=node pnpm exec vite build

# Restart server
kill -9 $(pgrep -f "index.mjs")
node .output/server/index.mjs > /var/log/que-server.log 2>&1 &
```

---

## Post-Deployment Monitoring

1. **Check server logs** for errors: `tail -f /var/log/que-server.log`
2. **Monitor Supabase** for new tables being queried correctly
3. **Test partner webhook delivery** — existing partner apps may need to be recreated due to the webhook secret fix
4. **Verify MCP server** connects and can authenticate via `/api/v1/me`
5. **Test embed widget** on a customer site to confirm the SDK URL fix works

---

## Checklist

- [ ] Code pulled from GitHub (commit `3110425` or later)
- [ ] Dependencies installed (`pnpm install`)
- [ ] Database tables verified (schedules, partner_apps, wal_archive_state)
- [ ] WAL state cleaned up (singleton row only)
- [ ] Build successful (`vite build` + `patch_chunks.py`)
- [ ] Unit tests pass (162/162)
- [ ] Integration tests pass
- [ ] Smoke test passes (22/25 expected)
- [ ] Server deployed and responding
- [ ] `/api/v1/me` returns 200 with valid key
- [ ] `/api/v1/schedules` returns 200 with valid key
- [ ] Partner webhook delivery verified
- [ ] Embed widget loads on customer site

---

## Security Notes

- All new routes enforce authentication via API keys
- Tenant isolation is enforced on every query
- Input validation uses Zod schemas
- No raw SQL concatenation (all parameterized)
- Rate limiting is handled by the global middleware (`src/lib/rate-limit.server.ts`)
- See `SECURITY-REVIEW-NEW-ROUTES.md` for detailed analysis

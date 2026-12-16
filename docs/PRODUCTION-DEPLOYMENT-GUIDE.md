# QUE Production Deployment Guide

> **Status note (2026-12-07):** production operations now run through
> [`PERMANENT-HOSTING-RUNBOOK.md`](./PERMANENT-HOSTING-RUNBOOK.md) and the
> manual `deploy.yml` workflow. This guide is retained for reference;
> its manual-restart section (Option C) is legacy — prefer `systemctl`
> or the deploy workflow, never `kill -9` on the production process.
> The Supabase host below is QUE's own `quebase.qubickle.com`, not
> ShieldGate's `supabase.qubickle.com` (whose REST endpoint is retired).
**Target server:** 88.99.250.99 (que.qubickle.com)  
**Stack:** Self-hosted Ubuntu, Node.js 22, pnpm, Supabase (separate host)  
**Date:** August 21, 2026
**Commit to deploy:** latest verified `main` revision

---

## What This Deployment Fixes

| Issue | Symptom | Fix |
|-------|---------|-----|
| React hydration error #418 | Dashboard crashes on load | Fixed `dataset["data-motion"]` invalid property name |
| `/api/public/track` 400 errors | Analytics events rejected | Added `SUPABASE_PUBLISHABLE_KEY` env var |
| Super-admin escalation | All users get admin access | Email whitelist + DB migration |
| Missing auth on admin functions | Unauthorized access to admin features | Added `requireSupabaseAuth` middleware |
| Missing rate limits on API v1 | 4 endpoints unprotected | Added per-endpoint rate limiting |
| WCAG contrast failures | Text too dim to read | Improved contrast ratios |
| Fresh account stuck on workspace access | New owner remains on “workspace not ready” after company creation | Owner-role bootstrap + role derivation fallback |
| Analytics console spam | Repeated `/api/public/track` 400 responses | Safely strips the analytics emitter’s internal `props` metadata |
| Fresh Docker build fails or returns SSR 500 | Bun 1.1 lockfile incompatibility or Rolldown/Nitro SSR cycle | Pinned Node 22 + pnpm 9 image, conditional cycle patch, and generated-output verifier |

---

## Prerequisites (verify on production server)

```bash
node -v        # Must be 22.x
pnpm -v        # Must be 9.x
git --version  # Must have access to devrahmanbd/quesystem2
```

---

## Step 1: Pull Latest Code

```bash
# Navigate to your app directory (adjust path as needed)
cd /opt/quesystem2  # or /home/que/quesystem2, wherever it's deployed

# Pull the latest changes without creating an unintended merge commit
git pull --ff-only origin main

# Verify we got the right commit
git log --oneline -3
# Should show: b02c699 fix: resolve hydration error and track endpoint, or later
```

---

## Step 2: Install Dependencies

```bash
pnpm install --frozen-lockfile
```

---

## Step 3: Update Environment Variables

**CRITICAL:** The `.env` file must include `SUPABASE_PUBLISHABLE_KEY` (without the `VITE_` prefix). This is required for the `/api/public/track` endpoint.

```bash
# Check if the key exists
grep "SUPABASE_PUBLISHABLE_KEY" .env

# If it's missing, add it (same value as VITE_SUPABASE_PUBLISHABLE_KEY)
echo "SUPABASE_PUBLISHABLE_KEY=REDACTED" >> .env
```

**Note:** The git-pulled `.env` should already contain this key (it was added in commit `b02c699`). Verify it's there.

---

## Step 4: Clean Build Cache

```bash
rm -rf .output
rm -rf node_modules/.nitro
rm -rf .tanstack
```

---

## Step 5: Clean, verified Node build

```bash
pnpm run build:production
```

**Expected output:** Vite build output followed by `[verify-nitro-ssr] verified ...`. A no-op patch message is normal when current generated chunks do not contain the vulnerable pattern.

---

The production build includes both the conditional `patch_chunks.py` compatibility repair and `scripts/verify-nitro-ssr.mjs`; do **not** run an unverified ad-hoc patch after the build.

---

## Step 6: Restart the Server

The exact command depends on how your production server manages the process. Choose ONE of the following:

### Option A: PM2 (recommended if already installed)

```bash
pm2 restart que
# or
pm2 restart all
```

### Option B: Systemd (**recommended for permanent hosting**)

```bash
systemctl restart que
```

For a reboot-safe, automatically supervised installation, use the full procedure in [`PERMANENT-HOSTING-RUNBOOK.md`](./PERMANENT-HOSTING-RUNBOOK.md) and install `deploy/que.service.example` as `/etc/systemd/system/que.service`.

### Option C: Manual restart (kill + start)

```bash
# Kill the old process
kill -9 $(pgrep -f "index.mjs") 2>/dev/null

# Start the new one with all required env vars
export SUPABASE_URL="https://quebase.qubickle.com"
export SUPABASE_PROJECT_ID="quebase"
export SUPABASE_PUBLISHABLE_KEY="REDACTED"
export VITE_SUPABASE_URL="$SUPABASE_URL"
export VITE_SUPABASE_PUBLISHABLE_KEY="$SUPABASE_PUBLISHABLE_KEY"
export VITE_SUPABASE_PROJECT_ID="qubickle"
export PUBLIC_SITE_URL="https://que.qubickle.com"

nohup env RUNTIME=node PORT=4321 HOST=0.0.0.0 NODE_ENV=production \
  SUPABASE_URL="$SUPABASE_URL" \
  SUPABASE_PROJECT_ID="$SUPABASE_PROJECT_ID" \
  SUPABASE_PUBLISHABLE_KEY="$SUPABASE_PUBLISHABLE_KEY" \
  VITE_SUPABASE_URL="$VITE_SUPABASE_URL" \
  VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" \
  VITE_SUPABASE_PROJECT_ID="$VITE_SUPABASE_PROJECT_ID" \
  PUBLIC_SITE_URL="$PUBLIC_SITE_URL" \
  node $(pwd)/.output/server/index.mjs > /var/log/que-server.log 2>&1 &
```

### Option D: Docker (if using docker-compose)

```bash
docker compose down
docker compose up -d --build
```

---

## Step 7: Apply Database Migration (IMPORTANT)

**This is critical for the super-admin security fix.** Run this SQL against your Supabase database:

```sql
-- Run in Supabase SQL Editor or via psql
-- File: supabase/migrations/20260819000012_security_superadmin_fix.sql

-- 1. Revoke anon access to has_role
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, TEXT) FROM anon;

-- 2. Create admin whitelist table
CREATE TABLE IF NOT EXISTS public.admin_whitelist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by TEXT DEFAULT 'migration'
);

-- 3. Insert whitelisted admin emails
INSERT INTO public.admin_whitelist (email) VALUES
  ('admin@qubickle.com'),
  ('devrahmanbd@gmail.com')
ON CONFLICT (email) DO NOTHING;

-- 4. Create BEFORE INSERT trigger to block non-whitelisted super_admin
CREATE OR REPLACE FUNCTION public.check_superadmin_insert()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'super_admin' THEN
    IF NOT EXISTS (SELECT 1 FROM public.admin_whitelist WHERE email = (
      SELECT email FROM auth.users WHERE id = NEW.user_id
    )) THEN
      RAISE EXCEPTION 'Email % is not whitelisted for super_admin role', NEW.user_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS enforce_superadmin_whitelist_insert ON public.user_roles;
CREATE TRIGGER enforce_superadmin_whitelist_insert
  BEFORE INSERT ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.check_superadmin_insert();

-- 5. Create BEFORE UPDATE trigger to prevent role escalation
CREATE OR REPLACE FUNCTION public.check_superadmin_update()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'super_admin' AND OLD.role != 'super_admin' THEN
    IF NOT EXISTS (SELECT 1 FROM public.admin_whitelist WHERE email = (
      SELECT email FROM auth.users WHERE id = NEW.user_id
    )) THEN
      RAISE EXCEPTION 'Email % is not whitelisted for super_admin role', NEW.user_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS enforce_superadmin_whitelist_update ON public.user_roles;
CREATE TRIGGER enforce_superadmin_whitelist_update
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.check_superadmin_update();

-- 6. Remove super_admin from non-whitelisted users (cleanup)
DELETE FROM public.user_roles 
WHERE role = 'super_admin' 
  AND user_id NOT IN (
    SELECT id FROM auth.users WHERE email IN (SELECT email FROM public.admin_whitelist)
  );

-- 7. Add RLS deny-write policy (blocks all authenticated users from writing to user_roles)
DROP POLICY IF EXISTS "deny_all_authenticated_write" ON public.user_roles;
CREATE POLICY "deny_all_authenticated_write" ON public.user_roles
  FOR ALL TO authenticated
  USING (false)
  WITH CHECK (false);
```

---

## Step 8: Verify Other Services Are Unaffected

Since your server hosts other services, verify they're still running:

```bash
# Check that other services are still up (adjust commands to your setup)
systemctl list-units --type=service --state=running
docker ps  # if using Docker for other services
nginx -t   # if nginx is the reverse proxy
```

**The QUE deployment should NOT affect:**
- Nginx configuration (unless you changed the QUE port)
- Other Docker containers
- Other systemd services
- Redis, Postgres, or Supabase on the same machine

---

## Step 9: Verification Tests

Run these from ANY machine (not necessarily the production server):

```bash
# 1. Health check
curl -s https://que.qubickle.com/api/public/healthz
# Expected: {"status":"ok",...}

# 2. Homepage loads
curl -s -o /dev/null -w "%{http_code}" https://que.qubickle.com/
# Expected: 200

# 3. Dashboard redirect (unauthenticated → 404-style page)
curl -s -o /dev/null -w "%{http_code}" https://que.qubickle.com/dashboard
# Expected: 200 (shows not-found page, not dashboard content)

# 4. Auth page loads
curl -s -o /dev/null -w "%{http_code}" https://que.qubickle.com/auth
# Expected: 200

# 5. Track endpoint accepts events
curl -s -o /dev/null -w "%{http_code}" -X POST \
  -H "Content-Type: application/json" \
  -H "Origin: https://que.qubickle.com" \
  -H "Host: que.qubickle.com" \
  -d '{"session_id":"test12345abc","event_type":"page_view","path":"/"}' \
  https://que.qubickle.com/api/public/track
# Expected: 204

# 6. API v1 requires auth
curl -s -o /dev/null -w "%{http_code}" https://que.qubickle.com/api/v1/me
# Expected: 401

# 7. Marketing lead endpoint works
curl -s -o /dev/null -w "%{http_code}" -X POST \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","company":"Test Corp"}' \
  https://que.qubickle.com/api/public/lead
# Expected: 201 or 429 (rate limited)

# 8. All marketing pages load
for page in features why-que solutions pricing docs resources contact security; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://que.qubickle.com/$page")
  echo "/$page → $code"
done
# All should be 200

# 9. JS bundles load (critical for hydration fix)
curl -s https://que.qubickle.com/ | grep -oP '/assets/index-[^"]+\.js' | head -1 | while read asset; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://que.qubickle.com$asset")
  echo "$asset → $code"
done
# Expected: 200
```

---

## Rollback (if something goes wrong)

```bash
# If using PM2
pm2 restart que --update-env

# If using git (revert to previous commit)
git checkout <previous-commit-hash>
pnpm install --frozen-lockfile
rm -rf .output node_modules/.nitro .tanstack
pnpm run build:production
# Then restart the server
```

---

## Post-Deployment Checklist

- [ ] `https://que.qubickle.com/` loads without console errors
- [ ] Dashboard (`/dashboard`) shows the 404-style page for unauthenticated users
- [ ] `/auth` shows "Create your account" and "Sign in" options
- [ ] `/api/public/track` returns 204 for valid POST requests
- [ ] Browser console has NO "data-motion" errors
- [ ] Browser console has NO React hydration errors (#418)
- [ ] `/api/v1/me` returns 401 without auth token
- [ ] Database migration applied (super_admin whitelist active)
- [ ] Other services on the server are unaffected
- [ ] Deployment build logged `[verify-nitro-ssr] verified ...`
- [ ] Host remains configured for `Europe/Berlin`; incident and release notes use ISO-8601 timestamps with numeric offsets

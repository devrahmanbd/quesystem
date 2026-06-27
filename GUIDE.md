# QUE Platform — Operations & Deployment Guide

## Overview

This guide documents the complete setup, hardening, and deployment workflow for the QUE booking + CMS SaaS platform. It combines the results of a 5-agent adversarial security council (ECAE), targeted pen testing, and iterative remediation across 6 security audit items.

---

## Architecture

```
Internet → nginx (443/80)
              ├── app.flamelearner.com       → 127.0.0.1:3000   (TanStack Start app)
              ├── supabase.flamelearner.com  → 127.0.0.1:8000   (Kong)
              ├── grafana.flamelearner.com   → 127.0.0.1:3001
              ├── prometheus.flamelearner.com→ 127.0.0.1:9090
              ├── sentry.flamelearner.com    → 503 (requires 14GB+)
              └── turn.flamelearner.com      → qbx (SIP/VoIP stack)

Catch-all (00-default-reject):
  listen 443 ssl default_server → return 444 (close connection immediately)
```

All downstream services (Kong, Supavisor, Postgres) are bound to `127.0.0.1` — nginx is the only internet-facing attack surface.

---

## Hardening Applied (Security Audit Items 9.13–9.18)

| # | Finding | Fix | Verification |
|---|---------|-----|-------------|
| 9.13 | Nginx version leaked (`Server: nginx/1.24.0`) | `server_tokens off` + `more_clear_headers Server` | `curl -skI https://app.flamelearner.com/ \| grep -i server` → empty |
| 9.14 | CSP missing nonces for inline scripts | `src/start.ts` — `'nonce-...'` + `strict-dynamic` in `Content-Security-Policy` header | Inspect response headers |
| 9.15 | Client error stack traces in Sentry | `observability.functions.ts` — `reportClientError` scrubs `stack`, `userAgent`, `href` before sending | Check Sentry issues for PII |
| 9.16 | No rate limiting | `conf.d/ratelimit.conf` — zones: public (60/s), api (30/s), api_auth (10/s), login (5/s) | `curl -sk https://app.flamelearner.com/ ...` → 429 when exceeded |
| 9.17 | Supabase GraphQL exposed | `location = /graphql/v1 { return 404; }` + `location ^~ /graphql/ { return 404; }` in supabase vhost | `curl -sk https://supabase.flamelearner.com/graphql/v1` → 404 |
| 9.18 | No catch-all HTTPS default_server | `00-default-reject.conf` with self-signed cert + `return 444` | `curl --resolve random.flamelearner.com:443:127.0.0.1 https://random...` → empty reply |

### Applying to a fresh host

All hardening is encapsulated in the install script:

```bash
# Fresh install (invokes the nginx_tls_site / harden logic during setup):
DOMAIN=flamelearner.com EMAIL=admin@example.com PROXY=nginx \
  sudo -E bash scripts/ops/install-ops-stack.sh

# Patch an EXISTING nginx (no reinstall):
HARDEN=1 sudo -E bash scripts/ops/install-ops-stack.sh
```

The `harden_nginx()` function is block-aware — it splits each vhost into SSL and HTTP server blocks, then injects only what's missing (security headers, ACME webroot, graphql blocking, rate limits) without touching Certbot-managed lines.

---

## ECAE Adversarial Council Results

Five independent AI agents audited the platform from different domains. All five **REJECTED** with Level 2 objections:

| Agent | Score | Top Objection |
|-------|-------|---------------|
| Red Team | -0.70 | Kong/Supavisor on 0.0.0.0, SERVICE_ROLE_KEY in 180+ functions, no CSRF |
| Marketing | -0.55 | Pricing contradiction ($149/mo vs $0/$29/$79), fake social proof, half-done rebrand |
| DevOps | -0.40 | Ports on 0.0.0.0, no container limits, no WAL archiving |
| Blue Team | -0.30 | Rate limiter fails open, no WAF, no account lockout |
| Frontend | -0.25 | Dashboard nav broken on mobile, BrandStyle without DOMPurify, raw supabase queries |

Full reports: `ANALYSIS.md` (Blue Team, 272 lines), `IMPROVEMENT.md` (all agents, priority-ordered).

---

## GitHub Secrets & CI

### Required Secrets (set in repo Settings → Secrets → Actions)

| Secret | Value |
|--------|-------|
| `DEPLOY_HOST` | Server public IP |
| `DEPLOY_USER` | SSH user (root) |
| `DEPLOY_SSH_KEY` | Ed25519 private key (generated on host via `ssh-keygen`) |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase anon key |
| `VITE_SUPABASE_PROJECT_ID` | Supabase project ref |
| `SUPABASE_URL` | (same as VITE) |
| `SUPABASE_PUBLISHABLE_KEY` | (same as VITE) |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (CI tests) |

### Required Variables

| Variable | Value |
|----------|-------|
| `HEALTHZ_URL` | `https://app.flamelearner.com/api/public/healthz` |
| `APP_ROOT` | `/opt/saas-launchpad/app` |

### CI Pipeline (`.github/workflows/ci.yml`)

Every PR runs: typecheck → ESLint → unit tests → dependency audit → gitleaks → semgrep → build → Playwright E2E (102+ tests) → upload report.

Merge to `main` blocks on failures of typecheck, tests, build, E2E.

---

## Remediate Scripts

Run in order on the production host:

```bash
# Step 1: Infrastructure critical (P0 items)
DOMAIN=flamelearner.com sudo -E bash scripts/remediate/remediate-infra-critical.sh

# Step 2: Infrastructure P1 items
DOMAIN=flamelearner.com sudo -E bash scripts/remediate/remediate-infra-p1.sh
```

### What these fix

**remediate-infra-critical.sh:**
- Kong/Supavisor/Postgres bound to 0.0.0.0 → 127.0.0.1 (docker-compose.yml port mappings)
- .env files chmod 600
- Prometheus basic auth
- FUNCTIONS_VERIFY_JWT=true
- Nginx rate limiting zones
- pg_dump cron to configured S3
- Kong CORS wildcard → restricted origin
- Grafana password → Docker secrets

**remediate-infra-p1.sh:**
- Container resource limits (mem_limit/cpus)
- WAL archiving + PITR
- Postgres pgtune tuning
- Centralized logging (loki/promtail)
- Postgres + node exporters for Prometheus
- Fail-open rate limiter → fail-closed

---

## Deployment Workflow

```bash
# 1. Tag release
git tag -a v1.0.0 -m "Initial production release"
git push origin v1.0.0

# 2. Create GitHub release
gh release create v1.0.0 --title "v1.0.0 — Initial release" --latest

# 3. Preflight check
# Visit /admin/system → preflight tab → verify all checks pass

# 4. Deploy (via /admin/system or SSH)
# The deploy script:
#   git checkout <tag> → bun install → migrate → bun run build → systemctl restart que

# 5. Health gate
# Polls HEALTHZ_URL until 3 consecutive 200s. Auto-rollback on failure.
```

---

## Backup & Recovery

```bash
# Manual backup trigger (from host or webhook):
curl -X POST -H "Authorization: Bearer $BACKUP_CRON_SECRET" \
  https://app.flamelearner.com/api/public/hooks/backup

# Backup script (daily cron):
/srv/que/scripts/backup/backup-sync.sh nightly

# Restore:
sudo ./scripts/backup/restore.sh <path-to-dump>
```

Backup destinations are configured via host env vars: S3-compatible (R2/B2), FTP/SFTP, and OneDrive (rclone). Each destination is verified by SHA-256 after upload; mismatches trigger alerts.

---

## Nginx File Layout

```
/etc/nginx/
├── nginx.conf                   # main config (server_tokens off, rate limit zones)
├── conf.d/
│   ├── server-tokens.conf       # server_tokens off + more_clear_headers
│   └── ratelimit.conf           # limit_req_zone definitions
├── snippets/
│   └── security-headers.conf    # HSTS, XFO, XCT-O, RP, PP, COOP, XXP
├── ssl/
│   └── default-reject.{crt,key} # self-signed cert for catch-all 444
├── sites-available/
│   ├── 00-default-reject.conf   # catch-all default_server → 444
│   ├── app.flamelearner.com.conf
│   ├── supabase.flamelearner.com.conf  # + graphql blocking
│   ├── grafana.flamelearner.com.conf
│   ├── prometheus.flamelearner.com.conf
│   ├── sentry.flamelearner.com.conf
│   └── qbx                       # turn.flamelearner.com SIP/VoIP
└── sites-enabled/ -> symlinks to sites-available/
```

---

## Post-Launch Monitoring

| Tool | URL | Purpose |
|------|-----|---------|
| Grafana | `https://grafana.flamelearner.com` | Dashboards (DB, system, Docker, Kong metrics) |
| Prometheus | `https://prometheus.flamelearner.com` | Metrics collection (token-guarded) |
| Sentry | `https://sentry.flamelearner.com` | Error tracking (503 until hardware upgrade) |
| Uptime | BetterStack/UptimeRobot | `/api/public/healthz` every 60s |
| Admin Panel | `/admin/db-health` | Live slow-query / hotspot panel |
| Admin Panel | `/admin/system` | Deploy queue, preflight checks, backups |

---

## Quick Reference

```bash
# Health check
curl -sf https://app.flamelearner.com/api/public/healthz

# Nginx config check + reload
nginx -t && systemctl reload nginx

# View security headers
curl -skI https://app.flamelearner.com/ | grep -iE 'strict-transport|x-frame|content-type|referrer|permissions'

# Test rate limiting
for i in $(seq 1 10); do curl -sk https://app.flamelearner.com/ -o /dev/null -w "%{http_code} "; done
# After 60 requests/s → 429

# Test catch-all 444
curl -sk --resolve random.flamelearner.com:443:127.0.0.1 https://random.flamelearner.com/ -w '%{http_code}'
# → 000 (empty reply, connection closed)

# Deploy key
cat ~/.ssh/id_ed25519.pub  # Add to authorized_keys on target host
```

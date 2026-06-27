# Production Launch Checklist

Last updated: 2026-06-25 — covers QUE Booking + CMS SaaS.

---

## 1. Required Secrets

Set in **Workspace Settings → Secrets** (runtime) and GitHub Actions (CI).

### Core
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`
- `LOVABLE_API_KEY` — for AI Gateway + connector gateway
- `PROJECT_NAME`, `NODE_ENV=production`

### Cron / webhook auth
- `NOTIFICATIONS_CRON_SECRET` — guards `/api/public/cron.*`
- `BACKUP_CRON_SECRET` — guards `/api/public/hooks/backup`
- `STRIPE_WEBHOOK_SECRET` — verified by `webhook.stripe.ts`
- `PROMETHEUS_SCRAPE_TOKEN` — guards `/api/public/metrics`

### Payments
- `STRIPE_SECRET_KEY` (+ Connect client id if marketplace)
- `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`
- Optional: `AUTHORIZE_NET_*`, `TWOCHECKOUT_*`

### Email / SMS
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`

### Calendar / conferencing
- `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`
- `MICROSOFT_OAUTH_CLIENT_ID`, `MICROSOFT_OAUTH_CLIENT_SECRET`
- `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`

### Observability
- `SENTRY_DSN`, `SENTRY_RELEASE`, `SENTRY_ENVIRONMENT`
- `GTM_CONTAINER_ID` (also editable from Admin → Observability)

### Backup destinations (set on the **host**, consumed by `scripts/backup/backup-sync.sh`)
- **S3 / S3-compatible** (R2, B2, Wasabi, MinIO): `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY`
- **FTP / SFTP**: `BACKUP_FTP_URL` (e.g. `sftp://user:pass@host:22/path`)
- **OneDrive**: pre-configure an `rclone` remote (`rclone config` → Microsoft OneDrive) and set `BACKUP_ONEDRIVE_REMOTE=onedrive:que-backups`
- Optional: `APP_BACKUP_HOOK_URL` + `BACKUP_CRON_SECRET` so the script POSTs status to the in-app Backup Health widget

---

## 2. Host Requirements (self-hosted runtime)

Update + backup scripts run on the host, **not** in the Cloudflare Worker.

- `bash`, `git`, `bun`, `systemd` (service unit `que`)
- `postgresql-client` (`pg_dump`, `psql`), `gzip`
- `awscli` (for S3-compatible), `lftp` (for FTP/SFTP), `rclone` (for OneDrive)
- `jq`, `curl`
- Cron entries (example):
  ```cron
  0 3 * * *  /srv/que/scripts/backup/backup-sync.sh nightly
  ```

---

## 3. Database & Migrations

- [ ] All public tables have GRANTs + RLS policies (run `supabase--linter`)
- [ ] `has_role`, `has_permission`, `check_rate_limit` security-definer functions present
- [ ] `pg_cron`: `mark_abandoned_checkouts`, `promote_scheduled_pages`
- [ ] Seed: super admin user + default plan (see `CREDS.md`)

---

## 4. Backup, Restore & Sync (`scripts/backup/backup-sync.sh`, `scripts/backup/restore.sh`)

- [ ] `scripts/backup/backup-sync.sh nightly` runs daily via host cron
- [ ] Dumps Postgres with `pg_dump | gzip` and writes a sidecar `.sha256`
- [ ] Uploads to **every configured destination** (S3 + FTP + OneDrive), re-downloads each, and verifies SHA-256
- [ ] Any destination mismatch ⇒ exit non-zero, Slack alert, and POST `ok:false` to `APP_BACKUP_HOOK_URL`
- [ ] Admin → Backups widget surfaces the last 7 runs + per-destination status (fed by the hook above)
- [ ] **Restore**: `sudo ./scripts/backup/restore.sh <path|s3://...|onedrive:...>` — verifies checksum, prompts for `RESTORE` confirmation, applies in a single transaction
- [ ] Quarterly restore drill executed and logged

---

## 5. Updates, Self-Healing & Rollback (`scripts/deploy/update.sh`, `scripts/deploy/rollback.sh`)

- [ ] Super admin triggers `sudo ./scripts/deploy/update.sh <git-tag>` via SSH or a sudoers-restricted endpoint
- [ ] Script flow: pre-update backup → `git checkout <tag>` → `bun install` → migrate → `bun run build` → `systemctl restart que`
- [ ] **Health gate**: polls `HEALTH_URL` until 3 consecutive 200s, else triggers `rollback`
- [ ] **Auto-rollback** on any failure (ERR trap): re-checkout previous SHA, reinstall, rebuild, restart, Slack alert
- [ ] **Manual rollback**: `sudo ./scripts/deploy/rollback.sh <tag-or-sha>`
- [ ] Logs written to `/var/log/que/update-<ts>.log` for audit
- [ ] systemd `Restart=on-failure` + `WatchdogSec=30` on the `que` unit for in-process self-heal

---

## 6. Security

- [ ] OWASP headers (CSP, HSTS, X-Frame-Options, Referrer-Policy) — `src/server.ts`
- [ ] Brute-force protection on `/auth` (rate-limit + lockout)
- [ ] Stripe + release webhooks use `timingSafeEqual`
- [ ] Markdown/HTML sanitized via `isomorphic-dompurify`
- [ ] No service-role key in client bundle (verified by `grep` in CI)
- [ ] Run **Security Scan** tool — zero critical findings
- [ ] Pen-test report on file (or `npm audit` + `semgrep` + `gitleaks` clean)

---

## 7. CI Pipeline (`.github/workflows/ci.yml`)

Every PR runs:
1. `tsgo --noEmit` typecheck
2. ESLint
3. `vitest run` unit tests
4. `bun pm audit` dependency audit
5. **gitleaks** secret scan
6. **semgrep** OWASP Top-10 SAST
7. `bun run build` production build
8. Playwright E2E suite (`tests/e2e/*.spec.ts` — 102+ tests across personas)
9. Upload Playwright HTML report as artifact

Merge to `main` blocks on failure of steps 1–4 and 7–8 (security scans are advisory but tracked).

---

## 8. E2E Verification (run before each release)

```bash
bun install --frozen-lockfile
bun run build
bun run dev &
bunx playwright test
```

Suites covered: `auth`, `rbac`, `personas` (6 personas × dashboards + APIs), `api-coverage` (all `/api/public/*`), `dashboard-smoke`, `marketing-pages`, `public`, `crawl`.

Target: **100% pass, 0 console errors, 0 4xx/5xx on happy paths**.

---

## 9. Observability

- [ ] Sentry receiving events (tagged `project`, `environment`, `release`)
- [ ] Prometheus scraping `/api/public/metrics` (token-guarded)
- [ ] Grafana dashboard imported (see `BACKUPS.md`)
- [ ] Uptime monitor (UptimeRobot/Better Stack) hitting `/api/public/healthz` every 60s
- [ ] GTM container ID set; consent banner rendered

---

## 10. Go-Live

- [ ] Custom domain connected + SSL active
- [ ] DNS: A/AAAA + CAA records
- [ ] `robots.txt` + `sitemap.xml` reachable
- [ ] OG/Twitter meta + favicon verified on `/`, `/pricing`, `/blog`
- [ ] Super-admin credentials rotated, MFA enforced
- [ ] Stripe switched from test → live keys
- [ ] Backup destinations verified with a real restore drill
- [ ] Run `preview_ui--publish` ✅

---

## Quick Verification Commands

```bash
# Health
curl -sf https://YOUR_DOMAIN/api/public/healthz

# Metrics (with token)
curl -H "Authorization: Bearer $PROMETHEUS_SCRAPE_TOKEN" https://YOUR_DOMAIN/api/public/metrics

# Trigger backup
curl -X POST -H "Authorization: Bearer $BACKUP_CRON_SECRET" https://YOUR_DOMAIN/api/public/hooks/backup

# Full E2E
bunx playwright test --reporter=line
```

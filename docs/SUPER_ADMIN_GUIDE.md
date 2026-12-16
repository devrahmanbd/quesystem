# Super Admin Guide

You operate the platform. Your job: keep it up, safe, billable, and growing.

## Day-1 setup checklist

- [ ] Sign in with the seeded super-admin (`CREDS.md`) and rotate the password.
- [ ] **Admin → Settings**: set `PROJECT_NAME`, brand logo, support email, timezone.
- [ ] **Admin → Settings → Analytics**: paste GTM/GA4 container ID.
- [ ] **Admin → Settings → Email**: configure SMTP (host, port, user, pass, from).
- [ ] **Admin → Settings → Payments**: add Stripe + PayPal keys; enable Stripe Connect for tenant payouts.
- [ ] **Admin → SSO**: configure SAML IdP + SCIM token if selling to enterprise.
- [ ] **Admin → Plans (Plan Matrix)**: confirm price, quotas, and feature toggles for every tier.
- [ ] **Admin → Experiments Config**: review/disable any test variants you don't want live.
- [ ] **Admin → Backups**: trigger a manual backup; confirm S3/OneDrive upload + SHA-256 verify.
- [ ] **Admin → System**: set `github_releases_repo` and `healthcheck_url`. Run a dry-run preflight.
- [ ] **Admin → Retention**: set log/audit/event retention windows.
- [ ] Verify `/api/public/healthz` returns 200 and wire UptimeRobot to it.
- [ ] Verify `/api/public/metrics` is scraped by Prometheus (token in `METRICS_TOKEN`).
- [ ] Confirm Sentry receives a test error (Admin → Observability → "Send test event").

## Weekly operating rhythm

- [ ] Review `Admin → Tickets` queue (SLA: first reply < 24h).
- [ ] Review `Admin → Audit Log` for unusual role grants or integration changes.
- [ ] Check `Admin → DB Health` for slow queries; tune indexes if a query >500ms appears repeatedly.
- [ ] Check Grafana — error rate, p95 latency, queue depth, backup freshness.
- [ ] Approve/reject any pending testimonials and reviews flagged for moderation.
- [ ] Roll out new release: pick tag → run dry-run → confirm backup → deploy.

## Monthly

- [ ] Run `scripts/ops/verify-ops-security.sh` and resolve any P1.
- [ ] Rotate `METRICS_TOKEN`, `BACKUP_CRON_SECRET`, `NOTIFICATIONS_CRON_SECRET`.
- [ ] Test a full restore from backup into a disposable database — never production and never a shared environment (`scripts/backup/restore.sh`).
- [ ] Review experiment results (`/admin/experiments`), ship the winner, archive losers.
- [ ] Review churn + MRR; identify 3 tenants to call.

## Incident playbook

1. Page comes in (Sentry / UptimeRobot / Grafana alert).
2. Check `/status` and `Admin → System` for in-flight deploys.
3. If a recent deploy is suspect → `scripts/deploy/rollback.sh` (or click Rollback in DeployProgressPanel).
4. If DB is hot → `Admin → DB Health` → kill long queries.
5. Post-mortem in `BUGS.md` within 48h.

## Growth checklist (what makes this a real business)

- [ ] Pricing page reflects the value you actually deliver (revisit quarterly).
- [ ] At least 5 real testimonials visible on the landing page.
- [ ] One published case study per ICP segment.
- [ ] Onboarding email sequence (day 0 / 1 / 3 / 7 / 14) wired in **Admin → Notifications**.
- [ ] Trial→paid conversion tracked as an A/B experiment.
- [ ] Quarterly price review (Plan Matrix) based on quota usage data.
- [ ] Public roadmap + changelog (use the blog with `kind=changelog`).

## Links

- Deployment: [`DEPLOYMENT.md`](../DEPLOYMENT.md)
- Launch checklist: [`LAUNCH_CHECKLIST.md`](../LAUNCH_CHECKLIST.md)
- Manual QA: [`MANUAL_QA_CHECKLIST.md`](../MANUAL_QA_CHECKLIST.md)
- Backups: [`BACKUPS.md`](../BACKUPS.md)

# Roadmap

## In progress
- [ ] Full review: `database.backup` vs migrations vs app code → report at `docs/DATABASE-BACKUP-ANALYSIS.md`
  - [x] Restore snapshot into disposable local Postgres
  - [ ] Inventory restored objects (tables, rows, views, functions, RLS, grants)
  - [ ] Diff vs migration chain and vs code usage
  - [ ] Write report

## Follow-ups reported by user (verify in the report)
- [ ] Leftover migration conflicts ("already exists") — confirm objects are actually in place
- [ ] Privileged steps not applied: file-storage (storage.objects) access policy, two scheduled cleanup jobs (pg_cron)
- [ ] Missing enum value: certificate status `revoked`
- [ ] Missing column on webhook deliveries table
- [ ] Missing role value: `admin`
- [ ] Two views referencing non-existent columns
- [ ] Regenerate database types so admin/CMS type errors resolve; then rebuild to confirm

## Marketing-copy evaluation (separate pass)
- [ ] Review marketing copy using hallmark, taste-skill, ui-ux-pro-max-skill approaches
  - refs: nutlope/hallmark, Leonxlnx/taste-skill, nextlevelbuilder/ui-ux-pro-max-skill

## Backup vs code analysis — DONE 2026-09-11
Report written: docs/DATABASE-BACKUP-ANALYSIS.md
Production build verified green (`vite build`, exit 0).
Confirmed gaps: missing `media` storage bucket; `webhook_deliveries.dead_lettered_at`;
`tenant_domain_cert_status` missing `revoked`; `app_role` missing `admin`;
missing tables `customers` + `webhook_delivery_attempts`; missing view `role_assignments_view`
(refs non-existent `user_roles.created_at`); missing cron job `purge-stale-content-autosaves`;
admin moderation/security-ops reads blocked (no policy + no grant on abuse_reports,
tenant_blocklists, api_keys, payment_disputes); types.ts stale (29 tables absent).
Corrected: `media` and `published_pages` were false positives; `api_key_usage` is not partitioned.
Still open: marketing-copy evaluation (hallmark / taste-skill / ui-ux-pro-max-skill).

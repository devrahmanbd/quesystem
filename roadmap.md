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

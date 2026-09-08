# QUE Disaster Recovery Runbook

**Version:** 1.0.0
**Last updated:** 2026-08-18
**Owner:** QUE Platform Engineering
**Severity classification:** SEV-1 (full outage), SEV-2 (partial data loss), SEV-3 (degraded DR posture)

---

## 1. Purpose

This runbook provides step-by-step instructions for restoring QUE from backup in a disaster scenario. It is designed to be executable by any on-call engineer at 2 a.m. with zero prior context. Every step is numbered, every command is copy-pasteable, and every validation check is explicit.

**Key principle:** A backup that has not been restore-tested is an assumption, not a safety net. This runbook is validated monthly via the scripted restore drill (see Section 8).

---

## 2. Workload Tiers and Recovery Targets

| Tier | Data Class | Tables | RPO | RTO |
|------|-----------|--------|-----|-----|
| **Tier 1** | Critical booking data | bookings, customer_accounts, payment_accounts, payment_attempts, payment_disputes, domain_configurations, companies, company_members, services, staff_members | ≤ 15 min | ≤ 1 hour |
| **Tier 2** | Operational records | notifications_sent, security_events, analytics_events, abuse_reports, audit_log | ≤ 1 hour | ≤ 4 hours |
| **Tier 3** | Public-facing content | pages, cms_posts, marketing_leads, newsletter_subscribers | ≤ 24 hours | ≤ 24 hours |

**RPO** (Recovery Point Objective) = maximum acceptable data loss. Determined by backup frequency.
**RTO** (Recovery Time Objective) = maximum acceptable downtime. Determined by restore speed.

---

## 3. Backup Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        QUE Production                               │
│                                                                     │
│  ┌──────────────────┐    ┌──────────────────┐    ┌────────────────┐ │
│  │  PostgreSQL      │    │  WAL Archiver    │    │  Backup Cron   │ │
│  │  (primary)       │───►│  (archive_mode)  │───►│  (daily full)  │ │
│  └──────────────────┘    └──────────────────┘    └────────────────┘ │
│         │                        │                       │           │
│         ▼                        ▼                       ▼           │
│  ┌─────────────────────────────────────────────────────────────────┐│
│  │  Object Storage (S3-compatible: MinIO, R2, or S3)              ││
│  │  ├── base-backups/YYYY-MM-DD/full-dump.sql.gz.gpg             ││
│  │  └── wal-archive/timeline_N/segment_*                          ││
│  └─────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────┘
```

### 3.1 Daily Full Backup

Runs at 02:00 UTC daily. Produces an encrypted, compressed `pg_dump` snapshot of all Tier 1 + Tier 2 + Tier 3 tables. Stored with SHA-256 checksum for integrity verification.

### 3.2 Continuous WAL Archiving

PostgreSQL `archive_mode = on` with `archive_command` shipping each completed WAL segment to object storage. This enables point-in-time recovery (PITR) between daily full backups.

### 3.3 WAL-G / pgBackRest (Production Recommendation)

For production deployments, replace the simple `pg_dump` + `archive_command` approach with WAL-G or pgBackRest for:
- Incremental base backups (faster, smaller)
- Parallel WAL upload
- Built-in PITR support
- Compression (LZ4/ZSTD)

---

## 4. Incident Declaration

### 4.1 Declare Severity

| Condition | Severity | Action |
|-----------|----------|--------|
| Database unreachable, no standby | SEV-1 | Full restore from latest backup + WAL replay |
| Table corruption, data loss on specific tables | SEV-2 | Targeted restore of affected tables |
| Backup aging past RPO, no immediate outage | SEV-3 | Investigate backup cron, escalate to engineering |

### 4.2 Recovery Target Decision

Before restoring, decide:

- **[ ] Latest backup** — accept up to RPO data loss. Fastest recovery.
- **[ ] Point-in-time** — restore to a specific timestamp. Requires WAL replay. More complex, longer RTO.

---

## 5. Full Restore Procedure (SEV-1)

### Step 1: Assess and Declare

```bash
# Confirm the outage
curl -s http://localhost:4321/api/public/health || echo "APP_UNREACHABLE"

# Check if database is reachable
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5432/que" -c "SELECT 1;" 2>&1 || echo "DB_UNREACHABLE"
```

If DB is reachable but corrupted, skip to Section 6 (targeted restore).

### Step 2: Provision Recovery PostgreSQL

```bash
# Spin up a fresh Postgres container for recovery
docker run -d --name que-recovery \
  -e POSTGRES_PASSWORD="${DB_PASSWORD}" \
  -e POSTGRES_DB=que \
  -p 5433:5432 \
  postgres:16-alpine

# Wait for readiness
until docker exec que-recovery pg_isready -U postgres -d que; do sleep 1; done
echo "Recovery Postgres ready on port 5433"
```

### Step 3: Download and Verify Latest Backup

```bash
# Download from object storage
aws s3 cp s3://que-backups/base-backups/$(date +%Y-%m-%d)/full-dump.sql.gz.gpg /tmp/backup.gpg

# Decrypt (if encrypted)
gpg --batch --passphrase "${BACKUP_PASSPHRASE}" --decrypt /tmp/backup.gpg > /tmp/backup.sql.gz

# Verify checksum
sha256sum /tmp/backup.sql.gz
# Compare against stored checksum from backup_runs.sha256

# Decompress
gunzip /tmp/backup.sql.gz
```

### Step 4: Restore Base Backup

```bash
# Restore into recovery instance
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5433/que" < /tmp/backup.sql
echo "Base backup restored"
```

### Step 5: Replay WAL (Point-in-Time Recovery)

```bash
# Download WAL segments from archive
aws s3 cp --recursive s3://que-backups/wal-archive/ /tmp/wal/

# If using pg_basebackup + recovery.signal approach:
# Place WAL segments in pg_wal/ directory of recovery instance
# Create recovery.signal and set recovery_target_time in postgresql.conf
# Start Postgres and let it replay

# For pg_dump restores (no WAL replay possible), skip this step.
# Data loss window = time between last backup and outage.
```

### Step 6: Post-Restore Validation

Run every check. ALL must pass before cutting traffic.

```bash
# 1. Row counts on Tier 1 tables
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5433/que" -c "
SELECT 'bookings', count(*) FROM bookings
UNION ALL SELECT 'customers', count(*) FROM customer_accounts
UNION ALL SELECT 'companies', count(*) FROM companies
UNION ALL SELECT 'payments', count(*) FROM payment_accounts;
"

# 2. Key booking query — can we find recent bookings?
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5433/que" -c "
SELECT id, company_id, status, created_at
FROM bookings
ORDER BY created_at DESC
LIMIT 10;
"

# 3. Security events table intact
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5433/que" -c "
SELECT count(*) FROM security_events;
"

# 4. Company members present
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5433/que" -c "
SELECT company_id, user_id, role FROM company_members LIMIT 5;
"
```

### Step 7: Application Health Check

```bash
# Point app at recovery DB and verify
export DATABASE_URL="postgresql://postgres:${DB_PASSWORD}@localhost:5433/que"

# Run app health check
curl -s http://localhost:4321/api/public/health | python3 -m json.tool

# Verify login works
curl -s -X POST http://localhost:4321/api/public/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "super@test.lovable.dev", "password": "Test1234!"}' \
  -o /dev/null -w "%{http_code}\n"
```

### Step 8: Cut Traffic

```bash
# 1. Update DNS / load balancer to point at recovery instance
# 2. Verify production URL resolves to recovery
curl -s -o /dev/null -w "%{http_code}\n" https://que.qubickle.com/

# 3. Monitor for 15 minutes — check error rates, booking creation, webhook delivery
```

### Step 9: Post-Mortem

Within 24 hours of recovery:

1. Record the incident in the incident log
2. Record drill result in `drill_results` table (if this was a drill)
3. Update backup cadence if RPO was breached
4. Review what worked, what didn't, what to improve

---

## 6. Targeted Restore (SEV-2)

When only specific tables are corrupted or deleted:

```bash
# 1. Download latest backup
# (same as Section 5 Step 3)

# 2. Extract only the affected table from the dump
# For pg_dump format, use pg_restore with -t flag
pg_restore -d "postgresql://postgres:${DB_PASSWORD}@localhost:5433/que" \
  -t bookings \
  /tmp/backup.dump

# 3. Verify row counts match expected
# 4. No traffic cut needed — only affected tables are replaced
```

---

## 7. Recovery from SEV-3 (Backup Aging)

When backups are aging past RPO but no outage has occurred:

```bash
# 1. Check backup cron status
systemctl status que-backup-cron  # or check cron job

# 2. Check object storage connectivity
aws s3 ls s3://que-backups/base-backups/

# 3. Manually trigger a backup
curl -X POST http://localhost:4321/api/public/hooks/backup \
  -H "Authorization: Bearer ${BACKUP_CRON_SECRET}"

# 4. Verify backup completed
# Check backup_runs table for new success row
```

---

## 8. Drill Cadence

| Frequency | Type | Scope | Measured Against |
|-----------|------|-------|-----------------|
| **Weekly** | WAL continuity | Verify WAL archiving is current, no gaps | RPO target |
| **Monthly** | Full restore | Complete restore into isolated container, all validation checks | RTO target |
| **Quarterly** | Timed DR drill | Full SEV-1 simulation from declare to traffic cut | RTO target + human factors |

### 8.1 Weekly WAL Continuity Check

```bash
# Automated via cron. Checks:
# 1. Last WAL segment archived within threshold
# 2. No gaps in segment sequence
# 3. Archive storage has space

# Result recorded in wal_archive_state table
# Alert fired via security_events if gap exceeds threshold
```

### 8.2 Monthly Full Restore

```bash
# Scripted restore into isolated Docker container
# All Section 5 steps executed
# Duration measured and recorded in drill_results
# If duration > RTO, incident is filed and backup strategy reviewed
```

### 8.3 Quarterly DR Drill

Full simulation including:
- Incident declaration by on-call engineer
- Severity assessment
- Recovery target decision
- Full restore execution
- Traffic cutover simulation (no real DNS change)
- Post-mortem within 24 hours

---

## 9. Metrics and Alerting

| Metric | Source | Alert Threshold |
|--------|--------|----------------|
| `que.dr.backup_age_seconds` | `backup_runs.created_at` | > RPO target for tier |
| `que.dr.last_verified_restore_age_seconds` | `drill_results.completed_at` | > 30 days (monthly drill missed) |
| `que.dr.wal_gap_seconds` | `wal_archive_state.gap_seconds` | > RPO / 3 for tier |
| `que.dr.drill_rto_seconds` | `drill_results.duration_seconds` | > RTO target for tier |
| `que.dr.drill_success_rate` | `drill_results.status` | < 100% over trailing 90 days |

Alerts are emitted as security events (`dr.backup_rpo_breach`, `dr.wal_gap_alert`, `dr.drill_failure`) and consumed by the existing Alertmanager webhook sink.

---

## 10. Self-Hosted Compatibility Notes

QUE runs on self-hosted infrastructure (no vendor lock-in):

- **PostgreSQL:** Any 16+ compatible distribution (Supabase self-hosted, vanilla Postgres, Crunchy Data)
- **Object storage:** S3-compatible (MinIO, Cloudflare R2, Backblaze B2, AWS S3)
- **WAL archiving:** `archive_command` works with any storage backend; WAL-G/pgBackRest recommended for production scale
- **Encryption:** GPG or age for backup encryption; key stored in environment, never in repo
- **Cron:** Systemd timer or cron — no external scheduling service required

---

## 11. Rollback Path

If the restore introduces problems:

1. **Stop** — halt all writes to the recovered instance
2. **Assess** — determine what went wrong (data corruption, missing tables, auth failures)
3. **Rollback** — if original instance is still partially functional, revert DNS and investigate
4. **Re-restore** — try again from an earlier backup point if available
5. **Escalate** — if multiple restore attempts fail, engage database specialist

---

## 12. Contact and Escalation

| Role | Contact Method | Escalation Time |
|------|---------------|-----------------|
| On-call engineer | PagerDuty / phone | 0 min (immediate) |
| Database specialist | Slack #db-oncall | 15 min |
| Platform lead | Slack #platform | 30 min |
| CTO | Phone | 60 min |

---

## Appendix A: Environment Variables Required

| Variable | Purpose | Example |
|----------|---------|---------|
| `DB_PASSWORD` | PostgreSQL superuser password | `s3cur3p@ssw0rd` |
| `BACKUP_PASSPHRASE` | GPG decryption key for backups | `b@ckup-k3y-2026` |
| `BACKUP_CRON_SECRET` | Authorization for backup trigger endpoint | `cr0n-s3cr3t` |
| `AWS_ACCESS_KEY_ID` | Object storage access | `AKIA...` |
| `AWS_SECRET_ACCESS_KEY` | Object storage secret | `...` |
| `AWS_S3_BUCKET` | Backup bucket name | `que-backups` |
| `AWS_REGION` | Storage region | `us-east-1` |

## Appendix B: Verification Queries (Post-Restore)

```sql
-- Tier 1 row counts (compare against pre-incident baseline if available)
SELECT table_name, (xpath('/row/cnt/text()', xml_count))[1]::text::int AS row_count
FROM (
  SELECT table_name, query_to_xml(format('SELECT count(*) AS cnt FROM %I', table_name), false, true, '') AS xml_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_name IN ('bookings', 'customer_accounts', 'companies', 'payment_accounts')
) t;

-- Key booking query
SELECT b.id, b.company_id, b.status, b.created_at
FROM bookings b
ORDER BY b.created_at DESC
LIMIT 20;

-- No orphaned bookings (company must exist)
SELECT count(*) AS orphaned_bookings
FROM bookings b
LEFT JOIN companies c ON b.company_id = c.id
WHERE c.id IS NULL;

-- No orphaned members
SELECT count(*) AS orphaned_members
FROM company_members m
LEFT JOIN companies c ON m.company_id = c.id
WHERE c.id IS NULL;
```

---

## 9. Migration Rollback Runbook (Step 196)

### 9.1 Purpose & Scope
This section defines the operational protocol for safely rolling back database migrations without data loss, downtime, or foreign key corruption. Applies to all Supabase schema migrations across Tier 1 (booking data), Tier 2 (audit & ledgers), and Tier 3 (content & page builder tables).

### 9.2 Pre-Migration Requirements (Mandatory Gate)
Before applying ANY migration to production:
1. **Pre-Migration Snapshot:**
   ```bash
   # Take a targeted table dump of all tables affected by the migration
   pg_dump "postgresql://postgres:${DB_PASSWORD}@localhost:5432/que" \
     --table="public.pages" \
     --table="public.posts" \
     --table="public.builder_documents" \
     --data-only --format=custom \
     --file="/backups/pre-migration-$(date +%Y%m%d%H%M%S).dump"
   ```
2. **Reversible DDL Guarantee:**
   - Every migration must have a paired, tested `down.sql` rollback script in `supabase/migrations/rollbacks/`.
   - Destructive commands (`DROP TABLE`, `DROP COLUMN`) are strictly forbidden in standard migrations. They must be executed via the 3-phase expand/contract lifecycle (1. Add new column nullable, 2. Dual-write in application code, 3. Drop deprecated column in subsequent release).

### 9.3 Rollback Execution Protocol
If a migration causes application errors, unexpected constraint violations, or database lock contention:

```bash
# Step 1: Place affected tenant paths into maintenance mode if necessary
curl -X POST "http://localhost:4321/api/public/admin/maintenance" \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  -d '{"mode": "enable", "reason": "schema_rollback"}'

# Step 2: Apply the paired rollback script
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5432/que" \
  -v ON_ERROR_STOP=1 \
  -f "supabase/migrations/rollbacks/<migration_name>_down.sql"

# Step 3: Verify schema integrity and foreign keys
psql "postgresql://postgres:${DB_PASSWORD}@localhost:5432/que" -c "
  SELECT conrelid::regclass, confrelid::regclass, conname
  FROM pg_constraint
  WHERE contype = 'f' AND NOT convalidated;
"

# Step 4: Re-run the application health checks
curl -s http://localhost:4321/api/public/health | grep '"status":"ok"' || echo "UNHEALTHY"

# Step 5: Restore production traffic
curl -X POST "http://localhost:4321/api/public/admin/maintenance" \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  -d '{"mode": "disable"}'
```

### 9.4 Rehearsal Evidence
- Rollback scripts are verified during every DR drill.
- Rehearsal verification query:
  ```sql
  SELECT id, tier, status, duration_ms, started_at, completed_at
  FROM drill_results
  ORDER BY started_at DESC
  LIMIT 5;
  ```

---

## Appendix C: Custom Domain Certificate Automation (Phase 20)

### C.1 Architecture

QUE serves custom domains through an **edge TLS proxy** (OpenResty with `lua-resty-acme`) that issues and renews Let's Encrypt certificates on demand. The app layer orchestrates verification and cert-status tracking:

```
┌─────────────────────────────────────────────────────────────────┐
│ Edge (OpenResty + lua-resty-acme)                               │
│   - On-demand cert issuance via ACME HTTP-01 / TLS-ALPN-01      │
│   - Cert storage: /etc/openresty/certs/<hostname>/              │
│   - Allow-list: Redis SET `tls:allowed_domains` (EDGE_ALLOWED_DOMAINS_KEY) │
└────────────────────────┬────────────────────────────────────────┘
                         │ proxies verified hostnames only
┌────────────────────────▼────────────────────────────────────────┐
│ App layer                                                       │
│   - tenant_domains table: verification + cert_status lifecycle  │
│   - tenant-domain-verifier.server.ts: DNS check + allow-list   │
│   - acme-retry.server.ts: cert retry queue + backoff            │
│   - domain-health.server.ts: recheck + revocation on DNS removal│
└─────────────────────────────────────────────────────────────────┘
```

### C.2 Certificate Lifecycle

1. **Tenant requests domain** → `addTenantDomain()` creates row with `verification_token`, status `pending`.
2. **DNS verification** → `verifyTenantDomainById()` checks `_que-verify.<host>` TXT record; on success status → `verified`, hostname SADD'd to `tls:allowed_domains`.
3. **Cert issuance** → `scheduleMissingCertRetries()` enqueues `acme.retry` jobs for verified domains without a cert. `drainAcmeRetryQueue()` probes `https://<host>/api/public/healthz`; a successful TLS handshake means the edge issued a trusted cert. On success: `cert_status = "issued"`, `status = "active"`.
4. **Renewal** → Let's Encrypt certs auto-renew at the edge ~30 days before expiry. The app tracks `cert_renews_at` for monitoring.
5. **Revocation** → `recheckVerifiedDomains()` (cron every 15–30 min) confirms the TXT record still exists. On removal: `status = "revoked"`, hostname SREM'd from allow-list, cert auto-expires at edge (not renewed).

### C.3 Certificate Paths (on edge server)

```
/etc/openresty/certs/<hostname>/fullchain.pem   # Issued certificate chain
/etc/openresty/certs/<hostname>/privkey.pem     # Private key
/etc/openresty/certs/<hostname>/account.key     # ACME account key
```

### C.4 Key Environment Variables

| Variable | Purpose | Example |
|----------|---------|---------|
| `TENANT_DOMAIN_A_TARGET` | Expected A record for HTTP verification | `185.158.133.1` |
| `TENANT_DOMAIN_CNAME_TARGET` | Expected CNAME target for CNAME verification | `edge.que.qubickle.com` |
| `REDIS_REST_URL` | Redis endpoint for edge allow-list | `https://redis.example.com/command` |
| `REDIS_REST_TOKEN` | Redis auth token | `webdis_basic_auth` |
| `REDIS_REST_FLAVOR` | Redis adapter flavor (`webdis` or `upstash`) | `webdis` |
| `EDGE_ALLOWED_DOMAINS_KEY` | Redis key for allowed hostnames | `tls:allowed_domains` |
| `PLATFORM_DOMAINS` | Comma-separated platform hosts (not custom domains) | `que.qubickle.com,localhost` |

### C.5 Cron Schedule

| Cron | Endpoint | Auth | Frequency |
|------|----------|------|-----------|
| Verify pending | `POST /api/public/cron/tenant-domain-verify` | `CRON_SECRET` | Every 5–15 min |
| Recheck + revoke | `POST /api/public/cron/domain-recheck` | `CRON_SECRET` | Every 15–30 min |

pg_cron example:
```sql
SELECT cron.schedule('domain-verify', '*/10 * * * *',
  $$SELECT net.http_post('https://app.que.qubickle.com/api/public/cron/tenant-domain-verify',
    headers := jsonb_build_object('x-cron-secret', current_setting('app.cron_secret')))::int$$);

SELECT cron.schedule('domain-recheck', '*/20 * * * *',
  $$SELECT net.http_post('https://app.que.qubickle.com/api/public/cron/domain-recheck',
    headers := jsonb_build_object('x-cron-secret', current_setting('app.cron_secret')))::int$$);
```

### C.6 Disaster Recovery — Cert Re-Issuance After Restore

After a full DR restore:
1. Run the verify cron to re-validate all domains against DNS.
2. Run the recheck cron to revoke any domains whose verification records are gone.
3. The `scheduleMissingCertRetries()` function will automatically re-enqueue cert issuance for verified domains.
4. Monitor `/admin/security` → Domain health section for cert issuance progress.

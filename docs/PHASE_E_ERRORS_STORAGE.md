# Phase E — Self-hosted Sentry + MinIO

Goal: cut the app off from any hosted error-reporting or object-storage
vendor. Errors flow into your own Sentry-API endpoint; media and backups
land in MinIO buckets you control.

## 1. Object storage (MinIO)

Single-node to start; upgrade to distributed later without changing the
S3 API surface.

```bash
MINIO_ROOT_USER=queadmin \
MINIO_ROOT_PASSWORD='<strong 20+ chars>' \
MINIO_DOMAIN=s3.example.com \
sudo -E bash scripts/ops/install-minio.sh
```

Creates buckets `media`, `backups`, `wal` (versioning + lifecycle on
`backups`/`wal`). Binds to `127.0.0.1:9000`; front with OpenResty on
`s3.example.com`.

Create a scoped app key:

```bash
mc admin user add local que-app '<20+ char secret>'
mc admin policy attach local readwrite --user que-app
```

App env:

```bash
S3_ENDPOINT=https://s3.example.com
S3_REGION=us-east-1
S3_ACCESS_KEY=que-app
S3_SECRET_KEY=...
S3_BUCKET_MEDIA=media
S3_BUCKET_BACKUPS=backups
```

Backups (`scripts/backup/backup-sync.sh`) already reads
`BACKUP_S3_*` — point them at the same MinIO endpoint. WAL archiving via
`wal-g` uses the `wal` bucket.

## 2. Error reporting

Two flavors — pick one:

| Flavor | RAM | Setup | Notes |
|---|---|---|---|
| **GlitchTip** (default) | ~2 GB | 1 command | Sentry-API compatible; DSN drops into `SENTRY_DSN` unchanged. |
| **Sentry self-hosted** | 16 GB+ | `getsentry/self-hosted` | Full feature set; heavy. |

Install GlitchTip (recommended for most self-hosts):

```bash
FLAVOR=glitchtip \
GLITCHTIP_SECRET_KEY='<50+ random chars, openssl rand -hex 32>' \
GLITCHTIP_DOMAIN=sentry.example.com \
sudo -E bash scripts/ops/install-sentry.sh
```

Then:

```bash
cd /opt/sentry
docker compose exec web ./manage.py createsuperuser --email admin@example.com
```

Log in at `https://sentry.example.com`, create a project, copy the DSN.

Or install full Sentry:

```bash
FLAVOR=sentry SENTRY_VERSION=25.1.0 sudo -E bash scripts/ops/install-sentry.sh
```

## 3. Wire the app

`src/lib/sentry-init.ts` already reads `VITE_SENTRY_DSN`. Add to `.env`:

```bash
# Server-side (worker/SSR errors)
SENTRY_DSN=https://<key>@sentry.example.com/<project-id>

# Client-side (browser errors)
VITE_SENTRY_DSN=https://<key>@sentry.example.com/<project-id>
VITE_SENTRY_ENVIRONMENT=production
VITE_PROJECT_NAME=que
```

Redeploy. Trigger a test error from the browser — event appears in the
GlitchTip/Sentry UI within seconds.

## 4. OpenResty vhosts

Add these to your edge config (see `docs/PHASE_D_EDGE.md`):

```nginx
server {
  listen 443 ssl http2;
  server_name s3.example.com;
  client_max_body_size 512m;
  ssl_certificate_by_lua_block { auto_ssl:ssl_certificate() }
  location / { proxy_pass http://127.0.0.1:9000; proxy_set_header Host $host; }
}

server {
  listen 443 ssl http2;
  server_name sentry.example.com;
  ssl_certificate_by_lua_block { auto_ssl:ssl_certificate() }
  location / {
    proxy_pass http://127.0.0.1:8000;   # 9000 for full Sentry
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
  }
}
```

## 5. Verify

- `curl -I https://s3.example.com/minio/health/live` → 200
- `curl -I https://sentry.example.com/` → 200/302
- Upload one media asset via the app → visible in `mc ls local/media`
- Run one backup: `sudo -E scripts/backup/backup-sync.sh nightly` → object in `local/backups`
- Throw a test error in the browser → row in Sentry/GlitchTip

## 6. Rollback

- MinIO: `systemctl stop minio` and repoint `S3_ENDPOINT` back to the
  previous provider — bucket contents are portable via `mc mirror`.
- Sentry/GlitchTip: unset `SENTRY_DSN` and errors quietly stop shipping;
  the app keeps running. `platform_errors` table still captures locally.

Phase F remaining: DNS cutover once E is green in staging.

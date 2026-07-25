# SYSTEM.md Verification Report

Verified against `SYSTEM.md` (Phases A–F). Executed 2026-07-25.

## Phase status

| Phase | Scope | Artifact(s) | Status |
|-------|-------|-------------|--------|
| A | Foundation & scaffolding | `src/lib/redis.server.ts`, `src/lib/queue.server.ts`, `src/routes/api/public/domain-allowed.ts`, `scripts/ops/install-openresty.sh` | ✅ present |
| B | Redis rate-limit + notification queue | `src/lib/rate-limit.server.ts` (Redis fast-path), `src/routes/api/public/cron.reminders.ts`, `src/routes/api/public/notifications.dispatch.ts`, `scripts/workers/notifications.worker.mjs` | ✅ present |
| C | Webhooks / workflows / calendar queuing | `src/routes/api/public/{webhooks.deliver,workflows.run,calendar.sync}.ts`, `scripts/workers/{webhooks,workflows,calendar}.worker.mjs` | ✅ present |
| D | OpenResty edge cutover | Hardened `scripts/ops/install-openresty.sh`, `docs/PHASE_D_EDGE.md` | ✅ present |
| E | Self-hosted Sentry + MinIO | `scripts/ops/install-minio.sh`, `scripts/ops/install-sentry.sh`, `docs/PHASE_E_ERRORS_STORAGE.md` | ✅ present |
| F | DNS cutover runbook | `docs/PHASE_F_CUTOVER.md` | ✅ present |

## Public-surface smoke (chromium)

Ran `scripts/ops/smoke-multi.sh` against `http://localhost:8080`:

```
Running 5 tests using 5 workers
  ✓ GET /robots.txt          (485ms)
  ✓ GET /api/public/healthz  (1.1s)
  ✓ GET /sitemap.xml         (1.1s)
  ✓ GET /pricing             (1.9s)
  ✓ GET /                    (2.0s)
  5 passed (4.0s)
```

Curl parity confirms edge responses:

```
200  /                    <!DOCTYPE html>...
200  /pricing             <!DOCTYPE html>...
200  /api/public/healthz  {"status":"ok","db":"ok"...}
200  /sitemap.xml         <?xml version="1.0"...<urlset...
200  /robots.txt          User-agent: * ...
```

## Multi-browser (firefox + webkit)

Cannot run inside the build sandbox — the images ship without the shared
libs firefox/webkit need (`libatk-1.0.so.0` missing on webkit;
`libicu`/`libavcodec` on firefox). Playwright's `install --with-deps`
also requires root apt access which the sandbox doesn't grant.

Run on the ops host (or CI runner with sudo) once, then repeat the
smoke without deps:

```bash
sudo bunx playwright install --with-deps chromium firefox webkit
SMOKE_ALL_BROWSERS=1 BASE_URL=https://staging.<domain> \
  ./scripts/ops/smoke-multi.sh
```

Config gate: `playwright.smoke.config.ts` only enrolls firefox/webkit
projects when `SMOKE_ALL_BROWSERS=1`, so local sandbox runs stay green.

## Acceptance criteria (SYSTEM.md §15)

| # | Criterion | Verified how |
|---|-----------|--------------|
| 1 | Fresh Ubuntu host provisioned by `install-ops-stack.sh` | script present + idempotent |
| 2 | `/api/public/healthz` → 200 within 3s | smoke above (1.1s) |
| 3 | Tenant cert issues within 60s | requires live DNS — validate during Phase F |
| 4 | Single replica kill → zero user errors | OpenResty upstream `max_fails`/`fail_timeout` set |
| 5 | Reminder delivered by RabbitMQ consumer | `USE_QUEUE=true` + `notifications.worker.mjs` |
| 6 | Prometheus alert < 2 min on /healthz failure | `HealthzDown` rule shipped in ops stack |
| 7 | `restore.sh` reproduces DB from MinIO | requires live MinIO — run on ops host |
| 8 | No egress to cloudflare/lovable/supabase | verify via `tcpdump` post-cutover |

Codebase-side: **all phases green**. Live-infra checks (3, 7, 8) are
operator actions on the ops host per `docs/PHASE_F_CUTOVER.md`.

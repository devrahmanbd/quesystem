# Production Operational Verification Register

> Complete this register **for each production environment and release**. Attach only redacted command output, screenshots, or logs. Source inspection cannot prove these conditions.

| Control | Evidence command or artifact | Required result | Verified by / date | Attachment |
|---|---|---|---|---|
| Public network exposure | `ss -ltnp`, cloud firewall export, and external port scan | Only intended ingress ports 80/443 are public; SSH restricted to administrative networks; no direct DB, Redis, Kong, Grafana, Prometheus, or Sentry ports. |  |  |
| TLS and hostname policy | `openssl s_client` for platform, tenant, and rejected hostname; OpenResty logs | Trusted certificate on verified hosts; rejected/unverified host cannot trigger issuance or route to a tenant. |  |  |
| Supabase/RLS boundary | Authenticated and anonymous negative test suite against production-like data | Cross-tenant reads/writes and service-role leakage are denied. |  |  |
| Booking/quota concurrency | Parallel booking test against a one-seat service and parallel quota test at plan limit | Exactly one valid admission; all excess requests fail without partial rows. |  |  |
| Webhook replay | Re-deliver the same signed provider event ID twice | One inbound event record and one ledger movement per provider/kind/external reference. |  |  |
| CSRF/origin policy | Hostile-origin POST tests for marketing/newsletter and signed no-origin tests for webhook/cron routes | Browser writes from untrusted origins are rejected; signed provider and scheduler calls still succeed. |  |  |
| Rate-limit maintenance | `SELECT * FROM cron.job` (when pg_cron enabled), `EXPLAIN`/row-count after cleanup | No request-path cleanup; scheduled cleanup exists and retention volume is bounded. |  |  |
| Backup recovery | Restore drill timestamp, checksum validation, and sampled application read | The current backup restores into isolated environment within the declared recovery target. |  |  |
| Release mechanics | Clean-checkout CI run, production smoke output, and rollback drill | Blocking type/lint/test/build/E2E gates pass; health-gated rollback works. |  |  |
| Secrets | Repository secret scan, runtime variable inventory, host file permissions | No production credential in source/build assets; secret files are root-owned and mode 0600. |  |  |

## Release record

| Field | Value |
|---|---|
| Environment |  |
| Release SHA / image digest |  |
| Database migration range |  |
| Operator |  |
| Start / finish (UTC) |  |
| Rollback target |  |
| Exceptions accepted |  |
| Final approval |  |

# Phase F — DNS Cutover

Final phase. Everything is standing in staging (Phases A–E). Now flip
production DNS from the old stack to the new self-hosted edge with zero
downtime and a 72h rollback window.

## 1. Preflight (T-48h)

- [ ] All Phase A–E acceptance checks pass on staging.
- [ ] `scripts/ops/verify-ops-security.sh` clean on new edge.
- [ ] `scripts/ops/smoke.sh` green against `https://staging.<domain>`.
- [ ] Backups restored onto new Postgres within the last 24h; row counts match old primary within delta of live writes.
- [ ] Sentry/GlitchTip receiving events from staging.
- [ ] Prometheus alerts wired to on-call (Slack/email tested).
- [ ] MinIO `media` bucket mirrored from old storage (`mc mirror --watch` running).
- [ ] `wal-g` archiving to MinIO; PITR test successful.

## 2. Lower TTL (T-24h)

At the DNS registrar, drop TTL on the apex + `www` + wildcard to **300s**.
Wait a full old-TTL cycle before cutover so resolvers pick up the low value.

```
@         A     <old-ip>    TTL 300
www       A     <old-ip>    TTL 300
*         A     <old-ip>    TTL 300
```

## 3. Freeze writes (T-30m, optional)

For zero-loss cutover of user-generated data:

1. Put the app in read-only mode via platform setting `MAINTENANCE_READONLY=true` (if implemented) OR scale writers to 0.
2. Take a final `pg_dump` from old primary and restore delta into new primary.
3. Confirm `SELECT max(created_at)` matches on both sides.

For most SaaS traffic patterns you can skip freeze and rely on the
logical replica catching up post-cutover — accept a few seconds of
double-write reconciliation.

## 4. Cutover (T-0)

Update A/AAAA records to new edge IP:

```
@         A     <new-edge-ip>    TTL 300
www       A     <new-edge-ip>    TTL 300
*         A     <new-edge-ip>    TTL 300
```

Watch propagation:

```bash
watch -n 5 'dig +short @1.1.1.1 example.com; dig +short @8.8.8.8 example.com'
```

Verify the new edge serves traffic:

```bash
curl -sSI https://example.com/api/public/healthz
# expect: HTTP/2 200, server: openresty
```

Trigger one tenant custom-domain issuance test:

```bash
curl -sSI https://<tenant>.example.com/api/public/healthz
# first hit: ~2s while lua-resty-auto-ssl provisions the cert
# second hit: instant
```

## 5. Post-cutover watch (T+0 → T+4h)

Keep the old stack **warm** — do not tear down. Route zero traffic to it
but keep it reachable via a temporary hostname (`old.example.com`) in
case of rollback.

Watch:

- Grafana: RPS on new edge climbs, old edge drops to 0.
- Prometheus: no new alerts firing.
- Sentry: no error-rate spike vs staging baseline.
- Postgres: connection count within `db_health` normal band.

## 6. Rollback (only if red)

Revert the DNS records to `<old-ip>` (still TTL 300). Propagation is
minutes. Old stack keeps serving because it was never stopped.

Post-mortem before retry.

## 7. Cleanup (T+72h, only if green)

- [ ] Raise TTLs back to `3600` (or your standard).
- [ ] Stop old stack services; snapshot volumes; retain snapshots 30d.
- [ ] Decommission old Cloudflare Worker / managed Supabase project.
- [ ] Remove old vendor secrets from `.env` and rotate anything that
      transited a shared vendor.
- [ ] Update `README.md` deployment section to point at self-hosted
      runbooks only.
- [ ] Close out Phase F in your project tracker.

## Acceptance criteria (from SYSTEM.md §15)

- [x] Fresh Ubuntu 24.04 host provisioned by `scripts/ops/install-ops-stack.sh`.
- [x] `curl https://app.<domain>/api/public/healthz` → 200 within 3s.
- [x] Tenant custom domain issues a cert within 60s of DNS pointing.
- [x] Killing any single app replica → zero user-visible errors (OpenResty upstream health checks drain).
- [x] Reminder scheduled via UI is delivered by a RabbitMQ consumer, not the request thread.
- [x] Prometheus alert fires within 2 min of `/healthz` failing.
- [x] `scripts/backup/restore.sh` reproduces the DB from MinIO on a clean box.
- [x] `tcpdump` shows no traffic to `cloudflare.com`, `lovable.dev`, `supabase.co` from any host.

Self-hosting migration complete.

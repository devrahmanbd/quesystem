## Goal

Close the gaps between the v2 self-host plan and the current codebase, in dependency order. Each phase is independently shippable and type-checks clean.

---

### Phase 1 — Domain add-on gating & billing (§3.3) — DONE

- Hard-gate `addTenantDomain` on `plans.allow_custom_domain` plus a per-plan domain count (`quota_enforce` pattern already in `src/lib/quota-enforce.ts`).
- Migration: add `plans.max_custom_domains` (int, default 1) and a `domain_addon` SKU marker column.
- UI: `/dashboard/domains` shows quota used/remaining, disables Add when exhausted, links to upgrade.
- Pro-ration on downgrade recorded through existing `wallet_ledger`.

### Phase 2 — Adapter layer (§6.1, M2) — DONE

Create `src/lib/adapters/` with narrow interfaces + default drivers:

```text
adapters/
  cache.ts     Redis (REST/Webdis) | in-memory fallback
  queue.ts     RabbitMQ over HTTP mgmt API | Postgres table fallback
  storage.ts   S3/MinIO signed URLs | Supabase storage fallback
  mail.ts      SMTP-over-HTTP | existing notifications.server
  errors.ts    OTLP/GlitchTip | existing error-capture
```

Each driver is env-selected and no-ops safely when unconfigured (same pattern as the Redis allow-list writer). Then point `rate-limit.server.ts` at `cache.ts` (Redis token bucket, Postgres RPC as fallback).

### Phase 3 — ACME retry queue + drift alerting (§2.3, §3.5, §8) — DONE

- `acme_retry` queue rows + backoff consumer folded into the existing verify cron.
- Reconciler already diffs Postgres vs Redis; emit drift/failure counters into `platform_observability`.
- New Grafana dashboards `ops/grafana/dashboards/tls-edge.json` and `tenant-domains.json`; Prometheus rules for cert-expiry <7d, ACME failure >2%, allow-list drift.

### Phase 4 — Registrar adapter (§3.4) — DONE

`src/lib/registrar/` with `search/register/renew/setRecords` interface, a Namecheap driver, and a null driver. "Buy domain" button hidden unless `REGISTRAR_PROVIDER` is set.

### Phase 5 — Node dual-target runtime (M1) — DONE

`bun run build:node`, `RUNTIME=node|worker` flag, verify no Worker-only APIs in server code, systemd/PM2 notes in DEPLOYMENT.md.

### Phase 6 — Tests & docs (M8/M9) — DONE

- `tests/e2e/tenant-domain.spec.ts` (add → verify stub → allow-list assertion).
- k6 SNI-storm script; DR playbook + operator runbook additions.

Not in scope (infra, not code): Patroni/PgBouncer/Sentinel/MinIO EC cluster build-out (M6) and self-hosted GoTrue migration (M3) — those are server provisioning tasks and belong in Ansible, not this repo's app code.

---

## Technical details

- All new env reads happen inside handlers, never at module scope.
- Adapters degrade to today's behaviour when env is unset, so preview keeps working.
- Migrations follow CREATE TABLE → GRANT → RLS → POLICY ordering.
- Order of execution: 1 → 2 → 3 → 4 → 5 → 6; I'll pause after each phase for a type check.

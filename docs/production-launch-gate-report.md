# Production Launch Gate — Phase 31

**Status:** Implemented · **Contract:** v31.0.0 · **Committed:** pending

---

## Purpose

Phase 31 consolidates the outstanding Phase 12 gaps with hardening context into a single production launch gate. The gate answers one question:

> Is QUE ready to receive production traffic without unacceptable risk?

The gate refuses launch when any required check is red, any required check is `not_run`, or the overall pass rate falls below 90%. Optional checks (e.g., gitleaks in local dev) may fail without blocking.

---

## Launch Gate Contract

**Contract version:** `31.0.0`
**Upstream contracts:** `release-readiness` v10.0.0 (Phase 10), `launch-gate` v31.0.0 (Phase 31)

### Gate Categories

| Category | Gates | Required |
|----------|-------|----------|
| Hardening (Phases 13–30) | 17 | All |
| E2E suites | 4 | All |
| Visual QA (390/430/768/1024/1440) | 4 | All |
| Disaster recovery | 3 | All |
| Compliance | 3 | All |
| Infrastructure | 4 | 3 required, 1 optional |

**Total:** 32 gates · **Required:** 31 · **Optional:** 1 (gitleaks in local dev)

---

## Gate Definitions

### Hardening (Phases 13–30)

| ID | Phase | What it verifies |
|----|-------|-----------------|
| `tenant-isolation` | 13 | RLS policies + `requireCompanyAccess` + cross-tenant E2E |
| `rate-limiting` | 14 | 4-tier registry, fail-closed, circuit breaker |
| `blocklist-abuse` | 15 | Blocklist + abuse reporting + moderation pipeline |
| `carding-defense` | 16 | Carding velocity + payment fraud defense |
| `invite-ato` | 17 | Invite token hygiene + step-up reauthentication |
| `disaster-recovery` | 18 | Backup age + WAL gap + drill lifecycle |
| `embedding` | 19 | Origin allowlist + embed analytics |
| `custom-domains` | 20 | DNS revocation + tenant isolation in serving |
| `api-v1` | 21 | Scoped API keys + REST surface + webhook retry |
| `webhooks` | 22/23 | HMAC signatures + delivery engine + dead letter |
| `mcp-server` | 24 | 19 tools, per-tool rate limits, scope enforcement |
| `integrations` | 25 | Secret encryption + health monitoring + circuit breakers |
| `failure-matrices` | 26 | Redis/Supabase/Notification/Timezone/Load failures |
| `auth-depth` | 27 | TOTP MFA + recovery codes + SSO readiness |
| `security-ops` | 28 | Chain hash + Prometheus alerts + incident playbooks |
| `compliance` | 29 | GDPR erasure + evidence pack + SECURITY.md |
| `hardening-gate-suite` | 30 | Composed 65-test gate |

### E2E

| ID | What it verifies |
|----|-----------------|
| `e2e-public-pages` | All 22+ flagship pages load with correct shell (smoke test) |
| `e2e-dashboard-personas` | Dashboard renders for super_admin, owner, staff personas |
| `e2e-cross-tenant` | Cross-tenant booking isolation proof via Playwright |
| `e2e-webhook-ssrf` | Webhook SSRF canary blocks private/internal IPs |

### Visual QA

| ID | Breakpoint | What it verifies |
|----|-----------|-----------------|
| `visual-390` | 390×844 | No horizontal overflow, shell intact, all sections visible |
| `visual-768` | 768×1024 | Responsive grid, nav collapses, footer single |
| `visual-1024` | 1024×768 | Nav and hero render correctly |
| `visual-1440` | 1440×900 | Flagship layout correct |

Visual QA covers all 22 flagship pages at each breakpoint.

### Disaster Recovery

| ID | Threshold | What it verifies |
|----|-----------|-----------------|
| `dr-drill-30d` | ≤30 days | Last restore drill completed within 30 days |
| `dr-rpo` | <24h | Backup age within RPO target |
| `dr-wal-gap` | <5min | WAL archive gap within threshold |

### Compliance

| ID | What it verifies |
|----|-----------------|
| `compliance-evidence-pack` | `docs/compliance-evidence-pack.md` renders as navigable doc set |
| `security-page-claims` | Security page claims match pack contents one-to-one |
| `erasure-tier1-pii` | Erasure test proves no residual PII in Tier 1 tables |

### Infrastructure

| ID | Required | What it verifies |
|----|----------|-----------------|
| `smoke-test` | Yes | All flagship pages respond with correct shell |
| `observability-baseline` | Yes | Prometheus alerts + metrics active |
| `typescript-clean` | Yes | Zero TypeScript compilation errors |
| `no-secret-scan-findings` | No | gitleaks finds zero secrets (enforced in CI) |

---

## Verdict Rules

A launch is permitted when **all** of the following are true:

1. Every required gate has `passed: true`.
2. No gate is in a `skipped` (not_run) state.
3. Overall pass rate ≥ 90%.

The verdict is written to `tests/.artifacts/launch-gate-verdict.json` with:

```json
{
  "contractVersion": "31.0.0",
  "timestamp": "2026-08-19T18:43:00.000Z",
  "commit": "abc123",
  "overall": "pass" | "fail",
  "results": [ /* 32 gate results */ ],
  "passed": 32,
  "failed": 0,
  "skipped": 0,
  "requiredFailed": [],
  "durationMs": 12450
}
```

---

## How to Run

### Full launch gate

```bash
bun run tests/scripts/run-launch-gate.ts
```

### Individual gate suites

```bash
# Hardening gate (65 tests)
npx vitest run tests/hardening-gate.test.ts

# Production launch gate contract (15 tests)
npx vitest run tests/unit/production-launch-gate.test.ts

# Visual QA across all pages at all breakpoints
npx playwright test tests/e2e/production-launch-qa.spec.ts
```

### CI

The launch gate runs as part of the `hardening-gate` workflow on every PR to `main`. A merge is blocked when any required gate is red.

---

## Artifacts

| Artifact | Path | Purpose |
|----------|------|---------|
| Gate contract | `src/lib/production-launch-gate.ts` | Defines 32 gates, categories, verdict rules |
| Gate runner | `tests/scripts/run-launch-gate.ts` | Executes all checks, writes verdict JSON |
| Contract tests | `tests/unit/production-launch-gate.test.ts` | 15 unit tests for the gate logic |
| Visual QA | `tests/e2e/production-launch-qa.spec.ts` | Playwright spec for all pages × all breakpoints |
| Verdict | `tests/.artifacts/launch-gate-verdict.json` | Machine-readable launch decision |

---

## CI Integration

Added to `.github/workflows/hardening-gate.yml`:

- New job `launch-gate` runs `tests/scripts/run-launch-gate.ts`
- Uploads `launch-gate-verdict.json` as an artifact
- Required check on every PR to `main`

---

## Pre-flight Checklist

Before running the launch gate against a real deployment:

1. [ ] Supabase seeded with test data (`tests/scripts/seed-test-data.ts`)
2. [ ] DR drill completed within 30 days
3. [ ] Backup health artifact available (`tests/.artifacts/backup-health.json`)
4. [ ] WAL gap artifact available (`tests/.artifacts/wal-gap.json`)
5. [ ] Capture matrix available (`tests/.artifacts/capture-matrix.json`)
6. [ ] Persona state artifacts available (`tests/.artifacts/release-*.json`)
7. [ ] Cross-tenant proof available (`tests/.artifacts/cross-tenant-proof.json`)
8. [ ] Server running on `BASE_URL` (default: `http://localhost:4321`)

When any pre-flight artifact is missing, the corresponding gate returns a typed `not_run` or `fail` — never a silent pass.

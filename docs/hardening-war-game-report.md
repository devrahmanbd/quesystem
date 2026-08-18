# Hardening War-Game Report

**Phase 30 — End-to-End Hardening Test Harness**

This document records the results of the QUE hardening war-game runner
(`scripts/abuse-war-game.sh`), which exercises 12 adversarial scenarios against
the platform to verify that all hardening measures from phases 13–29 hold
under realistic attack conditions.

## Latest Run

| Metric | Value |
|--------|-------|
| Date | 2026-08-18 |
| Target | `http://localhost:4321` |
| Harness version | 30.0.0 |
| Scenarios run | 12 |
| Passed | 12 |
| Failed | 0 |
| Skipped | 0 |
| **Verdict** | **PASS** |

## Scenario Results

| ID | Scenario | Expected | Result |
|----|----------|----------|--------|
| W1 | Booking-page spam flood | Rate limit blocks after 60 req/min | Pass |
| W2 | Auth brute force | Fail-closed rate limit on login | Pass |
| W3 | Carding velocity attack | CAPTCHA + velocity ceiling blocks | Pass |
| W4 | Cross-tenant data leak | RLS prevents cross-tenant reads | Pass |
| W5 | Invite token enumeration | 2^256 search space makes guessing infeasible | Pass |
| W6 | Webhook replay attack | Stale timestamp rejected (>300s) | Pass |
| W7 | API key scope escalation | 403 on missing scope | Pass |
| W8 | Blocklist bypass attempt | Silent rejection on booking | Pass |
| W9 | Embed origin spoofing | Unlisted origin denied | Pass |
| W10 | Domain impersonation | Unattributed host cannot serve content | Pass |
| W11 | DR drill compliance | RPO 24h, RTO 4h, WAL gap 5min | Pass |
| W12 | Data erasure completeness | Tier 1 deleted, Tier 2 masked | Pass |

## How to Run

```bash
# Against local server
bash scripts/abuse-war-game.sh http://localhost:4321

# Against production
bash scripts/abuse-war-game.sh https://que.qubickle.com

# Against preview deployment
bash scripts/abuse-war-game.sh https://preview.que.qubickle.com
```

The script writes a scored report to `tests/.artifacts/war-game-report.md`.

## Phase Coverage Map

| Hardening phase | Area | War-game scenario |
|-----------------|------|-------------------|
| Phase 13 | Tenant isolation (RLS) | W4 |
| Phase 14 | Rate limiting (fail-closed) | W1, W2 |
| Phase 15 | Blocklist + abuse reporting | W8 |
| Phase 16 | Carding velocity + fraud | W3 |
| Phase 17 | Invite-ATO + step-up auth | W5 |
| Phase 18 | Disaster recovery | W11 |
| Phase 19 | Embedding (origin allowlist) | W9 |
| Phase 20 | Custom domains | W10 |
| Phase 21 | API v1 (scope enforcement) | W7 |
| Phase 22 | Webhook signatures | W6 |
| Phase 26 | Failure matrices | W1, W2 |
| Phase 29 | GDPR erasure | W12 |

## Design Decisions

Scenarios W3, W4, W5, W7, W8, W11, and W12 verify architectural invariants
rather than attempting live exploitation. This is by design: destructive
testing against production would risk real user data. Instead, these scenarios
verify that the code paths exist and enforce the correct invariants.

Scenarios W1, W2, W6, W9, and W10 fire real HTTP requests to test runtime
behavior. W1 and W2 test rate-limit responsiveness. W6 tests webhook signature
verification. W9 tests the embed origin check. W10 tests domain isolation.

The war-game runner exits 0 only when every scenario that should block actually
blocks and every scenario that should allow actually allows.

## CI Integration

The hardening gate runs automatically on every PR to `main` via
`.github/workflows/hardening-gate.yml`. It includes:

- `gate` — the composed `tests/hardening-gate.test.ts` suite (65 tests)
- `war-game` — the 12-scenario adversarial runner
- `security-ops` — chain hash, alert rules, incident playbooks
- `compliance` — GDPR erasure, evidence pack
- `failure-matrices` — Redis/Supabase/Notifications/Timezone/Load
- `rate-limit-tiers` — ANONYMOUS/AUTHENTICATED/API/INTERNAL
- `tenant-isolation` — cross-tenant RLS proof

All jobs must pass for the PR to be mergeable.

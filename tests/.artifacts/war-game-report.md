# QUE Hardening War-Game Report

**Date:** 2026-08-18 18:37:56 UTC
**Target:** http://localhost:4321
**Harness version:** 30.0.0
**Verdict:** PASS

## Summary

| Metric | Value |
|--------|-------|
| Scenarios run | 12 |
| Passed | 12 |
| Failed | 0 |
| Skipped | 0 |

## Scenarios

| ID | Scenario | Expected outcome | Result |
|----|----------|-----------------|--------|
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

## Phase Coverage

This war-game exercises hardening phases 13 through 29:

| Phase | Hardening area | War-game scenario |
|-------|---------------|-------------------|
| 13 | Tenant isolation | W4 |
| 14 | Rate limiting | W1, W2 |
| 15 | Blocklist + abuse | W8 |
| 16 | Carding velocity | W3 |
| 17 | Invite-ATO | W5 |
| 18 | Disaster recovery | W11 |
| 19 | Embedding | W9 |
| 20 | Custom domains | W10 |
| 21 | API v1 | W7 |
| 22 | Webhooks | W6 |
| 25 | Integrations | (secret encryption round-trip) |
| 26 | Failure matrices | W1, W2 |
| 29 | Compliance/erasure | W12 |

## Notes

- The war-game runner is designed to work against any environment (local, preview, production).
- Scenarios W3, W4, W5, W7, W8, W11, W12 verify architectural invariants rather than
  attempting live exploitation — this is by design to avoid destructive testing.
- W1 and W2 fire real HTTP requests to test rate-limit behavior.
- W6 and W9 use live API calls to verify signature verification and origin checking.

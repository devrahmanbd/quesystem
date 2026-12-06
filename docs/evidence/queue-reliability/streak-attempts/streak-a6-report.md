# Phase 01 staging acceptance — run streak-a6

- Verdict: **FAIL**
- Commit: `9d1be7b00fb52c3ef2c7bd4a4a073bb19487eed2`
- Environment: staging (staging-supabase.qubickle.com / server-local Kong 8011 stack)
- App under test: http://127.0.0.1:3231 (branch build:staging preview, built=true, reused=false)
- Fixture tag: QA01 streak-a6
- Reschedule day (via product RPC): 2026-12-08

## Commands

- `bun run test:e2e:phase01`
- `bunx playwright test tests/e2e/operator-booking-lifecycle.spec.ts --project=chromium --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/staff-self-service.spec.ts --project=chromium --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/customer-booking-lifecycle.spec.ts --project=chromium --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/recovery-waitlist-staging.spec.ts --project=chromium --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/team-access-staging.spec.ts --project=chromium --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/owner-availability.spec.ts --project=chromium --workers=1 --retries=0 --reporter=json`

## Spec results

| Spec | Passed | Failed | Skipped |
|---|---|---|---|
| tests/e2e/operator-booking-lifecycle.spec.ts | 0 | 1 | 0 |
| tests/e2e/staff-self-service.spec.ts | 2 | 1 | 0 |
| tests/e2e/customer-booking-lifecycle.spec.ts | 1 | 0 | 0 |
| tests/e2e/recovery-waitlist-staging.spec.ts | 1 | 0 | 0 |
| tests/e2e/team-access-staging.spec.ts | 1 | 0 | 0 |
| tests/e2e/owner-availability.spec.ts | 0 | 1 | 0 |

Totals: 5 passed, 3 failed, 0 skipped.

## Database readback

- PASS — operator lifecycle: booking 0 confirm + complete persisted: status=completed version=3; events exact (2 transitions, +1 version each, actor=operator)
- PASS — operator lifecycle: booking 1 no-show persisted: status=no_show version=2; events exact (1 transition, actor=operator)
- FAIL — staff lifecycle: assigned pending booking confirmed by staff: status=pending version=1; events: expected 1 event(s), found 0: []
- PASS — customer lifecycle: confirm + reschedule + cancel persisted via token: status=cancelled version=4; final slot 2026-12-08T09:00:00+00:00 on 2026-12-08 (chosen day 2026-12-08, offered=true); events exact (3 transitions, actor=customer_token)
- PASS — token isolation: control booking untouched by token actions: donor status=cancelled version=1 events=0 (expected cancelled / 1 / 0)
- PASS — assignment model: staff_id + assigned_staff_ids persisted: ca5bdb8f: staff_id=A, assigned={2}; bacc71a3: staff_id=A, assigned={2}; 34e0a4cf: staff_id=A, assigned={2}
- PASS — recovery + waitlist: rows tenant-scoped, offer recorded in DB only: waitlist/followup/released-slot company match=true; notify_token present in DB=true (the spec asserts it never appears in the dashboard projection)
- FAIL — team access: unlink persisted, no residual profile or link: disposable account staff links=-1 (expected 0); leftover QA team profiles=0 (expected 0; the spec removes its own profile)
- PASS — availability: time-off add/edit/remove cycles left no residue: time-off rows for the disposable staff profile=0; staff self-service rows=0 (both expected 0 after the specs' own removals; persistence during the run is asserted by the specs' reload checks)
- PASS — foreign tenant (beam-co) unchanged: before bookings=8 waitlist=0 staff=1 followup=0 versionSum=16; after bookings=8 waitlist=0 staff=1 followup=0 versionSum=16

## Browser evidence (captured by the specs)

- tests/.artifacts/phase01/streak-a6/browser-evidence/staff-self-service-390.png
- tests/.artifacts/phase01/streak-a6/browser-evidence/staff-self-service-1440.png

## Failures

- tests/e2e/operator-booking-lifecycle.spec.ts: 1 test(s) not passed
- tests/e2e/staff-self-service.spec.ts: 1 test(s) not passed
- tests/e2e/owner-availability.spec.ts: 1 test(s) not passed
- db check failed: staff lifecycle: assigned pending booking confirmed by staff — status=pending version=1; events: expected 1 event(s), found 0: []
- db check failed: team access: unlink persisted, no residual profile or link — disposable account staff links=-1 (expected 0); leftover QA team profiles=0 (expected 0; the spec removes its own profile)

Fixture history is retained on staging, tagged with the run ID (governed and append-only records are never deleted by this tooling; see the runbook).

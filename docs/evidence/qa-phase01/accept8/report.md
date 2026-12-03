# Phase 01 staging acceptance — run accept8

- Verdict: **FAIL**
- Commit: `16404ede56a3b00d375903e235df35515ceb584b`
- Environment: staging (staging-supabase.qubickle.com / server-local Kong 8011 stack)
- App under test: http://127.0.0.1:3227 (branch build:staging preview, built=true, reused=false)
- Fixture tag: QA01 accept8
- Reschedule day (via product RPC): 2026-12-11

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
| tests/e2e/staff-self-service.spec.ts | 3 | 0 | 0 |
| tests/e2e/customer-booking-lifecycle.spec.ts | 1 | 0 | 0 |
| tests/e2e/recovery-waitlist-staging.spec.ts | 0 | 1 | 0 |
| tests/e2e/team-access-staging.spec.ts | 1 | 0 | 0 |
| tests/e2e/owner-availability.spec.ts | 1 | 0 | 0 |

Totals: 6 passed, 2 failed, 0 skipped.

## Database readback

- PASS — operator lifecycle: booking 0 confirm + complete persisted: status=completed version=3; events exact (2 transitions, +1 version each, actor=operator)
- PASS — operator lifecycle: booking 1 no-show persisted: status=no_show version=2; events exact (1 transition, actor=operator)
- PASS — staff lifecycle: assigned pending booking confirmed by staff: status=confirmed version=2; events exact (actor=operator)
- PASS — customer lifecycle: confirm + reschedule + cancel persisted via token: status=cancelled version=4; final slot 2026-12-11T11:30:00+00:00 on 2026-12-11 (chosen day 2026-12-11, offered=true); events exact (3 transitions, actor=customer_token)
- PASS — token isolation: control booking untouched by token actions: donor status=cancelled version=1 events=0 (expected cancelled / 1 / 0)
- PASS — assignment model: staff_id + assigned_staff_ids persisted: eec4229d: staff_id=A, assigned={2}; af46aa18: staff_id=A, assigned={2}; 4e5e32b7: staff_id=A, assigned={2}
- PASS — recovery + waitlist: rows tenant-scoped, offer recorded in DB only: waitlist/followup/released-slot company match=true; notify_token present in DB=true (the spec asserts it never appears in the dashboard projection)
- PASS — team access: unlink persisted, no residual profile or link: disposable account staff links=0 (expected 0); leftover QA team profiles=0 (expected 0; the spec removes its own profile)
- FAIL — availability: time-off add/edit/remove cycles left no residue: time-off rows for the disposable staff profile=0; staff self-service rows=1 (both expected 0 after the specs' own removals; persistence during the run is asserted by the specs' reload checks)
- PASS — foreign tenant (beam-co) unchanged: before bookings=4 waitlist=0 staff=1 followup=0 versionSum=8; after bookings=4 waitlist=0 staff=1 followup=0 versionSum=8

## Browser evidence (captured by the specs)

- tests/.artifacts/phase01/accept8/browser-evidence/staff-self-service-390.png
- tests/.artifacts/phase01/accept8/browser-evidence/staff-self-service-1440.png

## Failures

- tests/e2e/operator-booking-lifecycle.spec.ts: 1 test(s) not passed
- tests/e2e/recovery-waitlist-staging.spec.ts: 1 test(s) not passed
- db check failed: availability: time-off add/edit/remove cycles left no residue — time-off rows for the disposable staff profile=0; staff self-service rows=1 (both expected 0 after the specs' own removals; persistence during the run is asserted by the specs' reload checks)

Fixture history is retained on staging, tagged with the run ID (governed and append-only records are never deleted by this tooling; see the runbook).

# Phase 01 disposable acceptance — run disp-final2

- Verdict: **PASS**
- Commit: `d47c6c4327194babf3e297b7a00fa41a6cd39a24`
- Environment: disposable local Supabase + app stack (loopback only)
- App under test: http://127.0.0.1:3222 (Supabase API http://127.0.0.1:55421; stack owned=true, reused=false, kept=false)
- Fixture tag: QA01 disp-final2
- Reschedule day (via product RPC): 2026-12-17

## Commands

- `bun run test:e2e:phase01`
- `bunx playwright test tests/e2e/operator-booking-lifecycle.spec.ts --project=phase01 --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/staff-self-service.spec.ts --project=phase01 --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/customer-booking-lifecycle.spec.ts --project=phase01 --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/recovery-waitlist.spec.ts --project=phase01 --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/team-access.spec.ts --project=phase01 --workers=1 --retries=0 --reporter=json`
- `bunx playwright test tests/e2e/owner-availability.spec.ts --project=phase01 --workers=1 --retries=0 --reporter=json`

## Spec results

| Spec | Passed | Failed | Skipped |
|---|---|---|---|
| tests/e2e/operator-booking-lifecycle.spec.ts | 1 | 0 | 0 |
| tests/e2e/staff-self-service.spec.ts | 3 | 0 | 0 |
| tests/e2e/customer-booking-lifecycle.spec.ts | 1 | 0 | 0 |
| tests/e2e/recovery-waitlist.spec.ts | 1 | 0 | 0 |
| tests/e2e/team-access.spec.ts | 2 | 0 | 0 |
| tests/e2e/owner-availability.spec.ts | 1 | 0 | 0 |

Totals: 9 passed, 0 failed, 0 skipped, 0 spec(s) not executed.

## Database readback

- PASS — operator lifecycle: booking 0 confirm + complete persisted: status=completed version=3; events exact (2 transitions, +1 version each, actor=operator)
- PASS — operator lifecycle: booking 1 no-show persisted: status=no_show version=2; events exact (1 transition, actor=operator)
- PASS — staff lifecycle: assigned pending booking confirmed by staff: status=confirmed version=2; events exact (actor=operator)
- PASS — customer lifecycle: confirm + reschedule + cancel persisted via token: status=cancelled version=4; final slot 2026-12-17T09:00:00+00:00 on 2026-12-17 (chosen day 2026-12-17, offered=true); events exact (3 transitions, actor=customer_token)
- PASS — token isolation: control booking untouched by token actions: donor status=cancelled version=1 events=0 (expected cancelled / 1 / 0)
- PASS — assignment model: staff_id + assigned_staff_ids persisted: 16985fc7: staff_id=A, assigned={2}; 9a950ac9: staff_id=A, assigned={2}; 32fef23b: staff_id=A, assigned={2}
- PASS — recovery + waitlist: rows tenant-scoped, offer recorded in DB only: waitlist/followup/released-slot company match=true; notify_token present in DB=true (the spec asserts it never appears in the dashboard projection)
- PASS — team access: unlink persisted, no residual profile or link: disposable account staff links=0 (expected 0); leftover QA team profiles=0 (expected 0; the spec removes its own profile)
- PASS — availability: time-off add/edit/remove cycles left no residue: time-off rows for the disposable staff profile=0; staff self-service rows=0 (both expected 0 after the specs' own removals; persistence during the run is asserted by the specs' reload checks)
- PASS — foreign tenant (beam-co) unchanged: before bookings=0 waitlist=0 staff=1 followup=0 versionSum=0; after bookings=0 waitlist=0 staff=1 followup=0 versionSum=0

## Browser evidence (captured by the specs)

- tests/.artifacts/phase01/disp-final2/browser-evidence/staff-self-service-390.png
- tests/.artifacts/phase01/disp-final2/browser-evidence/staff-self-service-1440.png

The disposable stack was stopped after the run; fixture history was discarded with it. Sanitized evidence above is the retained record.

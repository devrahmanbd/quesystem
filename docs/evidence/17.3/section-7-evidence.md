# 17.3 §7 — Independent test evidence (executed 2026-11-18, commit e7b3487f)

No new test tooling was added: no fast-check, no Stryker. The
mechanisms below are the adopted ones (TLA+, the zero-dependency
property harness, the SQL authority specs, Playwright) plus
hand-applied mutation testing on the evaluator.

## Formal specification (TLA+)

`bash specs/booking-admission/check.sh` with the toolchain
(JAVA + TLA2TOOLS_JAR): exit 0. BookingAdmission clean
(deadlock-free, NoDoubleBooking holds); BookingAdmissionNaive
violates NoDoubleBooking (negative control holds). Without the
toolchain: exit 2 (skip signal). Logs: /tmp/matrix-173-formal.log,
/tmp/matrix-173-formal-notool.log. See also §6 controls 8–10.

## Property-based tests (seeded, zero-dependency harness)

Command: `bunx vitest run tests/unit/reward-properties.test.ts
tests/unit/rlhf-pairing-properties.test.ts
tests/unit/launch-gate-evaluator.test.ts` → exit 0, 42/42 passed
(log /tmp/pbt-173.log). 12 properties, 0 counterexamples:

| Property | Cases | Seed |
|---|---|---|
| reward-bounded | 500 | 42 |
| thumbs-precedence | 300 | 7 |
| rating-monotone | 300 | 11 |
| rating-clamp | 200 | 13 |
| rating-symmetry | 300 | 17 |
| pairing-filter-limit | 300 | 23 |
| pairing-real-prompt | 300 | 29 |
| pairing-channel | 300 | 31 |
| pairing-deterministic | 200 | 37 |
| verdict-equivalence | 300 | 101 |
| duplicate-always-fails | 200 | 103 |
| order-independence | 200 | 107 |

(The reward/pairing files also contain 3 example tests pinning
exact points; the evaluator file contains 27 example tests.)

## PostgreSQL integration (P1–P4 authority specs)

Two environments were used, and they disagree — that disagreement
is the finding.

Restored-copy runs (disposable supabase/postgres:17.6.1.136
container, staging snapshot restored, scripts run via their
local runners; log /tmp/matrix-pg-run.log):
- P1 booking-operations RLS: exit 0.
- P3 availability authority: exit 0.
- P2 booking-lifecycle authority: exit 3 — assertion "direct
  booking update unexpectedly succeeded".
- P4 booking-cancellation authority: exit 64 on the first attempt
  (wrong env: P4 needs SECURITY_TEST_TARGET=p4-local-disposable +
  P4_LOCAL_DATABASE_URL, not the P1–P3 docker-exec harness);
  re-run with the correct env: exit 3 — the same direct-update
  assertion (spec line 153).

Live-staging runs (spec .sql files executed directly against the
staging DB container as postgres; both files verified rollback-only:
BEGIN … RESET ROLE … ROLLBACK, zero COMMITs; companies count 2
before and after):
- P2: exit 0 (log /tmp/p2-live-staging.log).
- P4: exit 0 with --set=p4_target_marker=p4-disposable
  (log /tmp/p4-live-staging.log; without the variable the spec
  fails on the missing psql variable, not on an assertion).

Root cause, established from both directions: the direct-update
assertion expects `insufficient_privilege`, which requires the
`authenticated` role to LACK the UPDATE grant on bookings. The live
staging DB has exactly that (`authenticated=arDxtm`, no `w`).
No migration in the chain revokes UPDATE on bookings (two
migrations GRANT update to authenticated; the only bookings
revoke in the chain is INSERT). The revoke is manual, unrecorded
DB state. The dump carries the restrictive grant faithfully, but
a fresh image's default privileges grant ALL on every table
created during restore, and GRANT is additive — the restored
copy ends with `authenticated=arwdDxtm`, the UPDATE succeeds
(RLS still denies the row: UPDATE 0), and the spec's error-shape
expectation fails. Ground-truth probe (rolled back):
SET ROLE authenticated + UPDATE → UPDATE 0, no error.

Consequence: the 1.2 "P2/P4 green" evidence depends on manual DB
state the repo cannot reproduce. A fresh chain application and
any dump/restore both lack the revoke. Recording the revoke in a
migration (or restating the spec to assert the 0-row outcome) is
follow-up work, not done in 17.3. The practical isolation holds
in all environments (RLS denies the row); what fails is the
spec's expected error shape.

## Playwright journeys

Reused from §4 (no re-run in §7): gate run #2 executed
release-smoke, personas, cross-tenant, and the per-breakpoint QA
spec against staging; diag-3 characterized the failures
(React #419, empty blocked shells, /admin→/root redirect drift,
404 resource, HTTP 500 on /u/acme-studio/book, tracker contracts,
real overflows). See the §4 commit (e7b3487f) and §6 matrix.

## Negative controls (all behaved as specified)

- Naive TLA+ model violates NoDoubleBooking (above).
- Tampered-checksum drill: exit 1, zero evidence files (§6 #12).
- Truncated dump + empty-schema dump: FAILURE evidence (§6 #13–14).
- Evaluator: contradictory pass+skip, empty contract, empty commit
  all fail closed (§6 #1–9).
- Mutation testing (below): all three mutants killed.

## Mutation testing (evaluator, hand-applied, no Stryker)

Mirror under /tmp/mutant (evaluator + test + harness copies,
node_modules symlinked; repo tree untouched). Control: 30/30 pass.
- M1 (duplicate check removed): killed — 2 tests fail (example +
  duplicate-always-fails property).
- M2 (required skips do not block): killed — 2 tests fail (example
  + verdict-equivalence property).
- M3 (empty contract passes): killed — 1 test fails.
Logs: /tmp/mutant-{control,m1,m2,m3}.log. Runner:
~/workspace/173-mutation.sh.

## Not re-tried

Bombadil: no new trial. v0.7.10 remains BLOCKED against QUE
per the trial record; retry only on a newer release, and never
by weakening the CSP. No Bombadil coverage is claimed.

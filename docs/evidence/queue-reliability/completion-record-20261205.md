# Completion record — the two open items from the Queue Reliability round

Date: 2026-12-04 (server CET) / 2026-12-05 (owner +06). Branch
`integration/que-core-consolidation` @ `9d1be7b0`. Staging only;
production was not touched; no code was changed (this record and the
handoff entry are docs-only).

## Item 1 — apply migration 20261203090000 to staging: BLOCKED, not applied

**File:** `supabase/migrations/20261203090000_customer_account_booking_lifecycle.sql`
— 277 lines, sha256 `68095e394ed520a02fe30b8f21ce6846bbb5e796219691250fa87b8419ffbc1d`
(as committed). It drops the policy `"customer reads own bookings by
email"`, creates `"linked customer reads own bookings"`, replaces the
`booking_lifecycle_events_actor_kind_check` constraint (adding
`customer_account`), revokes EXECUTE on
`record_booking_lifecycle_event(...)` from PUBLIC/anon/authenticated/
service_role, creates the view `customer_account_booking_context`
(revoked from all API roles), the internal helpers
`customer_account_booking_actions` / `customer_account_booking_snapshot`
/ `customer_account_reschedule_has_quota` (revoked from all API roles),
and the RPC family `list_customer_account_bookings(text, integer)`,
`get_customer_account_reschedule_slots(text, uuid, integer, date)`,
`change_customer_account_booking(text, uuid, integer, text, timestamptz,
text)` (EXECUTE to authenticated only).

**Pre-state (staging catalog, verified before any attempt):**

- The RPC family and the view are absent (PostgREST probe returns
  PGRST202). The old email policy is present; the linked policy is not.
- `record_booking_lifecycle_event(uuid, uuid, text, booking_status,
  booking_status, integer, integer)` exists with exactly the signature
  the REVOKE targets; ACL grants EXECUTE to postgres, anon,
  authenticated, service_role.
- Every dependency exists with a matching signature:
  `check_rate_limit(text, text, integer, integer)`,
  `reschedule_offered_slots_authoritative(uuid, uuid, uuid, uuid[],
  date, integer, uuid)`, `booking_lifecycle_event_operation_id(uuid,
  integer)`, `customer_accounts`, the `booking_status` type, and all
  services/bookings columns the view reads.
- The actor_kind CHECK on staging is `(operator, customer_token,
  customer_email, system, customer_session)` — the state left by the
  already-applied `20261203210000` — and the table holds **41 rows
  with `actor_kind = 'customer_session'`** (operator 132,
  customer_token 63, system 56).

**Proof it does not apply as committed:** the file was executed inside
`BEGIN; … ROLLBACK;` with `ON_ERROR_STOP`. It failed at file line 16:

```
ERROR: check constraint "booking_lifecycle_events_actor_kind_check"
of relation "booking_lifecycle_events" is violated by some row
```

The transaction rolled back. Post-checks confirm the constraint text
and the bookings policy set are byte-identical to the pre-state, and a
fresh PostgREST probe still returns PGRST202. Staging is unchanged.

**Precise problem.** The migration's replacement CHECK is
`(operator, customer_token, customer_email, customer_account, system)`
— it omits `customer_session`, because the file was authored before
`20261203210000` existed. On staging, `20261203210000` is already
applied and its session RPCs have written 41 `customer_session` rows,
so the ADD CONSTRAINT fails validation. There is also a structural
problem behind the immediate one: applying this file alone would
remove `customer_session` from the allowed set and break the live
session-actions event inserts. The branch chain restores the union
only at `20261204170000_lock_session_booking_ownership.sql`, whose
CHECK is the six-value set `(operator, customer_token, customer_email,
customer_account, system, customer_session)`. Per the assignment rule
the committed file was **not** edited and no variant was improvised.

**Consequences.** unlink-privacy steps 3/6b remain failing on staging
(PGRST202 persists — re-probed after the dry run). The harness re-runs
that were predicated on a successful apply were not performed; the Q1
harness's last staging result (30/30, queue round) is unaffected
because nothing on staging changed.

**Recommended path (owner decision):** apply the remaining chain to
staging **in sequence**, with per-file catalog verification —
`20261203090000` first, then `20261204160000`,
`20261204170000`, `20261204180000` (the constraint state shows
`20261204170000` is not in effect on staging; the other two need the
same pre-state check) — or direct another approach.

## Item 2 — two consecutive fully green acceptance runs: NOT MET (stop rule reached)

Standard unchanged: `bun run test:e2e:phase01` twice consecutively,
fresh run IDs, zero skipped required tests, all six specs passing,
DB verification 10/10. Nothing was weakened: no timeout, assertion,
retry, or spec changes. All attempts ran as systemd-run units on the
current isolated-tenant fixture strategy (`qa01-<runId>`), preview on
`QUE_QA_PORT=3231`. Per-attempt reports are preserved on the server
at `tests/.artifacts/phase01/<runId>/report.md` and copied under
`streak-attempts/` beside this record.

| # | Run ID | Unit | Load start → end | Specs P/F/S | DB | Failure classes |
|---|--------|------|------------------|-------------|----|-----------------|
| 1 | streak-a1 | phase01-streak-a1 | 4.20 → 6.25 | 6/2/0 | 10/10 | operator: Calendar-agenda `toBeVisible` (5 s expect) on `QA01 streak-a1 0`; recovery-waitlist: 30 s test timeout |
| 2 | streak-a2 | phase01-streak-a2 | 6.90 → 6.03 | 5/3/0 | 9/10 | operator: agenda 5 s; staff: "My time off" `toBeVisible` + 30 s timeout; DB staff-lifecycle check failed consequentially (the browser never performed the staff confirm) |
| 3 | streak-a3 | phase01-streak-a3 | 6.04 → 5.81 | 5/3/0 | 9/10 | operator: agenda 5 s; owner-availability: 30 s timeout; team-access: `toHaveCount` — browser unlink flow incomplete (DB team check consequential, links=1) |
| 4 | streak-a4 | phase01-streak-a4 | 5.17 → 5.78 | 5/3/0 | 9/10 | operator: agenda 5 s; staff: "My time off" `toBeVisible` + 30 s timeout; DB consequential |
| 5 | streak-a5 | phase01-streak-a5 | 5.56 → 7.12 | 5/3/0 | 9/10 | operator: agenda 5 s; staff: "My time off" `toBeVisible` + 30 s timeout; DB consequential |
| 6 | streak-a6 | phase01-streak-a6 | 5.64 → 4.04 | 5/3/0 | 8/10 | operator: agenda 5 s; staff: 30 s timeout; owner-availability: "Time off" `toBeVisible`; DB staff + team checks consequential |

Totals across the six attempts: 48 test executions — 31 passed,
17 failed, **0 skipped**; zero P0001/accumulation failures (the
isolated-tenant fixture strategy held in every run).

**Reading of the ledger, stated plainly.** The stop rule fired: six
attempts failed in favorable windows (every start load < 8, range
4.20–6.90), so the two-consecutive-green standard remains unmet and
is **not** claimed. The failure pattern also changed character versus
the earlier rounds and is not explainable by load alone:

- The operator spec's Calendar-agenda visibility assertion (a 5 s
  expect on `.ws-cal__agenda` for the fixture booking) failed in
  **6 of 6** attempts — while the operator DB readback
  (confirm + complete, no-show, exact lifecycle events and versions)
  passed in **6 of 6**. The same spec passed in both `qrun1` and
  `qrun2` on this identical tree during the queue round, at higher
  loads (10.6–14.8).
- Every other failure is in the known browser-stall classes (30 s
  test timeouts; 5 s visibility expects on staff/availability
  surfaces), rotating across attempts. DB verification checks failed
  only where the browser never performed the action under test —
  never on a persisted outcome: across all six runs, every completed
  browser action's database state verified exactly.

So: no product or persistence failure was observed in any attempt,
and the fixture causes are eliminated; what blocks the standard is
the browser/render layer on this shared host, with one assertion —
the Calendar agenda's 5-second visibility window — now failing
deterministically in practice even in good windows. Whether that is
render-path latency in the current staging state or residual host
contention is a question for the owning (frontend) lane; this
assignment permits no spec or timeout changes, and none were made.

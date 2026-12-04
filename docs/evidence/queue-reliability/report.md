# Booking Queue Reliability — evidence report (2026-12-04)

Branch: `integration/que-core-consolidation` (base `ae6dec49`, head after
this round: see the commit list in `docs/handoffs/muse.md`).
Environment: staging only. No production changes, no migrations, no
RLS/grant/quota-enforcement/session-security changes.

## Step 0 — repo state verification (live, before any work)

- Remote branches: exactly `main` @ `5b3d7d0b` and
  `integration/que-core-consolidation` @ `ae6dec49`.
- 34 tag refs = the 17 annotated archive tags.
- PR #36: **closed + MERGED** 2026-12-04T11:23:05Z into `main`
  (merge commit `5b3d7d0b` = main tip); tree diff branch↔main empty —
  the consolidation branch's content, including migrations
  `20261203210000` + `20261204090000`–`20261204150000` and the
  `scripts/qa/` runner, is present on the branch. (The relayed Codex
  report said "PR #36 still open"; the owner's "merged by me" note
  plus the live API state resolve the discrepancy.)

## Task A — booking queue completeness

**Root cause.** `listMyBookings` (src/lib/bookings.functions.ts), the
owner booking queue's only server read, filtered by `company_id`
only, ordered `scheduled_at DESC`, and applied `.limit(input.limit)`
(max 100) with no cursor, offset, or tiebreaker. It therefore
returned the 100 bookings with the *latest* `scheduled_at`
company-wide: whenever more than 100 bookings were scheduled further
out, every nearer-term actionable booking ranked below the cap and
never reached the client; rows sharing a `scheduled_at` had no
deterministic order at the boundary. The consumer
(`dashboard.bookings.tsx`) called it once and showed a "Showing up
to 100 bookings" banner.

**Fix (75e8bc37).** Keyset pagination in deterministic total order
(`scheduled_at ASC, id ASC`): exported `BOOKING_QUEUE_MAX_PAGE = 100`,
`bookingQueueInputSchema` (limit 1..100, optional `{scheduled_at, id}`
cursor), `BookingQueuePage { rows, total, returned, nextCursor }`,
pure helpers (`compareBookingQueueRows`, `isBookingRowAfterCursor`,
`bookingQueueCursorOf`, `deriveBookingQueuePage`); the handler
fetches limit+1 (the lookahead decides `nextCursor`), applies the
keyset or-filter, and runs an exact-count query in parallel.
Permission gate (`can_view_booking_queue`), D7 masking, and
assigned-staff attachment unchanged. The consumer walks pages with
`useInfiniteQuery` (same `["my-bookings"]` query key), shows
"Showing N of M bookings", and offers "Load more bookings" while a
next page exists.

**Two further defects found by the live verification (both fixed):**
1. *Cursor encoding (ee34fc90).* Page 2 failed live: the cursor
   carried the `+00:00` offset form PostgREST returns; an unencoded
   `+` in the or-filter decodes to a space, and Postgres rejected
   the timestamp (SQLSTATE 22007, reproduced directly against
   PostgREST). The filter is now built by the pure helper
   `bookingQueueCursorFilter`, which canonicalizes the timestamp to
   the UTC `Z` form; a unit test pins the encoding-proof shape.
2. *Count line unmounted at completion (48b13f3b).* The
   "Showing N of M" notice was gated on `hasMoreBookings`, so it
   disappeared the moment the final page loaded. The notice now
   persists for any non-empty queue; only the button is gated.

**Regression tests.** `tests/unit/booking-queue-pagination.test.ts`:
170 constructed bookings (60 near-term, 30 sharing one timestamp; a
30-row shared far timestamp straddling the 100 boundary; scrambled
ids). It reproduces the old read dropping all 60 near-term rows, and
proves the new walk (pages of 100 and of 40) reaches every row
exactly once, deterministically across shuffles, with no phantom
page at exact multiples; schema bounds and the cursor-filter shape
are pinned; source pins cover the preserved behaviors (permission
gate, D7 mask, assigned-staff). The four affected test files pass
(84 tests).

**Persisted-outcome verification (staging, required).** Against the
isolated fixture tenant `qa01-qtest1` (155 persisted bookings: 150
bulk + 5 named), the standalone spec
`tests/e2e/booking-queue-pagination.spec.ts` drove the real owner
Bookings page over the branch preview: header total 155, the
Load-more walk completed, 155 unique rendered names — and the
rendered set is **exactly equal** to the persisted database set
(155 = 155, zero missing, zero extra), including all five near-term
named fixtures the old read dropped.

## Task B — isolated fixture tenants

**Root cause.** The phase01 provisioner and the Q1/Q2/security
harnesses seeded into the shared `acme-studio` tenant (Free plan, 50
bookings/month). Fixture history accumulated there until the plan
cap produced P0001 plan-limit failures unrelated to the behavior
under test (the Q1 harness read 26/30 for exactly this reason), and
every run depended on the shared tenant's history.

**Fix (19e8f65a + follow-ups).** `scripts/qa/phase01/tenant.ts`
(`ensureIsolatedTenant`): idempotent per-run scaffolding — auth
users, profiles, `user_roles`, `company_members`, an active
**Premium** subscription (5,000 bookings/month; an existing plan
tier — quota enforcement untouched), service, staff A/B, staff A
availability, linked customer account. The provisioner seeds its
fixtures into `qa01-<runId>` plus **150 bulk future bookings**;
`TENANT_A` honors `QUE_E2E_TENANT_A_*` overrides (seeded values
remain the default); Q1/Q2/api-probes/unlink-privacy resolve
`qa01-q1-`/`qa01-q2-`/`qa01-sec-`/`qa01-unlink-<runId>` tenants.
beam-co stays the foreign tenant. `sweep-probes` deliberately stays
on the seeded tenant (singleton-reuse probes; it creates no
bookings). Strategy documented in `scripts/qa/README.md`.

**Defects found in the harnesses while migrating (all fixed):**
`tenant.staffEmail` referenced a non-existent field (the field is
`staffAEmail`) in Q1/Q2/api-probes — staff sign-in received
`undefined` (GoTrue 400 `validation_failed`); Q1's waitlist fixture
omitted the `notify_token` the product's join flow mints at creation
(check (f) now passes with the assertion unchanged); Q2's follow-up
probe fixture named a non-existent `created_by_role` column (now
matches the schema and fails loudly on error).

**Proof runs (staging, persisted outcomes):**

| Run | Result |
|---|---|
| Acceptance `qrun1` | 7/8 specs, 0 skipped; DB readback 9/10 (the miss = the timed-out staff click's consequence); **zero P0001**; load avg up to 14.8 |
| Acceptance `qrun2` | 7/8 specs, 0 skipped; **DB readback 10/10**; **zero P0001**; load avg up to 12.8 |
| Q1 `qtest4` | **30/30 PASS** (was 26/30 in the accumulation era) |
| Q2 `qtest5` | 15 qualified, 1 finding = OD-Q2-1 (owner decision, by design) |
| api-probes `qtest4` | **16/16 PASS** |
| unlink-privacy ×2 | Data layer (bind/unlink/suppression/re-link) PASS; steps 3/6b FAIL — see Remaining |

Both acceptance runs provisioned and verified independently under
different run IDs; the only failures were single browser tests
timing out at 30 s under host load (staff-self-service in `qrun1`,
recovery-waitlist in `qrun2` — the same flows passed in the other
run, with DB readback confirming persistence). Notably, the
consolidation record's "operator and token reschedule transitions
did not persist" failure did **not** reproduce: operator and
customer-token transitions persisted exactly (status, version,
events) in both runs.

## Final battery (final tree)

- Canonical suite `vitest run tests/unit`: **3998 passed / 0 failed
  / 9 skipped** (pristine baseline: 3983 / 1 / 9 — the baseline's one
  failure was `window-properties` timing out at 5 s under load, the
  documented flake class; it passed in the final run).
- tsc: **176 errors, site-identical to the pristine baseline**
  (zero added, zero removed; nothing in any touched file).
- Scope guard (`.scope/muse.json`, type mixed): **OK** — 23 changed
  paths, 0 violations.

## Remaining failures / open items

1. **Two consecutive fully-green acceptance runs: NOT met.** Each
   run lost exactly one browser test to a 30 s timeout at load
   averages 10.6–14.8 on the shared 8-core host; DB verification
   passed 10/10 in `qrun2`. This is the long-standing environment
   limitation, not a fixture or product failure: zero
   plan-limit/accumulation failures occurred in any run.
2. **unlink-privacy steps 3/6b fail on staging for every tenant:**
   the account-history RPC family from migration
   `20261203090000_customer_account_booking_lifecycle.sql`
   (`list_customer_account_bookings`,
   `get_customer_account_reschedule_slots`,
   `change_customer_account_booking`) is **absent from the staging
   database** (PGRST202, verified directly) — the migration is in
   the repo (added by the consolidation) but was never applied to
   staging. Applying it is outside this assignment's boundaries;
   it is flagged for the owner as a staging-apply candidate
   alongside the eight production-pending migrations.
3. The pre-existing branch state is otherwise as found: tsc red at
   176 baseline errors (unchanged), and the owner-merged PR #36 CI
   failures were not absorbed or hidden by this round.

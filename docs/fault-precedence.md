# Fault-Precedence Decision Table — QUE Booking Surfaces

**What this document is.** The order in which QUE's booking surfaces reject a
request when several faults apply at once — derived row by row from the current
contracts and implementation (migrations + server modules), *before* any test
encodes it. It records the order the code actually implements. Where sources
disagree or the order is accidental rather than decided, the row is marked
**CONFLICT** or **UNDECIDED** with both readings cited — nothing here silently
picks a winner. A test derived from this table asserts the table; a mismatch
between a test and the implementation is a defect report, never a table edit.

**How to read a table.** Rows are in precedence order: row 1 is checked first
and wins over every row below it. "Error contract" is what the caller receives:
for RPCs, the raised message + SQLSTATE (an unlisted SQLSTATE means the RAISE
carried none, i.e. `P0001` by default); for server functions, the thrown
`Error` message (server-fn errors surface to the client as a generic 500-class
failure carrying that message). "Source" cites the artifact each row was
derived from.

**Derivation sources.** Migrations `20261125040000` (evaluator restore),
`20261125050000` (admission), `20261125051000` (waitlist), `20261125052000`
(lifecycle); `src/lib/booking.functions.ts`, `src/lib/bookings.functions.ts`,
`src/lib/booking-cancellations.functions.ts`,
`src/lib/confirm-release.server.ts`, `src/lib/payments.functions.ts`;
`docs/core-deferrals.md` §4. Derived 2026-11-25 (Phase 8, FS-1) against
`main` @ `d5e3cc71`. These migrations are **not yet applied to staging** — the
table describes the shipped files, which the disposable-DB harness executes;
live staging still runs the pre-Core signatures (see the schema-fingerprint
probe, FS-5).

---

## Surface 1 — Public booking creation

Entry: `createPublicBooking` (`src/lib/booking.functions.ts`), which runs a TS
pre-check layer and then the admission RPC
(`create_public_booking_serialized` → `create_public_booking_serialized_internal`,
migration `20261125050000`). The RPC is the authoritative boundary; the TS
layer exists to give specific messages early. Both layers are listed, in
execution order.

### 1a. TS layer (`createPublicBooking`)

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| T1 | Input fails zod validation (uuids, email shape, name 1–120, partySize int 1–500, repeat bounds) | ZodError from `inputValidator` | booking.functions.ts `createPublicBooking` validator |
| T2 | IP rate limit: `booking.create` 10/hour/IP (ANONYMOUS tier) | `Too many booking attempts. Please try again later.` | booking.functions.ts (Phase 14 block) |
| T3 | Blocklist hit (only checked when an email is supplied) | `Booking could not be completed. Please try again later.` — deliberately indistinguishable from other failures | booking.functions.ts (Phase 15 block); `blocklist.server.checkBlocklist` |
| T4 | Company missing or `is_published` false | `Company not available for booking.` | booking.functions.ts company load |
| T5 | Slug supplied and ≠ company slug (A15) | `Company not available for booking.` (same generic) | booking.functions.ts slug binding |
| T6 | Service missing for (id, company) | `Service not available.` | booking.functions.ts service load |
| T7 | Staff missing for (id, company) | `Staff member not available.` | booking.functions.ts staff load |
| T8 | Single-mode service with a non-empty assigned list not containing the staff member | `This staff member is not assigned to the selected service.` | booking.functions.ts (Audit F8 block) |
| T9 | Idempotency replay, TS lookup: key found, not expired, fingerprint differs | `This idempotency key was already used for a different booking.` | booking.functions.ts replay block; `isSameBookingFingerprint` |
| T9r | Idempotency replay, TS lookup: key found, not expired, fingerprint matches | **Success replay** — returns the original `{id, scheduled_at}` and short-circuits every row below, including the RPC | booking.functions.ts replay block |
| T10 | Party size > max party size (group) or > capacity | `Party size exceeds maximum (N).` / `Party size exceeds capacity (N).` | booking.functions.ts party checks |
| T11 | A visible required booking question is unanswered | `Please answer: <label>` | booking.functions.ts questions loop |
| T12 | Scheduled time unparseable / in the past / inside min-notice / beyond booking window (non-event) | `Invalid scheduled time.` / `Cannot book in the past.` / `Bookings require at least N minutes notice.` / `Bookings can only be made up to D days in advance.` | booking.functions.ts time checks |
| T13 | Collective team clash (team resolution runs before overlap, A12) | `One or more team members are not available at that time.` | booking.functions.ts collective branch |
| T14 | Holiday on the company-local date, or primary staff on time off over the buffered window (non-event) | `That date is closed.` / `Staff unavailable at that time.` | booking.functions.ts holiday/time-off block |
| T15 | Overlap pre-check: overlapping party sum + party size > capacity | `This event is sold out.` (event) / `That slot is already full.` | booking.functions.ts `booking_overlap_party` block |
| T16 | Daily cap reached, then weekly cap reached (company-local day / Monday week) | `Daily booking limit reached for this service.` / `Weekly booking limit reached for this service.` | booking.functions.ts caps block |

Notes on the TS layer:

- T9 with an **expired** key does not error in TS: it falls through to the RPC,
  which raises the expiry error (row R11). The TS lookup's `find_booking_by_idempotency_key`
  is the pre-Core lookup shape; on staging today it returns only
  `{id, scheduled_at, service_id}` (see the migration-apply pack), so the TS
  fingerprint comparison there runs on partial fields — recorded as observed
  staging behavior, not as part of this contract.
- Customer-account minting (verified-email only, G3) runs after T16 and is
  **non-fatal**: any failure is swallowed and the booking continues as guest.
  It is therefore not a fault row.
- The TS service load (T6) does **not** filter `is_active`; an inactive
  service passes TS and is rejected by the RPC (row R5). Observed, not a
  conflict: the RPC is the boundary.

### 1b. RPC layer (`create_public_booking_serialized` wrapper + internal)

The wrapper runs the abuse check once, then delegates. The series RPC
(`create_public_booking_series`) validates repeat bounds (22023) *before* the
same abuse check, admits the parent through the internal function, and admits
each sibling in its own savepoint: a sibling fault does not fail the series —
it is returned per-sibling as `{status: "rejected", reason}`.

| # | Fault condition | Error contract (message / SQLSTATE) | Source |
|---|---|---|---|
| R0a | Blocklist: email blocklisted (global or org, email/domain) — only when an email is supplied | `Booking could not be completed. Please try again later.` / `P0001` | 20261125050000 `que_check_booking_abuse` |
| R0b | DB rate cap: 10/hour per (company, email), or 100/hour per company when no email | `Too many booking attempts. Please try again later.` / `P0001` | 20261125050000 `que_check_booking_abuse` |
| R1 | Party size NULL, < 1, or > 500 | `Invalid party size.` / `22023` | 20261125050000 internal, first check |
| R2 | `scheduled_at` NULL or in the past | `Cannot book in the past.` / `22023` | 20261125050000 internal |
| R3 | Customer account supplied but not bound to (company, caller, email) | `Invalid customer account.` / `42501` | 20261125050000 internal |
| R4 | Company missing, unpublished, or suspended | `Company not available for booking.` / `P0001` | 20261125050000 internal |
| R5 | Service missing, inactive, or of another company | `Service not available.` / `P0001` | 20261125050000 internal |
| R6 | Event service and `scheduled_at` ≠ the event's fixed start | `Invalid event time.` / `22023` | 20261125050000 internal |
| R7 | Inside min-notice (non-event) | `Bookings require additional notice.` / `P0001` | 20261125050000 internal |
| R8 | Beyond booking window (non-event) | `Booking is outside the booking window.` / `P0001` | 20261125050000 internal |
| R9 | Party size > capacity, or ≠ 1 for a non-group service, or > max party size | `Party size exceeds service capacity.` / `22023` | 20261125050000 internal |
| R10 | Any target staff member not of this company | `Staff member not available.` / `P0001` | 20261125050000 internal |
| — | *Locks taken here: plan-quota advisory lock (created month), then one slot advisory lock per target staff member (sorted) per occupied date. No fault row — this is where serialization happens.* | | 20261125050000 internal (A4/A7/A16) |
| R11a | Idempotency: original for the key is cancelled/no_show | Not a fault: the walk follows the `:retry` derived-key chain to the latest re-booking and re-applies this row to it | 20261125050000 internal (A10) |
| R11b | Idempotency: key older than 24h (TTL) | `Idempotency key expired.` / `22023` | 20261125050000 internal (A10) |
| R11c | Idempotency: fingerprint mismatch (service, time, party size, name, email case-insensitive, phone) | `Idempotency key already used for a different booking.` / `22023` | 20261125050000 internal (A10) |
| R11r | Idempotency: fingerprint matches | **Success replay** — returns the existing `{id, scheduled_at}`; beats availability (R13) and quota (R14) below | 20261125050000 internal (A10) |
| R12 | Dedup (different key): same company + service + staff + time + email + name, original not cancelled/no_show | **Success replay** — returns the existing booking; beats R13/R14. Bookings without an email are never deduped | 20261125050000 internal (A11) |
| R13 | Authoritative evaluator returns false (single-mode, holidays, business hours, staff hours/overrides, time off, busy blocks, overlap/capacity per staff member, daily/weekly caps) | `That time is no longer available.` / `P0001` | 20261125050000 internal; evaluator body from 20261125040000 as widened by 20261125050000 §A8 |
| R14 | Plan quota: created-month booking count (excluding cancelled/no_show) ≥ plan limit. No subscription row or no plan limit = unlimited (decided default, A5) | `Plan limit reached for bookings this month.` / `P0001` | 20261125050000 internal (A4/A5) |
| R15 | — | INSERT with status `pending`; returns `{id, scheduled_at}` | 20261125050000 internal |

Precedence facts worth naming explicitly:

- **Abuse beats validity.** R0a/R0b run in the wrapper before the internal
  function's first check, so a blocklisted caller sending an invalid party
  size receives the generic blocklist error, never the validity error. In TS,
  the IP rate limit (T2) likewise beats the TS blocklist (T3); inside the RPC
  abuse function the blocklist beats the rate cap.
- **Replay beats availability and quota.** R11r/R12 return before the
  evaluator and the plan count run, so a legitimate retry succeeds even if
  the slot has since filled or the month's quota is exhausted.
- **CONFLICT C-4 (TS vs SQL fingerprint, phone edge).** The TS fingerprint
  normalizes the phone (`normalizeFingerprintPhone`: `""` ≡ NULL), matching
  the fact that the stored phone is `NULLIF(phone, '')`. The SQL replay
  comparison (R11c) compares the stored value against the raw argument with
  `IS DISTINCT FROM`. If the TS lookup misses (e.g. a concurrent first
  request not yet committed) and the RPC sees the retry with
  `customer_phone = ''`, NULL `IS DISTINCT FROM` `''` is true and the RPC
  raises the R11c mismatch error where the TS contract says replay. Both
  readings are cited: booking.functions.ts `isSameBookingFingerprint` vs
  20261125050000 internal replay block. Recorded as defect D-1 in the Phase 8
  evidence; not resolved here.
  **RESOLVED (2026-11-28, WS20):** migration
  `20261128140000_admission_fingerprint_phone_normalization` re-creates
  the internal function from its governing definition (20261127120000,
  DST-A) with the single replay-comparison line changed to compare the
  stored phone against `NULLIF(_customer_phone, '')`. Applied to staging
  and production (the 19-migration set); proof
  `tests/security/d1-fingerprint.local.sql` (cases D1-A..D1-E) passes on
  the fixed chain and against staging post-apply. The slot reserved for
  this fix on 2026-11-26 (`20261125070000`, prepared on branch
  `muse/d1-fingerprint-fix`) was superseded: it predated the DST-A
  redefinition, so in chain order it would have been overwritten by
  20261127120000, and its prepared body -- cut from 20261125050000 --
  would have stripped the DST-A offered-set check if applied to a live
  database.

---

## Surface 2 — Authenticated operator booking creation

**UNDECIDED — the surface does not exist as a distinct contract.**

There is no operator-create server function or RPC in the current tree: the
only creation entry is `createPublicBooking` (Surface 1), and the only
callers are the public booking page (`src/routes/u.$slug.book.tsx`) and the
waitlist refill inside `confirm-release.server.ts`. Repository-wide grep
finds no `createBooking`/operator-create function in `src/lib`, and no
dashboard route calls the admission RPC.

Consequences, recorded rather than resolved:

- No creation path checks authentication, company membership, or a
  `bookings.create` permission. The precedence rows "auth → company access →
  …" that the operator lifecycle surfaces (3–5) all have **do not exist for
  creation**.
- If an operator UI is later wired to `createPublicBooking` or directly to
  the RPC (whose grants include `authenticated`), operator creation inherits
  the public contract wholesale — including the IP rate limit (T2), the
  blocklist (T3/R0a), and the absence of any tenant-membership check at the
  TS layer (the RPC's company check, R4, is publish-state, not membership).
- Whether operator creation should exist, and with which fault order, is a
  product/contract decision for the owner and Codex coordination (Phase 9),
  not something this table invents.

---

## Surface 3 — Confirm / decline

### 3a. Customer token confirm (`confirm_booking_by_management_token`)

Canonical body: migration `20261125052000` §4a (merged version: admission's
versioned 2-arg signature + the shared per-booking transition lock + audit
row). TS wrapper: `confirmBookingByToken` (booking.functions.ts), which reads
the current version server-side via `booking_by_management_token` immediately
before the call and maps SQLSTATE `PT409` to `BOOKING_VERSION_CONFLICT`.

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Token resolves to no booking | `Booking not found.` | 20261125052000 §4a |
| 2 | Status already `confirmed` | **Success replay** `{ok, already_confirmed: true}` — beats the deadline (row 4) and the version check (row 5): an already-confirmed booking confirms cleanly even after its deadline, with no version check | 20261125052000 §4a |
| 3 | Status not `pending` and not `confirmed` (cancelled / no_show / completed) | `Booking cannot be confirmed.` | 20261125052000 §4a |
| 4 | `confirm_deadline` set and already passed | `Confirmation deadline has passed.` — beats the version conflict below | 20261125052000 §4a |
| 5 | `_expected_version` supplied and ≠ current version | `booking_confirm_conflict` / `PT409` → TS surfaces `BOOKING_VERSION_CONFLICT` | 20261125052000 §4a (A3) |
| 6 | The guarded UPDATE (`WHERE status = 'pending'`) affects ≠ 1 row | `booking_confirm_conflict` / `PT409` | 20261125052000 §4a |
| — | Success | Status → `confirmed`; `customer_token` lifecycle event written | 20261125052000 §4a |

### 3b. Operator confirm (`transition_booking_for_operator`, `_next_status = 'confirmed'`)

TS wrapper: `transitionBookingForOperator` (bookings.functions.ts) —
`requireSupabaseAuth` first, then a fail-closed caller-company resolution
(`myCompanyId`), then the RPC. Error mapping: `PT409` →
`BOOKING_VERSION_CONFLICT`, `42501` → `BOOKING_TRANSITION_FORBIDDEN`,
`22023` → `BOOKING_TRANSITION_INVALID`.

| # | Fault condition | Error contract (message / SQLSTATE) | Source |
|---|---|---|---|
| 1 | Not authenticated (`auth.uid()` NULL) | `booking_transition_unauthenticated` / `28000` | 20261125052000 §7 |
| 2 | `_expected_version` < 1 | `booking_transition_invalid_version` / `22023` | 20261125052000 §7 |
| 3 | `_next_status = 'cancelled'` (cancel must use the cancel RPC) | `booking_transition_cancellation_required` / `22023` | 20261125052000 §7 |
| 4 | Booking not found | `booking_transition_not_found` / `P0002` | 20261125052000 §7 |
| 5 | Caller not a company member and not super_admin | `booking_transition_forbidden` / `42501` | 20261125052000 §7 |
| 6 | Caller lacks `bookings.edit` for the company | `booking_transition_forbidden` / `42501` | 20261125052000 §7 |
| 7a | Operation replay: `_operation_id` already recorded for a **different** booking or actor | `booking_transition_operation_conflict` / `23505` | 20261125052000 §7 |
| 7r | Operation replay: same booking + same actor | **Success replay** — returns the current row; beats the version check (row 8). Note the replay is only reached *after* the membership/permission rows (5–6): a caller who has since lost permission gets row 6, not the replay | 20261125052000 §7 |
| 8 | `_expected_version` ≠ current version | `booking_transition_conflict` / `PT409` | 20261125052000 §7 |
| 9 | Transition pair not allowed (only `pending → confirmed`, `confirmed → completed`, `confirmed → no_show`) | `booking_transition_invalid` / `22023` | 20261125052000 §7 |
| — | Success | Status → `_next_status`, version + 1, `operator` lifecycle event | 20261125052000 §7 |

The same table governs operator complete and operator no-show (same RPC);
only row 9's allowed pairs differ by target status.

### 3c. Decline

**No decline transition exists.** Migration `20261125052000` states it
deliberately: "NOT added: no 'declined' status, no decline-confirmation
transition." A customer who does not confirm is handled by deadline expiry
and the sweep's auto-release (3d). There is no fault order to record; the
absence is the contract.

### 3d. System auto-release (`release_unconfirmed_booking`, sweep-invoked)

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Booking not found | `Booking not found.` | 20261125052000 §4e |
| 2 | Status already `cancelled` | **Replay** `{ok, released: false}` | 20261125052000 §4e |
| 3 | Status not `pending` | `Only pending bookings can be released.` | 20261125052000 §4e |
| 4 | `confirm_deadline` NULL or not yet passed | `Confirmation deadline has not passed.` | 20261125052000 §4e |
| — | Success | Status → `cancelled` (reason `Confirmation deadline passed` by default); `system` lifecycle event | 20261125052000 §4e |

### 3e. System no-show (`mark_booking_no_show_system`, sweep-invoked)

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Booking not found | `Booking not found.` | 20261125052000 §6 |
| 2 | Status already `no_show` | **Replay** `{ok, marked: false}` | 20261125052000 §6 |
| 3 | Status not `confirmed` | `Only confirmed bookings can be marked no-show.` | 20261125052000 §6 |
| 4 | Scheduled end + 60 minutes has not passed | `Booking has not ended yet.` | 20261125052000 §6 |
| — | Success | Status → `no_show`; `system` lifecycle event. No automatic completion exists anywhere — attendance is never inferred from time | 20261125052000 §6 |

---

## Surface 4 — Cancel

### 4a. Operator cancel (`cancel_booking_for_authorized_operator`)

TS wrapper: `cancelBookingForAuthorizedOperator`
(booking-cancellations.functions.ts) — `requireSupabaseAuth`, then
`resolveCallerCompanyId` fails closed for an unlinked session *before* the
RPC. RPC errors are classified by message into
`BOOKING_CANCELLATION_CONFLICT` / `_FORBIDDEN` / `_INVALID` / `_UNAVAILABLE`
(`classifyBookingCancellationFailure`, booking-cancellation.ts).

| # | Fault condition | Error contract (message / SQLSTATE) | Source |
|---|---|---|---|
| 1 | Not authenticated | `booking_cancellation_unauthenticated` / `28000` | 20261125052000 §7 |
| 2 | `_expected_version` < 1, or reason (trimmed) not 1–500 chars | `booking_cancellation_invalid` / `22023` — validity beats not-found (row 3) | 20261125052000 §7 |
| 3 | Booking not found | `booking_cancellation_not_found` / `P0002` | 20261125052000 §7 |
| 4 | Not (member or super_admin), or lacking `bookings.cancel` | `booking_cancellation_forbidden` / `42501` (one combined check) | 20261125052000 §7 |
| 5a | Operation replay: different booking or actor | `booking_cancellation_operation_conflict` / `23505` | 20261125052000 §7 |
| 5b | Operation replay: the recorded cancellation-work row is missing or inconsistent | `booking_cancellation_work_inconsistent` / `P0001` — replay fails closed | 20261125052000 §7 |
| 5r | Operation replay: same booking + actor, work row consistent | **Success replay** — returns current row + work status; beats the version check (row 6) | 20261125052000 §7 |
| 6 | `_expected_version` ≠ current version | `booking_cancellation_version_conflict` / `PT409` | 20261125052000 §7 |
| 7 | Status not in (`pending`, `confirmed`) | `booking_cancellation_invalid` / `22023` | 20261125052000 §7 |
| 8 | Cancellation-delivery control row missing | `booking_cancellation_delivery_control_missing` / `P0001` — checked *after* the state update and audit insert inside the same transaction, so this fault rolls the whole cancel back | 20261125052000 §7 |
| — | Success | Status → `cancelled`, reason stored, version + 1, `operator` event, cancellation-work row (`pending` or `skipped`/`delivery_disabled`) | 20261125052000 §7 |

### 4b. Customer token cancel (`cancel_booking_by_management_token`)

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Token resolves to no booking | `Booking not found.` | 20261125052000 §4b |
| 2 | Status already `cancelled` | **Success replay** `{ok, fee: 0}` — beats the self-cancel-disabled check (row 3) and the window (row 4) | 20261125052000 §4b |
| 3 | Service has `allow_self_cancel = false` | `Self-cancellation is disabled for this service.` | 20261125052000 §4b |
| 4 | Inside the cancellation window — window = `cancellation_cutoff_hours` ?? `cancellation_window_hours` ?? 24, measured back from `scheduled_at` | If a cancellation fee is configured: **not a fault** — the cancel proceeds and returns the fee. If the fee is 0: `Cancellations must be made at least %h in advance.` | 20261125052000 §4b |
| — | Success | Status → `cancelled`; `customer_token` lifecycle event | 20261125052000 §4b |

### 4c. Customer email cancel (`cancel_booking_by_customer`, via `cancelPublicBooking`)

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Booking not found | `Booking not found.` | 20261125052000 §4c |
| 2 | Supplied email ≠ booking email (case-insensitive) | `Email does not match booking.` — beats the already-cancelled replay (row 3): a wrong-email caller cannot learn the booking's state. The TS wrapper additionally writes a security audit event for this fault | 20261125052000 §4c; booking.functions.ts `cancelPublicBooking` |
| 3 | Status already `cancelled` | **Success replay** `{ok}` | 20261125052000 §4c |
| 4 | Inside the cancellation window — window = `cancellation_window_hours` ?? 24 | `Cancellations must be made at least %h in advance.` — no fee path exists on this surface | 20261125052000 §4c |
| — | Success | Status → `cancelled`; `customer_email` lifecycle event | 20261125052000 §4c |

**CONFLICT C-3 (the two customer cancel paths disagree on the window).**
Token cancel (4b row 4) measures the window as
`COALESCE(cancellation_cutoff_hours, cancellation_window_hours, 24)` and
supports a late fee; email cancel (4c row 4) measures
`COALESCE(cancellation_window_hours, 24)` — no cutoff-hours fallback, no fee.
For a service with `cancellation_cutoff_hours` set, the same booking is
cancellable through one customer path and refused through the other at the
same moment. Both bodies are in `20261125052000` (§4b vs §4c). Recorded, not
resolved.

---

## Surface 5 — Reschedule

### 5a. Operator reschedule (`reschedule_booking_for_operator`)

TS wrapper: `rescheduleBookingForOperator` (bookings.functions.ts) — auth,
fail-closed `myCompanyId`, unparseable time → `BOOKING_TRANSITION_INVALID`
before the RPC; error mapping `PT409` → `BOOKING_VERSION_CONFLICT`,
`42501` → `BOOKING_TRANSITION_FORBIDDEN`, `22023` →
`BOOKING_TRANSITION_INVALID`.

| # | Fault condition | Error contract (message / SQLSTATE) | Source |
|---|---|---|---|
| 1 | Not authenticated | `booking_reschedule_unauthenticated` / `28000` | 20261125052000 §5 |
| 2 | `_expected_version` < 1, or `_scheduled_at` NULL | `booking_reschedule_invalid` / `22023` — validity beats not-found | 20261125052000 §5 |
| 3 | Booking not found | `booking_reschedule_not_found` / `P0002` | 20261125052000 §5 |
| 4 | Not a member / not super_admin; then lacking `bookings.edit` | `booking_reschedule_forbidden` / `42501` (two separate checks, same contract) | 20261125052000 §5 |
| 5a | Operation replay: different booking or actor | `booking_reschedule_operation_conflict` / `23505` | 20261125052000 §5 |
| 5r | Operation replay: same booking + actor | **Success replay** — returns current row; beats the version check. Reached only after rows 3–4 | 20261125052000 §5 |
| 6 | `_expected_version` ≠ current version | `booking_reschedule_conflict` / `PT409` | 20261125052000 §5 |
| 7 | Status not in (`pending`, `confirmed`) | `booking_reschedule_invalid` / `22023` | 20261125052000 §5 |
| 8 | Service is an event | `Events cannot be rescheduled.` / `22023` | 20261125052000 §5 |
| 9 | New time inside min-notice | `Too close to the new time.` / `22023` | 20261125052000 §5 |
| 10 | New time beyond booking window | `Outside the booking window.` / `22023` | 20261125052000 §5 |
| 11 | Evaluator (booking itself excluded) returns false | `That time is no longer available.` / `P0001` | 20261125052000 §5 |
| 12 | Plan quota, excluding this booking | `Plan limit reached for bookings this month.` / `P0001` — see CONFLICT C-1 for the counting rule | 20261125052000 §5 |
| — | Success | `scheduled_at` moved; status demoted to `pending`; confirm deadline recomputed as `max(new time − company deadline hours, now + 60m)`; version + 1; `operator` event | 20261125052000 §5 |

Note: there is **no cutoff-window check on the old appointment** on this
surface (compare 5b row 6). An operator can reschedule a booking minutes
before it starts. Whether that asymmetry is intended is **UNDECIDED** — it is
consistent with operator authority, but no document records the decision.

### 5b. Customer token reschedule (`reschedule_booking_by_management_token`)

Canonical body: `20261125052000` §4d. TS wrapper: `rescheduleByToken`
(booking.functions.ts) — reads the version server-side, maps `PT409` →
`BOOKING_VERSION_CONFLICT`, and re-plans reminder waves after success
(best-effort, non-fatal).

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Token resolves to no booking | `Booking not found.` | 20261125052000 §4d |
| 2 | Status `cancelled` | `Cancelled bookings cannot be rescheduled.` | 20261125052000 §4d |
| 3 | Service is an event | `Events cannot be rescheduled.` | 20261125052000 §4d |
| 4 | `allow_self_reschedule = false` | `Self-reschedule is disabled for this service.` | 20261125052000 §4d |
| 5 | `_expected_version` supplied and ≠ current version | `booking_reschedule_conflict` / `PT409` — version beats the window and notice rows below | 20261125052000 §4d (A3) |
| 6 | Inside the change cutoff, measured on the **old** time — window = `reschedule_cutoff_hours` ?? `cancellation_window_hours` ?? 24 | `Changes must be made at least %h in advance.` | 20261125052000 §4d |
| 7 | New time inside min-notice | `Too close to the new time.` | 20261125052000 §4d |
| 8 | New time beyond booking window | `Outside the booking window.` | 20261125052000 §4d |
| — | *Slot advisory locks taken (per staff, both occupied dates), then:* | | 20261125052000 §4d (A7/A16) |
| 9 | Evaluator (booking itself excluded) returns false | `That time is no longer available.` / `P0001` | 20261125052000 §4d |
| 10 | Plan quota, excluding this booking | `Plan limit reached for bookings this month.` / `P0001` — see CONFLICT C-1 | 20261125052000 §4d |
| — | Success | `scheduled_at` moved; status set to `pending` (the confirmed → pending demotion is preserved by design — the customer must confirm the new time); confirm deadline recomputed as in 5a; `customer_token` event | 20261125052000 §4d |

**CONFLICT C-1 (plan-quota counting differs by surface).** Admission
(Surface 1, R14) counts the created-month bookings **excluding**
cancelled/no_show. Both reschedule RPCs (5a row 12, 5b row 10) count
**excluding only the booking being moved** — cancelled and no_show bookings
count toward the limit. The same "Plan limit reached" fault therefore fires
under different conditions depending on the surface. Sources:
`20261125050000` internal plan count vs `20261125052000` §5 and §4d plan
counts. Recorded, not resolved.

---

## Surface 6 — Waitlist offer / accept / decline

### 6a. Offer (`offer_waitlist_slot`, migration `20261125051000`)

Called only by the confirm-release sweep with the service role. This RPC
does not raise for business faults: it returns
`{offered: false, reason}` in the order below (the sweep in
`confirm-release.server.ts` chooses which entry/slot pairs to attempt —
`matchesWaiter` pre-filters on service, staff, preferred window, and
company-local date — and the RPC re-decides each attempt atomically).

| # | Condition | Result | Source |
|---|---|---|---|
| 1 | Waitlist entry not found | `entry_not_found` | 20261125051000 `offer_waitlist_slot` |
| 2 | Entry's company ≠ supplied company | `company_mismatch` | 20261125051000 |
| 3 | Entry status ≠ `waiting` | `not_waiting` | 20261125051000 |
| 4 | Freed booking not found | `booking_not_found` | 20261125051000 |
| 5 | Freed booking's company ≠ supplied company | `company_mismatch` | 20261125051000 |
| 6 | Freed booking status ≠ `cancelled` | `booking_not_cancelled` | 20261125051000 |
| 7 | Entry service ≠ freed booking service | `service_mismatch` | 20261125051000 |
| 8 | Entry staff and booking staff both set and different | `staff_mismatch` | 20261125051000 |
| 9 | Freed slot outside the entry's preferred window | `outside_window` | 20261125051000 |
| — | *Per-slot advisory lock taken (`que:waitlist-slot:<company>\|<service>\|<staff>\|<epoch>`), then:* | | 20261125051000 (F2/F5/F8) |
| 10 | A live (`notified`, unexpired) offer already exists for the same slot | `slot_already_offered` — the live-offer check is per slot, not per freed booking | 20261125051000 |
| 11 | A live booking already exists at the exact slot instant | `slot_taken` | 20261125051000 |
| 12 | Reminder-row idempotency-key collision on insert | **Exception** (plain INSERT, no ON CONFLICT): the whole offer transaction aborts, the entry stays `waiting`, the sweep retries next pass. This is the one fault on this surface that raises instead of returning a reason | 20261125051000 |
| — | Success | Entry → `notified` with expiry + offered booking; `waitlist_offer` reminder row queued in the same transaction; released-slot row → `offered`. Returns `{offered: true}` | 20261125051000 |

### 6b. Accept (`acceptWaitlistOffer`, `confirm-release.server.ts`)

Public entry: `acceptWaitlistOffer` server function
(`confirm-release.functions.ts`), token-addressed. The accept click *is* the
confirmation — no second confirm step.

| # | Condition | Result | Source |
|---|---|---|---|
| 1 | Token resolves to no entry | Throws `Waitlist offer not found.` | confirm-release.server.ts `acceptWaitlistOffer` |
| 2 | Entry status `cancelled` | `{ok: false, unavailable: true}` | confirm-release.server.ts |
| 3a | Entry not `notified`, but a live booking exists under idempotency key `waitlist:<entry>` | **F7 replay success** — entry repaired to `booked`, the booking confirmed, `{ok: true, bookingId}` returned. Beats the plain not-notified refusal below | confirm-release.server.ts (F7) |
| 3b | Entry not `notified` and no such booking | `{ok: false, unavailable: true}` | confirm-release.server.ts |
| 4 | Offer not live (expired, no expiry set, or no offered booking id) | `{ok: false, unavailable: true}`; if the offer merely expired, the entry first returns to `waiting` (keeps queue position). A stranded entry (notified, no expiry) is left untouched for the sweep's stranded scan | confirm-release.server.ts |
| 5 | Offered (freed) booking missing or no longer `cancelled` | `{ok: false, unavailable: true}` | confirm-release.server.ts |
| 6 | No staff resolvable (offered booking's staff, else entry's staff) | `{ok: false, unavailable: true}` | confirm-release.server.ts |
| 7 | Company missing | `{ok: false, unavailable: true}` | confirm-release.server.ts |
| 8 | Admission fails — the full Surface-1 RPC contract applies (abuse, evaluator, quota), because **an offer does not reserve the slot (F6)**: the first accept whose admission lands wins; a competing accept's admission fails on the taken slot | Entry returns to `waiting` (offer fields cleared); `{ok: false, unavailable: true}` | confirm-release.server.ts; 20261125050000 |
| 9 | Entry flip to `booked` fails (retried once) | **Not a fault**: the booking exists, so the accept still succeeds; the entry is repaired by row 3a on a later accept or by sweep reconciliation | confirm-release.server.ts (F7) |
| 10 | Post-admission confirm fails | **Not a fault**: logged; the booking stays `pending` under its normal confirm wave / sweep reconciliation | confirm-release.server.ts |
| — | Success | Booking admitted with key `waitlist:<entry>` (a double-click replays it through Surface-1 R11r / row 3a) and confirmed; released-slot row → `filled` (best-effort); `{ok: true, bookingId}` | confirm-release.server.ts |

### 6c. Decline (`declineWaitlistOffer`, `confirm-release.server.ts`)

| # | Condition | Result | Source |
|---|---|---|---|
| 1 | Token resolves to no entry | Throws `Waitlist offer not found.` | confirm-release.server.ts `declineWaitlistOffer` |
| 2 | Any other state | Entry → `cancelled` (the waiter opts out of this entry entirely and is not offered again for it); the released-slot row returns to `open` (best-effort, so the next waiter can be offered). **Observed:** decline has no status precondition — it cancels a `waiting` or even `booked` entry if the token is presented; tokens are only ever sent to `notified` entries, so this is reachable only by token possession | confirm-release.server.ts |

---

## Cross-surface appendix — the payments fail-closed row

Not one of the six surfaces, but the one other fault order Phase 8 tests
encode (from `docs/core-deferrals.md` §4 and the code):

`createBookingCheckout` (`src/lib/payments.functions.ts`):

| # | Fault condition | Error contract | Source |
|---|---|---|---|
| 1 | Not authenticated | `requireSupabaseAuth` middleware rejects | payments.functions.ts |
| 2 | Booking load, then company load; company missing or `payments_enabled` false | `This business hasn't enabled payments yet.` | payments.functions.ts |
| 3 | Caller lacks company access to the booking's company | `requireCompanyAccess` throws (Forbidden) | payments.functions.ts; company-access.ts |
| 4 | — (no fault: unconditional while Stripe is parked) | Throws `PAYMENTS_DEFERRED_MESSAGE` ("Payments are deferred in the initial Core release: Stripe is parked and no checkout can be created. No payment state was changed.") **before any provider call**; the provider code below is unreachable | payments.functions.ts; payments.server.ts; docs/core-deferrals.md §4 |

The divergent gating on the held `muse/payments` branch (H-1: provider call
kept live after auth) is **not** this contract; reconciling the two is an
owner disposition item, recorded in `docs/core-deferrals.md` and the Phase 8
evidence.

---

## Open items this table hands forward

- **C-1** — Plan-quota counting: admission excludes cancelled/no_show; both
  reschedule RPCs count them. (Surfaces 1 / 5)
- **C-3** — Customer cancel windows: token path uses cutoff-hours fallback +
  fee; email path uses window-hours only, no fee. (Surface 4)
- **C-4 / D-1** — Idempotency fingerprint phone edge: TS normalizes `""` ≡
  NULL; the SQL replay comparison does not. (Surface 1) RESOLVED
  2026-11-28 by migration `20261128140000` (WS20), applied to staging
  and production.
- **UNDECIDED** — Operator booking creation does not exist as a surface; its
  fault order (auth, membership, permission) is nowhere defined. (Surface 2)
- **UNDECIDED** — Operator reschedule has no old-appointment cutoff check;
  intent unrecorded. (Surface 5a)

---

## WS15 amendment (2026-11-28) — domain conflict SQLSTATE is now `PT409`

Everywhere this document cites SQLSTATE `40001` for a booking-lifecycle
domain version conflict (`booking_confirm_conflict`,
`booking_reschedule_conflict`, `booking_transition_conflict`,
`booking_cancellation_version_conflict`), the code is now **`PT409`**
(forward-only migration `20261128130000_lifecycle_conflict_sqlstate_pt409.sql`).
Reason: `40001` is `serialization_failure`, and PostgREST 14 retries
requests that fail with it indefinitely — a stale-version call over
HTTP hung forever on staging (Gate 4) while returning instantly in
direct SQL. `PT409` is the PostgREST PT-prefixed code: it maps to
HTTP 409 and is never retried. Messages, precedence order, and all
other semantics in this document are unchanged; the TS wrappers map
both `PT409` (domain conflict) and a genuine engine-raised `40001`
to `BOOKING_VERSION_CONFLICT`. Pinned by
`tests/security/postgrest-conflict-codes.local.sql` (PC-0..PC-6) and
the updated SE-5 / RS-1 / FP assertions.

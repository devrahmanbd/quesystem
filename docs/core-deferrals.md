# QUE Core — formal deferrals (decision record)

**Decided:** 2026-11-25. **Branch:** `muse/deferrals` @ base `ef8fae79`.
**Source:** `formal-deferrals-audit.md` (2026-11-25, read-only audit of this base).
**Status:** the items below are formally deferred from the initial Core release
unless explicitly approved otherwise by the owner. Deferral means *not built /
not live*, never *deleted*: existing data, columns, functions, and historical
identifiers are preserved as listed per item.

## 1. What is deferred

| Item | State on this base | Deferral consequence |
|---|---|---|
| **Deposits** (`deposit_cents`, `createBookingCheckout`, Stripe checkout) | Code exists, doubly dead: no writer ever sets `deposit_cents` (admission RPC inserts no payment columns), no UI configures a service deposit, `payments_enabled` is false everywhere, no payment accounts, no Stripe keys. **But the park was bypassable** (see §4). | Keep columns, provider code, `computeChargeable`, webhook. Do not claim deposits work; no deposit step in booking; no booking may ever carry non-zero `deposit_cents` from any path until Stripe is un-parked. |
| **Card-on-file** | **Does not exist at all.** No table, no SetupIntent, no server fn. Only fraud-defense card traces (`payment_attempts`) and `companies.stripe_customer_id`. | Nothing to gate in product code. Marketing/docs copy claiming it as shipped is false (see §5 — Codex's surface). Re-introducing it needs a new table + SetupIntent flow + PCI-scoped design; it cannot be "switched on" from existing code. |
| **Revenue reporting** | **Absent on this base.** `getHomeReporting` does not exist. The only revenue-adjacent numbers are `getTenantAnalytics.lostRevenueCents` (abandoned-checkout *intent*, never revenue) and raw `wallet_ledger` rows (empty live). | Never render `lostRevenueCents` or summed `total_cents` as revenue; never add a revenue tile to the Decision Deck (its `FORBIDDEN_DECISION_METRICS` pins already refuse it). See §3 for the reporting-branch reconciliation. |
| **Independent 3-day view** | **Does not exist.** Shipped calendar is month/week/day only. | Pure non-build. Do not describe the calendar as including it; no nav entry or copy may promise it. |
| **Team Timeline view** | **Does not exist.** | Pure non-build, as above. |
| **Standalone Agenda view** | **Does not exist.** | Pure non-build, as above. |
| **Durable outbox / run ledger / alerting** | **Absent.** See §2 (coordinator decision, quoted). | Post-Core hardening, not a Core blocker. Not built in this round. |

## 2. Outbox reconciliation — coordinator decision, quoted, not re-decided

From `waitlist-recovery-evidence.md` (coordinator decision, **DECIDED 2026-11-25**;
F13/D6):

> **Durable outbox / run ledger / alerting is a POST-CORE hardening item, not a Core
> blocker.** It is not built in this round, and Core can close without it. Reasons, in
> order: (1) The money-critical invariant is already provable without an outbox. No
> double-fill and no over-capacity refill are enforced atomically at admission (F16,
> sound) — pinned by unit test and proven in the disposable DB (second booking for the
> same slot refused with `slot_already_offered`). An outbox adds nothing to booking
> correctness. (2) The deterministic silent losses in the loop's headline promise are
> fixed without an outbox. F3 (re-offer notification silently dropped by the reminder
> unique key) and F4 (workflows-cron auto-promote writing unrecoverable state with a
> dead link) are both fixed in this round; neither required durable intents. (3) The
> remaining notification-leg gaps are now bounded and self-healing, not silent and
> permanent. The F9 24h release-notice reconciliation scan, sweep step 4 (stranded
> notified-without-offer entries returned to `waiting`), sweep step 5 (orphaned
> `offered` rows reclaimed), and sweep step 0 (pending `waitlist:%` bookings reconciled
> with a `doNotRelease` guard) mean a lost notice or a crashed accept is recovered by
> the next sweep/scan instead of being lost forever. The loop degrades (a waiter is
> notified late) rather than corrupting state. (4) What the outbox would add — a
> transactional pairing of every state flip with its notification intent, a per-run
> ledger, and alerting — is observability and provability of the notification leg, not
> correctness of the booking leg. That is hardening work, correctly sequenced after Core.

> **Caveat, recorded precisely:** until the outbox lands, the notification leg is
> best-effort in the strict sense. A notification send that fails after the atomic offer
> is not durably recorded as an outstanding intent; the F9 scan covers release notices,
> not every dispatch. Notification failures are detectable through the reconciliation
> scans (a release with no offer, a stranded entry, an orphaned offered row) and
> recoverable by them — but they are not provable from a run ledger, and the only
> symptom of a missed dispatch may still be a customer asking where their offer is.
> That is the accepted cost of deferring D6, and it is why the outbox stays on the
> hardening list rather than being dropped.

**Base-vs-branch gap, recorded honestly:** reasons (2) and (3) above cite fixes that
live on the **unmerged `muse/waitlist` branch** (F3 key-scope fix, F4 retirement, F9
scan, sweep steps 0/4/5, `released_slots` + `offer_waitlist_slot` RPC). **On this
base (`ef8fae79`) none of those exist** — there is no `released_slots` table, no
`offer_waitlist_slot` RPC, no F9 scan. So on the Core base the notification leg is
best-effort *without* the bounded self-healing the decision relies on. This record
must not claim the waitlist branch's mitigations as Core properties until that branch
merges. **The accepted cost on this base is strictly larger than the caveat as
written.**

Closest machinery on this base (none of it is an outbox):
`booking_communication_intents` + capture trigger (a comms *record*, not a delivery
outbox), `reminders` + `idempotency_key` + `reminder_attempts`, `inbound_webhook_events`
(inbound idempotency only), `booking_cancellation_work` (whose own migration comment
states it is "not a delivery outbox").

## 3. Revenue-reporting reconciliation — the reporting branch (unmerged)

`getHomeReporting` on `muse/reporting` @ `9beb7478` behaves correctly *while
deferred*: revenue is `status: "unavailable"` with an explicit reason
(`REVENUE_UNAVAILABLE_REASON` — no settled-payment source, payments not enabled,
no payment account, Stripe webhook unconfigured because Stripe is parked), never
zero. Booking buckets are payment-independent and may ship; the revenue half ships
in its deferred state. That branch is **NOT merged** into `muse-on-backend` and
none of it exists on this base — this record describes the feed as **absent on
Core**, with the reporting branch as the (unmerged) implementation of the
deferred-state behaviour. **Merge dependency:** landing it also lands the
`listWalletLedger` owner guard (`requireCompanyOwner`) — until that merge, any
company member can read the ledger under the `"members read ledger"` policy, so
the wallet must not be described as owner-only. The reporting branch's migration
`20261125050000_wallet_ledger_owner_only_read.sql` collides with the waitlist
branch's `20261125050000_waitlist_recovery.sql` (same timestamp, two files, both
unmerged/unapplied): whichever merges second must be renumbered before landing.
Prerequisites for revenue ever becoming real: un-park a provider per company
(`payment_accounts` row + `payments_enabled=true`), a live webhook secret, a true
settlement date, and the net-vs-gross decision.

## 4. Gating implemented in this round (code, not just documentation)

Stripe is parked by owner decision 2026-11-17 ("Keep stripe out for now"), but the
audit proved the park was **not a code gate**:

1. **`createBookingCheckout` had no auth middleware** — anyone knowing a booking
   UUID could attempt checkout and flip it to `payment_status='pending'`.
   Fixed (`src/lib/payments.functions.ts`): `requireSupabaseAuth` middleware (as
   every neighbouring fn has) + `requireCompanyAccess` for the booking's company,
   then `throw new Error(PAYMENTS_DEFERRED_MESSAGE)` **before** any provider call.
   The code below the gate is the resume path; re-enabling also needs a
   customer-facing auth design for this fn (it has no customer caller today) —
   do not just delete the throw. Pinned by `tests/unit/core-deferrals-gating.test.ts`.
2. **`upsertPaymentAccount` accepted arbitrary BYO credentials**, and the Stripe
   provider in BYO mode uses `account.credentials.secret_key` as the Stripe key
   (`stripe-provider.ts`), so a tenant-pasted key could execute a real checkout
   while the platform key was parked. Fixed
   (`src/lib/payments-accounts.functions.ts`): any Stripe BYO account, and any
   Stripe account carrying a `secret_key` credential, is rejected with
   `STRIPE_BYO_REJECTED_MESSAGE` before the upsert. Other providers are
   unaffected by the Stripe park; platform-mode Stripe is already inert (no
   platform key exists). Existing BYO rows (none live — `payment_accounts` is
   empty) would be inert anyway because checkout now fails closed first.
   Pinned by `tests/unit/core-deferrals-gating.test.ts`.
3. **Stripe readiness registry contradicted the park.**
   `src/lib/integration-registry.server.ts` listed Stripe as
   `readiness: "production"` ("Accept payments for bookings. Supports one-time
   payments and deposits.") and `tests/unit/integration-hardening.test.ts:304-309`
   pinned it. Both now say `readiness: "future"` with the park stated in the
   description, and the pin asserts `future` / not `production`. **This is a
   correction, not a weakening:** the old pin asserted the opposite of the
   owner's 2026-11-17 decision and of reality; the pin and the registry must
   agree that Stripe is deferred until the owner explicitly un-parks it.
   (Precedent: the customers-privacy pin correction in the decision-deck round.)
   Stripe no longer appears in `getProductionIntegrations()`.

Checked and **not** a bypass (no change made): `saveCompanySecrets`
(`src/lib/integrations.functions.ts`) lets a tenant admin store a Stripe secret
key in `company_secrets`, but no code reads that key as a live key — `getStripe`
uses only the platform env key and the Stripe provider uses only
`payment_accounts` credentials (BYO) or the env key (platform). It is write-only
storage with no consumer. If a consumer is ever wired, it must go through the
same park gate.

## 5. D5 — actor deletion policy (DECIDED 2026-11-25)

**Decision: ON DELETE SET NULL for every actor-attribution FK to `auth.users`.**
A deleted user's history rows survive (what happened, when, to which
booking/publication) but lose *who* acted (`actor_id` → NULL). Keeping the
explicit RESTRICT was rejected.

Reasons, in order:

1. **RESTRICT half-deprovisions users today.** The only user-deletion path is
   SCIM (`deleteScimAuthUser`): it deletes `company_members` +
   `user_custom_roles` *first*, then calls `auth.admin.deleteUser`. Under
   RESTRICT that call fails with a raw FK violation for any operator with
   history, leaving the user member-less but still existing, and the SCIM
   caller with a DB error instead of an outcome. No SCIM pre-check existed.
   With SET NULL the delete succeeds and the half-deprovisioned state cannot
   occur on this path.
2. **It matches in-repo precedent.** Phase-B tables already use
   `ON DELETE SET NULL` for actor columns (`company_member_role_history`,
   `cms_operation_events`, `post_operation_events`), as do most newer
   `created_by`/`updated_by` columns. The RESTRICT tables are the older
   (August 2026) governed-ledger tables.
3. **Audit-trail integrity is preserved in substance.** The event itself —
   booking, tenant, operation, before/after status and version, timestamp —
   survives deletion. Only the actor attribution is lost, and only for users
   actually deleted (a rare, deliberate act). A history row that cannot name
   its actor is still a complete record of *what* happened.
4. **Readers already tolerate NULL.** `getBookingHistory` maps a NULL
   `actor_id` to actorKind `"other"` / label `"System"`
   (`today-schedule.functions.ts:274,297`); no reader assumes non-null.
5. **The cost is bounded and recorded.** The idempotency replay guards that
   compare `event_row.actor_id <> auth.uid()` evaluate to NULL (not true)
   when the stored actor is NULL, so that check is skipped for events whose
   actor was deleted. Tenant/permission checks still run first, and a replay
   only re-returns the same booking row — it changes no state.

**Migration (files only, unapplied):**
`supabase/migrations/20261125060000_actor_deletion_set_null.sql`. It converts
**11 FKs** (8 RESTRICT + 3 NO ACTION — the default, which also blocks deletion —
on nullable platform-admin audit columns, without which the decision would not
actually deliver deletability):

| Table | Column | Was |
|---|---|---|
| `booking_lifecycle_events` | `actor_id` | RESTRICT, NOT NULL |
| `booking_cancellation_work` | `requested_by` | RESTRICT, NOT NULL |
| `page_lifecycle_events` | `actor_id` | RESTRICT, NOT NULL |
| `booking_embed_publications` | `created_by` / `revoked_by` | RESTRICT, NOT NULL / nullable |
| `booking_embed_publication_origins` | `created_by` / `retired_by` | RESTRICT, NOT NULL / nullable |
| `booking_embed_lifecycle_events` | `actor_id` | RESTRICT, NOT NULL |
| `system_updates` | `requested_by` | NO ACTION, nullable |
| `platform_observability` | `updated_by` | NO ACTION, nullable |
| `platform_settings` | `updated_by` | NO ACTION, nullable |

Each conversion drops `NOT NULL` where present, drops the existing FK, and
re-adds it as `ON DELETE SET NULL`, guarded by `to_regclass` so it applies on
databases whose chain lacks a table. **Two paired CHECKs had to be relaxed in
the same migration**, or user deletion would fail with a CHECK violation instead
of an FK violation: `booking_embed_publications` (revoked status required
`revoked_by NOT NULL`) and `booking_embed_publication_origins` (`retired_at` set
required `retired_by NOT NULL`). Both now allow the actor to be NULL while the
timestamp stands ("revoked/retired by a deleted user"); the revocation /
retirement functions still set the actor at write time.

**Audit corrections found while implementing D5** (the audit §5 named three
tables wrongly; the names above are verified against the migration files and
live staging `pg_constraint`): `page_publication_events` is actually
`page_lifecycle_events`; `booking_embed_publication_versions` is actually
`booking_embed_publication_origins`; `booking_embed_publication_events` is
actually `booking_embed_lifecycle_events`. The audit said "7 FKs" but listed 8;
there are 8 RESTRICT actor FKs, plus the 3 NO ACTION ones above. A full live
staging `pg_constraint` inventory confirms no other `auth.users` FK blocks
deletion: everything else is already `SET NULL` or `CASCADE` (memberships,
ownership, and auth rows cascade, as they should).

**Live counts before writing the migration** (2026-11-25, direct read-only
psql to `que-staging-supabase-db`, peer auth — PostgREST was degraded, so this
bypassed it; method: `docker exec -u postgres que-staging-supabase-db psql -d
postgres -tAc "SELECT count(*), count(DISTINCT …)"`):
`booking_lifecycle_events` 27 rows / 3 distinct actors (all 3 still exist in
`auth.users`); `booking_cancellation_work` 12 rows / 1 distinct `requested_by`;
`booking_embed_publications` 0 rows; `booking_embed_lifecycle_events` 0 rows;
`system_updates` 0 rows; `platform_settings` 27 rows;
`platform_observability` 1 row; 39 bookings; 10 auth users. The migration
therefore changes zero live rows today; it changes what a future delete is
allowed to do. (Earlier rounds counted 19 lifecycle events; the count is now
27 — derive expectations from live ground truth, not from older evidence.)

**What D5 does not do:** it does not add a SCIM pre-check — with SET NULL the
pre-check is moot, because the delete no longer fails on history. If
`deleteUser` fails for an unrelated reason after membership deletion, the
half-deprovisioned shape is still theoretically possible; that is a separate
SCIM robustness item, not a D5 item.

## 6. Identifiers preserved (do not rename/drop while deferred)

- **Deposits:** `bookings.deposit_cents`, `total_cents`, `stripe_session_id`,
  `stripe_payment_intent`, `payment_status`, `paid_at`;
  `services.payment_mode`, `deposit_amount_cents`, `deposit_percent`;
  `companies.payments_enabled`, `default_payment_provider`,
  `stripe_secret_key`, `stripe_webhook_secret`; `payment_accounts` (+ `mode`,
  `credentials`, `account_id`), `platform_payment_settings`, `coupons`,
  `wallet_ledger` (+ `gross_cents`, `platform_fee_cents`,
  `net_to_tenant_cents`), `payouts`, `checkout_sessions`; fns
  `createBookingCheckout`, `computeChargeable`, `getStripe`, `validateCoupon`,
  `listCoupons`/`upsertCoupon`/`deleteCoupon`,
  `listPaymentAccounts`/`upsertPaymentAccount`/`deletePaymentAccount`/`startOnboarding`,
  `listPayouts`/`recordPayout`; route `/api/public/webhook/stripe`; RPCs
  `claim_inbound_webhook_event` / `complete_inbound_webhook_event`.
- **Card-on-file (fraud-defense data, not a vault):**
  `companies.stripe_customer_id`; `payment_attempts` (+ `card_last4`,
  `card_brand`, `card_fingerprint`), `payment_disputes`.
- **Revenue reporting:** `wallet_ledger` (+ `kind` values `earning`/`refund`/
  `payout`/`adjustment`, unique index
  `wallet_ledger_provider_kind_external_ref_uidx`); `getTenantAnalytics`,
  `listWalletLedger`; `FORBIDDEN_DECISION_METRICS`, `DECISION_PRIORITIES`,
  `ATTENTION_ITEM_KINDS` (decision-deck.ts). On the reporting branch
  (unmerged): `getHomeReporting`, `REPORTING_CONTRACT_VERSION`,
  `REVENUE_UNAVAILABLE_REASON`, `REPORTING_DENIAL_MESSAGE`,
  `assessRevenueSourceAvailability`, `authorizeReportingCaller`,
  `resolveReportingCompanyId`, `workspace.reporting` bucket, migration
  `20261125050000_wallet_ledger_owner_only_read.sql`.
- **3-day / Timeline / Agenda:** nothing to preserve (nothing exists). Preserve
  the *existing* calendar identifiers instead: `listMyBookings`,
  `getStaffFlowView`, `getStaffTodaySchedule`, `getOwnerDecisionDeck`,
  `WorkspaceCalendar` month/week/day.
- **Actor deletion:** `booking_lifecycle_events.actor_id` (+ `operation_id`,
  previous/next status/version); `booking_cancellation_work.requested_by` (+
  `lifecycle_event_id`); publishing/embed actor FKs (corrected names in §5);
  SCIM fns `deleteScimAuthUser`, `createScimAuthUser` (+ rollback), route
  `DELETE /api/public/scim/v2/Users/:id`.
- **Outbox:** `booking_communication_intents` (+ capture trigger), `reminders`
  (+ `idempotency_key`), `reminder_attempts`, `inbound_webhook_events`,
  `booking_cancellation_work`. On the waitlist branch (unmerged):
  `released_slots`, `offer_waitlist_slot`, `SweepOutcome.truncated`,
  `RELEASE_NOTICE_RECONCILE_HOURS`.

## 7. What remains (not done in this round)

- **Marketing/docs copy** claiming card-on-file / deposits as shipped
  (`src/lib/marketing-content.ts:252,962`, `src/lib/public-narrative.ts:344-346`,
  `src/lib/que-docs-content.ts`) — correcting copy is Codex's surface, not this
  backend round's. Recorded here so it is not lost; do not present those claims
  as live.
- **`listWalletLedger` owner guard** — ships with the reporting-branch merge
  (§3); until then the wallet must not be described as owner-only.
- **Migration `20261125060000` is files-only, unapplied everywhere** (as is
  `20261125050000` on its branches). Applying it is the owner's decision. It
  needs a disposable-DB chain proof before it is relied on (see evidence file).
- **Live verification of the gating** — staging PostgREST is degraded (pool
  exhausted, healthz db fail), so no live probe was possible; the gating is
  proven at unit + source-contract level only. Re-probe after staging recovers.
- **Resume conditions:** deposits / card-on-file / revenue reporting resume
  only on explicit owner approval, with (for payments) a live provider key,
  a webhook secret, and the customer-auth design for `createBookingCheckout`;
  the 3-day / Timeline / Agenda views each need their own server fn + range
  read when built; the outbox stays on the post-Core hardening list.

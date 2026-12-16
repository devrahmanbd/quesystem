# QUE Core booking engine — architecture requirements and future roadmap

This document states what the Core booking engine must preserve now so the MVP can grow — solo → small team → multi-location — without a second booking engine or a destructive redesign. It is the architectural companion to [MVP.md](../MVP.md) and [PRODUCT-PHASES.md](../PRODUCT-PHASES.md). It describes requirements and extension points only; it authorizes no build. Future capabilities are listed in [Future.md](../Future.md); this document explains how each one evolves from the Core.

**Evidence base:** the 2026-12-07 architecture audit of main `5e237c34`
(182 migrations), refreshed 2026-12-16 against final Phase 01 closeout main
`3bd66820` (**199 migrations**; production beta tree 180, 19 unapplied,
deployment NO-GO pending owner inputs + release approval). "Implemented"
below means on main and acceptance-proven in disposable stacks, not live in
production. Every claim about current behaviour names the migration, RPC,
or file that proves it. Open owner decisions (SMS placement, deposits,
3-day/Team Timeline/Agenda, MCP surface, resources, one-company-per-owner)
are preserved in [MVP.md](../MVP.md), not settled here. **Do not merge this
document set (PR #46) without owner review.**

## 1. The engine as found

One admission authority, one availability evaluator, one lifecycle. That shape is the architecture — everything else in this document protects it.

- **One admission authority.** All bookings enter through a single SECURITY DEFINER serialized core under per-staff-per-date advisory locks, with strict offered-set admission: a booking is admitted only if the exact instant was offered by the authoritative slot generator. Public, operator, and Manager admission all decide inside the serialized transaction, including assignment admission (round-robin selection, collective `expectedStaffIds` guard, `staff_members.is_active`) in `20261215170000`. The boundary is tenant-, service-, staff-, and — since `20261215120000` — location-scoped.
- **One evaluator.** All availability answers come from one precedence-ordered predicate, `is_booking_slot_available_authoritative` (`20261125050000:211`), fed by eight tables (staff weekly hours, overrides, time-off, company business hours, company holidays, busy blocks, service rules, caps). New scheduling dimensions are new precedence steps and new input tables, not a new engine.
- **Bookability is independent of role.** There is no `is_bookable` flag and no role-based bookability rule; `staff_members.is_active` (default true, `20261215170000`) gates options/admission. Whether a person can be booked is decided per service by `services.assigned_staff_ids` + `services.assignment_mode` (`single` / `round_robin` / `collective`). A staff row is a person record with a nullable `user_id` — it need not be an auth user.
- **Locations are optional but real.** `bookings.location_id`, `services.location_id`, and `staff_members.location_id` are nullable FKs; `location_business_hours` and location-scoped `staff_availability.location_id` rows make the evaluator location-aware when present (`20261215120000`). A solo business with no locations is the normal, valid state and behaves as before.
- **Lifecycle and audit.** Book → Confirm → Remind → Attend, and Cancel → Release → Waitlist offer → Refill, with versioned optimistic concurrency (`operation_version`, PT409 conflicts) and an `actor_kind` audit trail; manual recovery offers (`20261215160000`) share the sweep semantics. The 5-minute confirm-release sweep is live in production; the manual-offer and Manager lifecycle contracts are main-only until deploy.
- **Tenant isolation.** Scoping is derived server-side in RPCs; caller-supplied ids are re-validated; scoped Managers are excluded from legacy resolvers and act only through manager RPCs. RLS is enabled on all chain tables. F4.1 anon catalog write-grant revocation (`20261215140000`) and F4.2 encrypted calendar-feed envelopes (`20261215141000`, no plaintext credentials) are on main; production still shows the F4.1 drift live and the pre-envelope feed schema (0 feed rows) until apply.

## 2. Architectural requirements the engine must preserve

These are constraints on every future change, not features. A change that breaks one is a redesign, not an extension.

1. **AR-1 — One admission path.** Every booking creation — public, operator, Manager, agent, MCP, future channel — calls the same serialized core. No second admission path, no direct-INSERT creation path, no bypass of the offered-set check. (Operator creation now exists as such a caller: `admit_booking_for_operator`, born confirmed, location stamped, audited blocklist override — not a second engine.)
2. **AR-2 — One evaluator.** All availability answers come from `is_booking_slot_available_authoritative` and the authoritative slot generator. No per-surface availability logic, no frontend-computed slots. New dimensions are additive precedence steps (§3).
3. **AR-3 — Offered-set admission.** A booking is admitted only for an instant the generator offered for that (service, staff, location, date) — the location dimension landed in `20261215120000`. Never admit a caller-supplied time the generator did not offer.
4. **AR-4 — Advisory-lock discipline.** Overlap prevention rests on per-staff-per-date advisory locks plus re-check-then-insert inside one transaction. There is no `EXCLUDE`/overlap DB constraint (party-sum capacity cannot be expressed as a plain EXCLUDE), so the lock discipline *is* the contract: any new writer (resources, future RPCs) must take the same lock family, and a contract test must fail any writer that skips it.
5. **AR-5 — Tenant scope derived server-side.** Company, service, staff, and location ids are resolved from the booking row, the token, or `auth.uid()` — never trusted from the caller. Authorization lives in the RPC and the backend, not in hidden buttons.
6. **AR-6 — Versioned lifecycle, audited.** Every state transition carries `operation_version` (PT409 on conflict) and a `booking_lifecycle_events` row with `actor_kind`. No transition without an audit row; no silent state changes.
7. **AR-7 — Data-presence gating.** Every extension is gated by the *presence of its data*, not by settings screens: no locations → today's behaviour; no resources → no resource step; no manager invites → today's roles. Existing workspaces, bookings, calendars, and customer data behave identically after an additive migration — provable by a disposable-DB replay of the full chain plus the unit suite and the release gate.
8. **AR-8 — Additive-only schema evolution.** Migrations add columns/tables; they do not drop, rename, or rewrite existing data. Backfills are idempotent. The admission core, the offered-set contract, the lifecycle/audit model, and the tenant model do not change.
9. **AR-9 — One company per owner (product shape, confirm before changing — open owner decision).** `companies.owner_id` is `UNIQUE`. Branches are locations of one company, not separate companies under one owner account. A franchise model of separate companies per owner would require a deliberate tenant-model change — it is not an incremental extension.
10. **AR-10 — Schema before backend before UI.** The evaluator must accept a new dimension before any UI offers it. Never wire a UI control to a capability the backend does not enforce — the booking-questions defect (required questions rendered nowhere but enforced server-side; since fixed) is the cautionary example.

## 3. Extension points (designed now, built progressively)

Each extension point states the intended design and the constraint it must respect. None of these is built by this document.

### 3.1 Location-scoped scheduling (implemented on main)

Landed in `20261215120000` (main-only until production apply). As built:
`location_business_hours` (location, weekday, start/end; fallback to
company hours), nullable `location_id` on `staff_availability`
(NULL = all locations; a location row governs that branch), a
location-aware evaluator/admission, public-booking location picker, and
location-hours settings. Time-off stays location-agnostic. With no location
data present, behaviour is unchanged (AR-7). Not built: the originally
sketched `staff_locations` / `service_locations` junctions (primary location
+ service location FKs carry the current model), waitlist-entry location
threading, and location-change reschedule — residuals, not blockers.
Branch service catalogs and cross-branch scheduling remain future (§5).

### 3.2 Bookable resources (rooms, equipment)

- **Tables (additive, only when a business creates one):** `resources` (company-scoped, optional `location_id`, type room/equipment, capacity, `is_active`); `service_resources` (service → resource, required, quantity); `booking_resources` (booking → resource, resolved at admission).
- **Evaluator:** Step 13a — for each required resource, the resource must be free for the occupied window, using the same party-sum/overlap logic as staff and the same lock family (`que:resource:<company>:<resource>:<date>`). No resources configured → the step is skipped entirely.
- **Constraint:** resources are constraints on a booking, not bookable entities with their own pages in Core. No resource scheduling beyond availability; no per-resource calendar UI in Core.

### 3.3 Manager and granular permissions (scoped Manager implemented)

- **As built:** scoped Manager membership (`20261208110000`), schedule /
  directory / customers / availability reads, operator admission forced to
  scope, lifecycle mutation (`20261214120000`), and Manager invitations
  with atomic single-use acceptance. Managers are excluded from legacy
  company resolvers; authorization is derived inside the manager RPCs
  (AR-5), never from caller-supplied scope.
- **Future granularity:** `custom_roles` and `role_permissions` already exist as tables; a permission editor and configurable scopes build on them. D7 masking applies unchanged.
- **Constraint:** `staff.manage` / `services.manage` / `locations.manage` stay owner-only until a wider manager set is explicitly defined. Do not widen them silently.

### 3.4 Operator booking creation (implemented on main)

`createOperatorBooking` → `admit_booking_for_operator` reuses the admission
core with operator context: owner, staff with `bookings.create`, or scoped
Manager; bookings born confirmed with `location_id` stamped at admission;
blocklist override explicit and audited with a reason; `operationId` +
request hash make retries idempotent. It is not a second admission path.

### 3.5 "Any available" professional (implemented on main)

Round-robin "Any available" is offered in the public and operator flows;
selection is decided inside the serialized admission transaction
(`20261215170000`), collective admission is guarded by `expectedStaffIds`,
and inactive staff (`is_active = false`) offer no slots.

## 4. Target model (relationships)

```
companies (1 owner via owner_id UNIQUE; slug; timezone)
  │ 1—* company_members (user, role)          ← membership & workspace access
  │ 1—* user_roles (global) + role_permissions / custom_roles
  │       + scoped manager (membership scope + manager RPCs + invites)
  │
  │ 1—* staff_members (person record; user_id NULLABLE)
  │       + is_active flag (landed; no is_bookable flag)
  │       ├── staff_availability (weekly) + optional location_id NULL
  │       ├── staff_hour_overrides (per date) + optional location_id NULL
  │       ├── staff_time_off (ranges; location-agnostic)
  │       └── primary location_id (staff_locations junction not built)
  │
  │ 1—* locations (branch; timezone; is_active)
  │       └── location_business_hours (landed; fallback: company hours)
  │           (service_locations junction not built)
  │
  │ 1—* services (duration, buffers, capacity=party size, notice,
  │     window, caps, assignment_mode, assigned_staff_ids, questions)
  │
  │ 1—* resources (future; company-scoped, optional location_id)
  │       └── service_resources (required, quantity)
  │       └── booking_resources (resolved at admission)
  │
  │ 1—* bookings (location_id written at creation +
  │     booking_resources rows; status/version/audit unchanged)
  │
  └── availability evaluator (extended precedence — §3.1/§3.2)
```

**Deliberately not added:** per-location pricing or currency (`services.price_cents` stays company-level); resource scheduling beyond availability; multi-company ownership (AR-9); cost centres, payroll, inventory, or any multi-tenant hierarchy beyond company → location.

## 5. Future roadmap

Each deferred capability states how it evolves from the Core, what data-model change it needs, and what compatibility constraint the current implementation must preserve. Triggers are evidence or owner decisions, not dates.

| Capability | Evolves from | Data-model change | Compatibility constraint | Trigger |
|---|---|---|---|---|
| Advanced role builder and custom roles | `custom_roles` + `role_permissions` tables already exist | Seed/extend rows; editor UI only | Never widen `staff.manage` / `services.manage` / `locations.manage` silently; manager set is the template | Owner asks for delegation beyond the minted manager set |
| Granular permission editor and configurable scopes | `role_permissions`; the scoped-manager read scope (§3.3) | None (rows + UI) | Permission checks stay in RPCs (AR-5); UI never grants what the backend denies | Pilot demand for delegation |
| Advanced branch-manager administration | Scoped Manager + location scoping as built | Branch-scoped manager assignment rows | A manager's scope is a subset of the owner's; no manager can change owners, plans, or other managers | Multi-branch businesses with branch managers |
| Complex multi-branch operations | §3.1 location scoping | `location_business_hours`, `service_locations`, per-location availability (all additive) | Data-presence gating (AR-7): location-less companies behave identically | Branch-scoped scheduling proven on one branch first |
| Independent branch service catalogs and scheduling rules | `service_locations` with per-location staff lists | Per-location service config columns (additive) | NULL inherits the service-level list; no duplication of the booking engine | A branch offers a service the others do not |
| Cross-branch staff scheduling and availability management | `staff_locations` + per-location availability rows | None beyond §3.1 | One staff row per person across branches; no second identity per branch | A professional works two branches with different hours |
| Rooms, equipment, and other bookable resources | §3.2 | `resources` + `service_resources` + `booking_resources` | Resource step skipped when unconfigured; same lock family (AR-4) | **Open owner decision: Core extension vs later phase**; a clinic/salon needs a room for a booking to be valid |
| Advanced professional-selection and resource-allocation workflows | Round-robin/collective modes + §3.5 | None (UI + discovery lookup) | Selection never bypasses the offered set (AR-3) | Clinics expecting "first available consultant" |
| SMS confirmation and communications | Confirmation loop (Core) + notification router/adapters on main, channels OFF | Provider credentials + explicit enabling + delivery proof | The loop works with delivery disabled; a captured intent never claims a send | **Open owner decision: SMS placement (Core vs Phase 03)**; then provider + one proven live send per channel |
| Calling, WhatsApp, Telegram, Discord | Intent/orchestration code (contracted) | Per-channel adapter config | QBX stays a separate product; no channel claims without delivery proof | Provider selection + real test delivery (Phase 03) |
| Agent and MCP | `apps/mcp-server` + `packages/que-sdk` in-tree, unverified/unhosted; admission/mutation authorities | Scoped tool grants + approval records + hosted transport | Agents use the same admission core (AR-1); consequential actions need approval; all activity audited | **Open owner decision: MCP surface/phase**; scoped actions and audit proven |
| CMS, website authoring, embeds, SEO | Governed authoring paths | Already exist (Standard) | Publication needs separate authority and evidence; legacy compatibility until migration is proven | Phase 02 approval |
| Deposits and card-on-file | `bookings.deposit_cents`, `services.payment_mode` (exist, unread) | Provider config + ledger | Checkout stays fail-closed while Stripe is parked; no fabricated payment success | Owner un-parks Stripe with test keys + settlement source |
| API v1 | Retired — 10 stub routes, every handler 410 | None | Do not resurrect without a new versioned contract and scoped-key design | A versioned public API is scoped as a product decision |

## 6. Migration strategy (summary)

Additive-only migrations in dependency order. Every new evaluator step is gated on the presence of the new data, so existing workspaces behave identically. Backfill is a no-op for solo and single-location businesses (no location rows → nothing observable changes). Ship in the order schema → backend → UI. Production apply follows `phase01-production-deploy-checklist.md`: disposable-DB proof of the chain (199/199 replayed), ledger-baseline decision (production has no ledger today), encrypted backup + isolated restore verification, the 19-migration filename-ordered apply (plus PR #63's `20261216100000` as 20th only if merged before the window), post-apply F4.1 ACL and PostgREST `pgrst.db_pre_request` hook verification, no deploy without owner release authorization.

What is explicitly **not** a migration: the admission core, the offered-set contract, the lifecycle/audit model, and the tenant-isolation model do not change; no existing booking, waitlist entry, or lifecycle event is rewritten; no customer must re-book, re-confirm, or re-learn a workflow. The public booking flow gains at most two *optional* steps (location, any-available) that appear only when the business has configured the underlying data.

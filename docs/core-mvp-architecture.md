# QUE Core booking engine — architecture requirements and future roadmap

This document states what the Core booking engine must preserve now so the MVP can grow — solo → small team → multi-location — without a second booking engine or a destructive redesign. It is the architectural companion to [MVP.md](../MVP.md) and [PRODUCT-PHASES.md](../PRODUCT-PHASES.md). It describes requirements and extension points only; it authorizes no build. Future capabilities are listed in [Future.md](../Future.md); this document explains how each one evolves from the Core.

**Evidence base:** the 2026-12-07 architecture audit of main `5e237c34` (182 migrations; findings re-verified against main for this document). Every claim about current behaviour names the migration, RPC, or file that proves it.

## 1. The engine as found

One admission authority, one availability evaluator, one lifecycle. That shape is the architecture — everything else in this document protects it.

- **One admission authority.** All bookings enter through a single SECURITY DEFINER core, `create_public_booking_serialized` → `_internal` (`20261128140000:44`), under per-staff-per-date advisory locks, with strict offered-set admission: a booking is admitted only if the exact instant was offered by the authoritative slot generator (`is_offered_slot_authoritative`, `20261127120000:62`). The boundary is tenant-, service-, and staff-scoped — and location-agnostic, which is what makes it extendable.
- **One evaluator.** All availability answers come from one precedence-ordered predicate, `is_booking_slot_available_authoritative` (`20261125050000:211`), fed by eight tables (staff weekly hours, overrides, time-off, company business hours, company holidays, busy blocks, service rules, caps). New scheduling dimensions are new precedence steps and new input tables, not a new engine.
- **Bookability is independent of role.** There is no `is_bookable` flag and no role-based bookability rule anywhere in the chain. Whether a person can be booked is decided per service by `services.assigned_staff_ids` + `services.assignment_mode` (`single` / `round_robin` / `collective`). A staff row is a person record with a nullable `user_id` — it need not be an auth user.
- **Locations are nullable labels.** `bookings.location_id`, `services.location_id`, and `staff_members.location_id` all exist as nullable FKs (`ON DELETE SET NULL`). A solo business with no locations is the normal, valid state.
- **Lifecycle and audit.** Book → Confirm → Remind → Attend, and Cancel → Release → Waitlist offer → Refill, with versioned optimistic concurrency (`operation_version`, PT409 conflicts) and a six-value `actor_kind` audit trail. The 5-minute confirm-release sweep is live in production.
- **Tenant isolation.** Scoping is derived server-side in RPCs; caller-supplied ids are re-validated. RLS is enabled on all chain tables; bookings are RPC-only (anon holds nothing, authenticated SELECT only — live-verified).

## 2. Architectural requirements the engine must preserve

These are constraints on every future change, not features. A change that breaks one is a redesign, not an extension.

1. **AR-1 — One admission path.** Every booking creation — public, operator, agent, MCP, future channel — calls the same serialized core. No second admission path, no direct-INSERT creation path, no bypass of the offered-set check. (Operator creation, OP-CREATE, is the one missing caller: one RPC + form reusing the core with an operator flag, not a second engine.)
2. **AR-2 — One evaluator.** All availability answers come from `is_booking_slot_available_authoritative` and the authoritative slot generator. No per-surface availability logic, no frontend-computed slots. New dimensions are additive precedence steps (§3).
3. **AR-3 — Offered-set admission.** A booking is admitted only for an instant the generator offered for that (service, staff, date) — extended in future to (service, staff, location, date). Never admit a caller-supplied time the generator did not offer.
4. **AR-4 — Advisory-lock discipline.** Overlap prevention rests on per-staff-per-date advisory locks plus re-check-then-insert inside one transaction. There is no `EXCLUDE`/overlap DB constraint (party-sum capacity cannot be expressed as a plain EXCLUDE), so the lock discipline *is* the contract: any new writer (resources, future RPCs) must take the same lock family, and a contract test must fail any writer that skips it.
5. **AR-5 — Tenant scope derived server-side.** Company, service, staff, and location ids are resolved from the booking row, the token, or `auth.uid()` — never trusted from the caller. Authorization lives in the RPC and the backend, not in hidden buttons.
6. **AR-6 — Versioned lifecycle, audited.** Every state transition carries `operation_version` (PT409 on conflict) and a `booking_lifecycle_events` row with `actor_kind`. No transition without an audit row; no silent state changes.
7. **AR-7 — Data-presence gating.** Every extension is gated by the *presence of its data*, not by settings screens: no locations → today's behaviour; no resources → no resource step; no manager invites → today's roles. Existing workspaces, bookings, calendars, and customer data behave identically after an additive migration — provable by a disposable-DB replay of the full chain plus the unit suite and the release gate.
8. **AR-8 — Additive-only schema evolution.** Migrations add columns/tables; they do not drop, rename, or rewrite existing data. Backfills are idempotent. The admission core, the offered-set contract, the lifecycle/audit model, and the tenant model do not change.
9. **AR-9 — One company per owner (product shape, confirm before changing).** `companies.owner_id` is `UNIQUE`. Branches are locations of one company, not separate companies under one owner account. A franchise model of separate companies per owner would require a deliberate tenant-model change — it is not an incremental extension.
10. **AR-10 — Schema before backend before UI.** The evaluator must accept a new dimension before any UI offers it. Never wire a UI control to a capability the backend does not enforce — the booking-questions defect (required questions rendered nowhere but enforced server-side) is the cautionary example.

## 3. Extension points (designed now, built progressively)

Each extension point states the intended design and the constraint it must respect. None of these is built by this document.

### 3.1 Location-scoped scheduling (settle the design now)

The one design that must be settled now, because deferring it again is what makes the retrofit expensive.

- **Tables (additive):** `staff_locations` junction (staff ↔ locations, `is_primary` flag; backfill from `staff_members.location_id`, kept as the primary); `location_business_hours` (location, weekday, start/end; fallback to `company_business_hours` when no row exists); `service_locations` (service ↔ locations, with per-location `assigned_staff_ids` — NULL means inherit the service-level list); nullable `location_id` on `staff_availability` and `staff_hour_overrides` (NULL means all locations; a row with a location wins for that branch). Time-off stays location-agnostic — time off is personal.
- **Evaluator (three additive steps, each a no-op without the data):** Step 7a — location business hours (fit inside them, else fall back to company hours); Step 10a — location-scoped staff hours (a (staff, weekday, location) row governs for that branch, else the location-agnostic row); Step 13a — resource availability (see §3.2). Slot generation gains an optional `_location_id` (NULL = today's per-staff generation); admission writes `bookings.location_id` (the column already exists).
- **Constraint:** with no location data present, behaviour is byte-identical to today. The public flow gains a location step only when the company has more than one active location with scoped services.

### 3.2 Bookable resources (rooms, equipment)

- **Tables (additive, only when a business creates one):** `resources` (company-scoped, optional `location_id`, type room/equipment, capacity, `is_active`); `service_resources` (service → resource, required, quantity); `booking_resources` (booking → resource, resolved at admission).
- **Evaluator:** Step 13a — for each required resource, the resource must be free for the occupied window, using the same party-sum/overlap logic as staff and the same lock family (`que:resource:<company>:<resource>:<date>`). No resources configured → the step is skipped entirely.
- **Constraint:** resources are constraints on a booking, not bookable entities with their own pages in Core. No resource scheduling beyond availability; no per-resource calendar UI in Core.

### 3.3 Manager and granular permissions

- **Minting the manager (Required for current MVP):** seed `role_permissions` rows for `manager` with a documented delegated set (bookings, services view, staff view, locations view — owner to confirm scope); fix `accept_account_invitation()` to accept `'manager'`; add the assignment UI. The permission rows, the invite path, and the UI land together — never one without the others.
- **Future granularity:** `custom_roles` and `role_permissions` already exist as tables; a permission editor and configurable scopes build on them. A fourth read scope is needed in the list APIs alongside owner `company` / staff `own` / `none`: manager scope (assigned locations/staff). D7 masking applies unchanged.
- **Constraint:** `staff.manage` / `services.manage` / `locations.manage` stay owner-only until the manager set is defined. Do not widen them silently.

### 3.4 Operator booking creation (OP-CREATE, Required for current MVP)

One operator-create RPC + server function reusing the admission core with operator context (`actor_kind = operator`, `bookings.edit` gate, no guest rate limit, confirm deadline optional/skippable by permission, version/audit identical). It must NOT be a second admission path. The "New booking" workspace action links to the public guest flow today; the operator form replaces that link.

### 3.5 "Any available" professional (backend exists; UI gap)

Backend round-robin (`booking_round_robin_staff`) already resolves the least-booked eligible staff at booking time. The UI work is a first-free-staff lookup for discovery (reusing the same resolution) plus an "any available" choice in the public flow. Frontend-only; no evaluator change.

## 4. Target model (relationships)

```
companies (1 owner via owner_id UNIQUE; slug; timezone)
  │ 1—* company_members (user, role)          ← membership & workspace access
  │ 1—* user_roles (global) + role_permissions / custom_roles
  │       + manager minted here (permission rows + invite path + UI)
  │
  │ 1—* staff_members (person record; user_id NULLABLE)
  │       + is_bookable / is_active flags (additive; backfill true)
  │       ├── staff_availability (weekly) + optional location_id NULL
  │       ├── staff_hour_overrides (per date) + optional location_id NULL
  │       ├── staff_time_off (ranges; location-agnostic)
  │       └── staff_locations (staff *—* locations; is_primary)
  │
  │ 1—* locations (branch; timezone; is_active)
  │       ├── location_business_hours (fallback: company hours)
  │       └── service_locations (service *—* locations;
  │             per-location assigned_staff_ids, NULL = inherit)
  │
  │ 1—* services (duration, buffers, capacity=party size, notice,
  │     window, caps, assignment_mode, assigned_staff_ids, questions)
  │
  │ 1—* resources (future; company-scoped, optional location_id)
  │       └── service_resources (required, quantity)
  │       └── booking_resources (resolved at admission)
  │
  │ 1—* bookings (as today + location_id written at creation +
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
| Granular permission editor and configurable scopes | `role_permissions`; the fourth manager read scope (§3.3) | None (rows + UI) | Permission checks stay in RPCs (AR-5); UI never grants what the backend denies | Pilot demand for delegation |
| Advanced branch-manager administration | Minted manager + `staff_locations` + `service_locations` | Branch-scoped manager assignment rows | A manager's scope is a subset of the owner's; no manager can change owners, plans, or other managers | Multi-branch businesses with branch managers |
| Complex multi-branch operations | §3.1 location scoping | `location_business_hours`, `service_locations`, per-location availability (all additive) | Data-presence gating (AR-7): location-less companies behave identically | Branch-scoped scheduling proven on one branch first |
| Independent branch service catalogs and scheduling rules | `service_locations` with per-location staff lists | Per-location service config columns (additive) | NULL inherits the service-level list; no duplication of the booking engine | A branch offers a service the others do not |
| Cross-branch staff scheduling and availability management | `staff_locations` + per-location availability rows | None beyond §3.1 | One staff row per person across branches; no second identity per branch | A professional works two branches with different hours |
| Rooms, equipment, and other bookable resources | §3.2 | `resources` + `service_resources` + `booking_resources` | Resource step skipped when unconfigured; same lock family (AR-4) | A clinic/salon needs a room for a booking to be valid |
| Advanced professional-selection and resource-allocation workflows | Round-robin/collective modes + §3.5 | None (UI + discovery lookup) | Selection never bypasses the offered set (AR-3) | Clinics expecting "first available consultant" |
| SMS confirmation and communications | Confirmation loop (Core) + intent capture | Provider config + delivery records | The loop works with delivery disabled; a captured intent never claims a send | Owner selects a provider; provider tests pass (Phase 03) |
| Calling, WhatsApp, Telegram, Discord | Intent/orchestration code (contracted) | Per-channel adapter config | QBX stays a separate product; no channel claims without delivery proof | Provider selection + real test delivery (Phase 03) |
| Agent and MCP | Existing admission/mutation authorities | Scoped tool grants + approval records | Agents use the same admission core (AR-1); consequential actions need approval; all activity audited | Scoped actions and audit proven (Phase 03) |
| CMS, website authoring, embeds, SEO | Governed authoring paths | Already exist (Standard) | Publication needs separate authority and evidence; legacy compatibility until migration is proven | Phase 02 approval |
| Deposits and card-on-file | `bookings.deposit_cents`, `services.payment_mode` (exist, unread) | Provider config + ledger | Checkout stays fail-closed while Stripe is parked; no fabricated payment success | Owner un-parks Stripe with test keys + settlement source |
| API v1 | Retired (410) | None | Do not resurrect without a new versioned contract and scoped-key design | A versioned public API is scoped as a product decision |

## 6. Migration strategy (summary)

Additive-only migrations in dependency order: location scaffolding → evaluator wiring → resources → manager minting → backstop. Every new evaluator step is gated on the presence of the new data, so existing workspaces behave identically. Backfill is a no-op for solo and single-location businesses (no location rows → nothing observable changes). Ship in the order schema → backend → UI; the manager ships only when its permission rows, invite path, and UI land together. Production apply follows the established release discipline: disposable-DB proof of the migration chain, per-file readback, pre-release backup + rollback artifacts, no deploy without owner release authorization.

What is explicitly **not** a migration: the admission core, the offered-set contract, the lifecycle/audit model, and the tenant-isolation model do not change; no existing booking, waitlist entry, or lifecycle event is rewritten; no customer must re-book, re-confirm, or re-learn a workflow. The public booking flow gains at most two *optional* steps (location, any-available) that appear only when the business has configured the underlying data.

# QUE Core MVP

The MVP is **PHASE 01 — CORE** under [PRODUCT-PHASES.md](PRODUCT-PHASES.md). Its job is to make the appointment business operational: a reliably filled calendar of attended appointments, run from one workspace.

**Product definition (2026-11-21, conclusive):** QUE is an operating system for booking-led businesses, built to turn customer demand and available capacity into a reliably filled calendar of attended appointments. The appointment is the central object. Every major feature must strengthen the booking lifecycle or a directly connected part of running the business.

**Status (2026-12-07):** QUE beta is live in production. Confirmation is link-based; no SMS provider is configured. See [Gap analysis](#gap-analysis) for what is working, what is required for the MVP, and what is deferred.

## The booking loop

The critical loop is:

**Book → Confirm → Remind → Attend** — or **Decline / cancel → Release slot → Offer to waitlist → Refill.**

Concretely: service setup → authoritative slots → serialized booking admission → authorized confirmation → completed, cancelled, or no-show → release and eligible waitlist recovery. Customer management tokens, staff permissions, and expected versions preserve the same authority. **The lifecycle must work with external delivery disabled** — a captured communication intent or a customer token action does not establish that a provider sent anything.

Confirmation is two-step in the sense the product definition requires: a confirmation request at booking, then a reminder/nudge before the deadline. Today both steps are link-based. The SMS *transport* for those steps is Phase 03 Expansion (see [Confirmation and SMS](#confirmation-and-sms)); the loop itself is Core.

## Roles: Owner, Manager, Staff

The workspace has three business roles. Their status is stated honestly — see the gap table for what each needs.

| Role | Definition | Status today |
|---|---|---|
| **Owner** | Owns the company (`companies.owner_id`, one account owns at most one company). Configures the business, services, staff, settings, plans. Sees the whole business day and all bookings. | **Working.** Owner bootstrap creates the owner membership and role. |
| **Manager** | Helps operate the business with delegated permissions: coordinates daily operations, manages bookings and staff inside an assigned scope (branch and/or team). Cannot change owners, plans, or other managers. May also be bookable, like any staff member. | **NOT a functional role today — Required for current MVP.** The `manager` value exists in the `app_role` enum, but no `role_permissions` rows are seeded for it, `has_permission()` never reads `company_members.role`, invite acceptance rejects any role other than `staff` (`accept_account_invitation`, `20261204160000`), and the UI defines manager as owner-or-super-admin (`isManager = isOwner \|\| isSuperAdmin`, `src/components/team-shell.tsx`). Minting the manager means seeding its permission rows, fixing the invite path, and adding UI — not "using the enum value." Until that lands, delegation is all-or-nothing: every "manager" is an owner. |
| **Staff** | Works their assigned schedules, appointments, and permitted customer information. Sees customer identity only for appointments assigned to them (D7 masking, enforced by the backend). | **Working**, within their scope. Staff membership and booking eligibility are independent: a staff row is a person record with a nullable `user_id` and need not be an auth user at all. |

**Role model (authoritative):** `super_admin` (platform operator), `owner`, `staff` — plus content-only roles under Standard (`content_editor`, `marketing_manager`). The `admin` enum value is likewise ungranted and unused. A single role registry is the future fix for the scattered vocabularies (see [Architecture](docs/core-mvp-architecture.md)); until then, this table is the definition.

**Owner bookable — Required for current MVP.** The owner may be bookable and manage personal availability and appointments, with no second account and no second owner role: a staff row can carry the owner's own `user_id`. Today there is no UI flow for it — owner bootstrap creates no staff row, onboarding's "First staff" step never says "this is you," and the owner must hand-create an unlabeled staff row, assign services, and set hours. The MVP requires a guided "make me bookable" step. Bookability itself is per-service (`services.assigned_staff_ids` + `assignment_mode`), never by role.

## Branches: the simple branch model

A **branch** is a `locations` record belonging to one company: name, address, phone, timezone, `is_active`. One company, many branches; one owner account owns at most one company (`companies.owner_id` UNIQUE) — branches are locations of one company, not separate companies under one owner.

**What works now (Core MVP):** a business can create branches (owner-only CRUD), assign a staff member's primary location and a service's location, and record a booking's location. A solo business never needs to configure a location at all — locations are optional, and a booking with no location is the normal valid state.

**What does not work now:** location-scoped scheduling. The availability evaluator never reads `location_id`; there are no per-location operating hours and no per-location staff availability; a service cannot be scoped to a branch in any way the evaluator honours. A professional cannot have different recurring hours per branch, and a service offered at one branch only cannot be hidden at the other. This is **not** an MVP behaviour gap — simple branch support is the MVP — but the *architecture* must preserve the path to it. The extension points are documented in [Architecture](docs/core-mvp-architecture.md) and must be settled now, because every company-level assumption baked into the evaluator makes the eventual retrofit more expensive. Complex multi-branch operations (branch service catalogs, cross-branch scheduling, branch-scoped manager access) are **future** — see [Future.md](Future.md).

## Confirmation and SMS

- **Core (MVP):** the two-step confirmation loop, reminders, and the release/waitlist recovery that follows a decline or a missed deadline. Link-based confirmation is the current implementation; intents record `delivery_disabled` where no provider is configured.
- **Phase 03 Expansion:** SMS confirmation and communications, calling, WhatsApp/Telegram/Discord, and the agent/MCP experience. SMS is a *channel* for the Core lifecycle, not a second lifecycle.
- **Reconciliation note:** the 2026-11-21 product definition describes the MVP loop as "SMS-first." That wording is superseded on *channel placement* by the phase taxonomy ([PRODUCT-PHASES.md](PRODUCT-PHASES.md)), the owner's link-based-first decision (2026-11-20), and the shipped beta. The loop shape — two-step confirmation, remind, attend, or decline → release → waitlist → refill — is unchanged and is Core. If the owner ever reverses the channel decision, only this section and the Expansion list change; no booking-model change is needed.

## Payments and deposits

**Deferred, by owner decision (2026-11-25).** Deposits and card-on-file are formally deferred; Stripe is parked and checkout fails closed. The columns exist (`bookings.deposit_cents`, `services.payment_mode`) but are never read by admission, the evaluator, or the booking flow, and there are no card-on-file columns at all. The product definition lists deposits as supporting the MVP loop; that part is superseded by the deferral decision. Do not describe deposits, card-on-file, or revenue reporting as MVP capabilities. Revenue reporting stays deferred until a genuine payment settlement source exists — unavailable revenue is reported as unavailable, never as zero.

## What is in the MVP

- Public booking through authoritative slots and serialized admission (one admission path, strict offered-set check, advisory locks, idempotency).
- Services with duration, buffers, capacity (party size), minimum notice, booking horizon, daily/weekly caps, assignment modes.
- Per-staff availability: weekly hours, per-date overrides, time-off, external busy blocks, company holidays, company business hours.
- Booking lifecycle with versioned optimistic concurrency and a full audit trail; cancellation with reason; reschedule against server-offered slots.
- Release and waitlist recovery, including the 5-minute confirm-release sweep.
- Customers, customer accounts, and self-service through the booking token page.
- Owner and staff workspaces (Today, Calendar, Bookings, Customers, Services, Team, Locations) with backend-enforced, tenant-scoped permissions and D7 staff masking.
- Simple branch records (see above).
- Guided onboarding that does not require teams, branches, or advanced permissions to start.

## What is out of the MVP

CMS and website authoring, pages, embeds, and SEO are **Standard** (Phase 02). SMS/calling/channels, Agent and MCP, advanced automation, and webhooks are **Expansion** (Phase 03). Advanced role builder and custom roles, granular permission editing, advanced branch-manager administration, complex multi-branch operations, branch service catalogs, cross-branch scheduling, rooms/equipment/resources, and advanced professional-selection workflows are **future** — see [Future.md](Future.md) and the [architecture roadmap](docs/core-mvp-architecture.md#5-future-roadmap). Native apps, EMR/charting/insurance, marketplace, full CRM, and Quebec/French remain deferred with their triggers in [Future.md](Future.md).

## Gap analysis

Findings from the 2026-12-07 architecture audit (evidence held with the project record; every finding re-verified against main `5e237c34` for this document). Classification: **Existing and working** · **Partially implemented** · **Required for current MVP** · **Future extension** · **Defect or architectural risk**.

| # | Finding | Classification | Evidence |
|---|---|---|---|
| G1 | Location-scoped scheduling missing — evaluator never reads `location_id`; no per-location hours or availability | Architectural requirement (extension points now); behaviour is **Future extension** | `20261125040000` (multi-location wiring PARKED); no `location_hours` table |
| G2 | No resource model (rooms/equipment) | **Future extension** | No rooms/resources table in the 182-migration chain |
| G3 | Manager role functionally dead | **Required for current MVP** | Enum value exists; no permission rows; invite rejects non-`staff`; UI aliases manager to owner |
| G4 | Owner cannot become bookable through the UI | **Required for current MVP** | No staff row at bootstrap; no guided flow; manual unlabeled sequence only |
| G5 | No operator booking creation (OP-CREATE) | **Required for current MVP** | No operator-create RPC/server function; "New booking" links to the public guest flow |
| G6 | Booking questions brick booking — required questions never render but are enforced server-side (plus a `key`/`id` mismatch) | **Defect — Required for current MVP** | `getBookingConfig` never selects `booking_questions` (`src/lib/booking.functions.ts:38-43`); enforced at `:410-425`; page notes it at `u.$slug.book.tsx:40-42` |
| G7 | No overlap EXCLUDE / constraint backstop — correctness rests on advisory-lock discipline | **Architectural risk** (hardening; optional) | No `EXCLUDE` in the chain; party-sum capacity cannot be expressed as a plain EXCLUDE |
| G8 | "Any available" professional not offered in the public UI (backend round-robin exists) | **Partially implemented** — UI gap; **Required for current MVP** if clinics are in scope, else near-term | Slot query disabled until staff chosen (`u.$slug.book.tsx:441`) |
| G9 | Grant drift: `anon` holds ALL on five tables in the live DB (chain grants SELECT only) | **Defect (defence-in-depth)** — not MVP-blocking; RLS still gates rows | Live production `information_schema.role_table_grants`; restore migration in the `20261128170000` pattern |
| G10 | Plaintext CalDAV password column | **Defect (security hygiene)** — future fix | `external_calendar_feeds.password text`, stored and read raw |
| G11 | Two parallel customer session booking-action implementations; only the older one is live | **Architectural risk** (dead code with `authenticated` grants) — retire or wire | `20261203210000` RPCs have zero TS callers |
| G12 | Round-robin / collective modes offered in the Services form but with no customer-visible effect in the public flow (which forces a specific pick) | **Partially implemented** — label-or-wire | `dashboard.services.tsx:888-889` vs `u.$slug.book.tsx:441` |
| G13 | Operator waitlist panel is read-only (no send-offer action); `/account/bookings` is read-only (no cancel/reschedule) | **Partially implemented** — **Required for current MVP** (waitlist offer) / near-term (account actions) | `booking-waitlist.tsx` has no mutation; `account.bookings.tsx` lists only |
| G14 | Invitations exist in the backend (token, 72h, single-use) but there is no invitations UI | **Partially implemented** — **Required for current MVP** (manager minting needs the invite path) | `invite_tokens` + `accept_account_invitation`; link-existing-user only in UI |
| G15 | Deposits / card-on-file inert; API v1 retired (410) | **Deferred** (deposits) / **Retired** (API v1) — see above | `docs/core-deferrals.md`; `api-v1-auth.server.ts:15` |

What the MVP does **not** need to resolve: G2 (resources), G7 (backstop — document the lock discipline instead), G9/G10 (hygiene fixes, scheduled separately), G11 (retire-or-wire decision, not a behaviour gap). Everything marked **Required for current MVP** must land before the MVP is called complete; everything marked **Future extension** stays in [Future.md](Future.md).

## Implementation sequence

Ship in this order. Do not build future features to unblock the MVP, and do not offer a capability in the UI before the backend enforces it (the booking-questions defect is the cautionary example).

1. **Defects first (G6).** Wire `getBookingConfig` to select `booking_questions` and align the `key`/`id` mismatch. One small fix; it un-bricks affected services.
2. **Required MVP gaps (G3, G4, G5, G14).** Mint the manager (permission rows + invite acceptance + UI, landing together); guided "make me bookable" owner step; operator booking creation as one RPC + form reusing the admission core (not a second engine); invitations UI on the existing backend.
3. **Wire-ups (G8, G13).** "Any available" option in the public flow (backend already resolves it); waitlist send-offer action; account-page booking actions.
4. **Architecture, documented not built (G1).** Settle the location-scoped scheduling design (extension points in the [architecture doc](docs/core-mvp-architecture.md)) so no new company-level assumption is baked into the evaluator. No behaviour change for existing workspaces.
5. **Hygiene separately (G9, G10, G11).** Grant-drift restore migration, CalDAV password discipline, retire-or-wire the duplicate session RPCs. None blocks the MVP.

## Acceptance criteria (Core MVP)

- **Solo owner:** completes the "make me bookable" step; a customer books the owner; the owner sees and confirms it on Today without changing roles; no location step appears and no location configuration is required.
- **Manager:** owner invites a manager, who accepts and is bookable; a customer books the manager; the manager sees only the delegated scope and can confirm/reschedule their own bookings; owner-only actions are refused in the UI and via direct RPC.
- **Five-person team:** mixed assignment modes, per-person hours/overrides/time-off, one deactivated and one non-bookable member; two simultaneous attempts on the same staff and time admit exactly one; round-robin resolves server-side; collective is refused when any member is busy; deactivated/non-bookable members offer no slots.
- **Simple branch:** owner adds a branch and assigns staff and services to it; bookings keep working exactly as before; no location-scoped scheduling is required for acceptance.
- **Operator booking:** an operator creates a booking from the workspace (e.g. a phone booking) through the operator RPC, with the operator recorded as the actor — not through the anonymous guest flow.
- **Booking questions:** a service with a required question renders the question in the public flow and accepts the booking when it is answered.
- **Lifecycle and recovery:** confirm → remind → attend and cancel → release → waitlist offer → refill all work with delivery disabled; no double-booking under concurrent admission; version conflicts surface as PT409.
- **Release evidence:** the release gate is green on main; the production smoke suite passes on the deployed build.

## Historical record

> The 2026-11-16 planning record that previously filled this file (340 lines: the merged MVP definition, "what is built," launch blockers, Slice 1, launch gates) is superseded and retained in this file's git history — do not cite it as current scope. Its live claims (SMS-first MVP loop with deposits on the loop, CMS/page-builder in the MVP, "not production-ready," staging state, MCP status, secrets and TLS items) are all superseded by [PRODUCT-PHASES.md](PRODUCT-PHASES.md), the 2026-11-25 consolidated decisions, and the beta release of 2026-12-07. The phase labels inside it are historical identifiers.

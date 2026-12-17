# QUE Core MVP

The MVP is **PHASE 01 — CORE** under [PRODUCT-PHASES.md](PRODUCT-PHASES.md). Its job is to make the appointment business operational: a reliably filled calendar of attended appointments, run from one workspace.

**Product definition (2026-11-21, conclusive):** QUE is an operating system for booking-led businesses, built to turn customer demand and available capacity into a reliably filled calendar of attended appointments. The appointment is the central object. Every major feature must strengthen the booking lifecycle or a directly connected part of running the business.

**Status (refreshed 2026-12-18 against main `3632684f`):** **Beta v1 is
deployed and live in production** (2026-12-17, main `3632684f`): core
booking engine + sign in/up for the client, their manager, staff and
branches. The production migration ledger stands at **204** (204 migration
files on main, final `20261217200000`), including PR #63 DB-layer AAL2
(`20261216100000`). Email is live and proven (custom SMTP; Auth recovery
and application email delivered and verified 2026-12-17). SMS, WhatsApp,
Telegram and Discord are OFF for beta v1 and belong to beta v2 (alert
channels + basic agent); Google sign-in is disabled. Confirmation remains
link-based; no SMS provider is configured.

> This document set (PR #46) defines Core MVP scope. The refresh below
> corrects factual claims against current main; it does not settle the
> open owner decisions listed next.

## Open owner decisions — preserved, not settled by this refresh

1. **SMS placement.** The 2026-11-21 product definition describes the MVP
   loop as SMS-first; the phase taxonomy and the link-based-first decision
   place the SMS *transport* in Phase 03 Expansion (see
   [Confirmation and SMS](#confirmation-and-sms)). That tension is recorded,
   not resolved here: whether SMS transport is Core or Expansion remains an
   owner decision. The loop shape is Core either way; non-email channels ship OFF
   until credentials + explicit enabling + a proven live send.
2. **Deposits / card-on-file: deferred** by owner decision (2026-11-25),
   Stripe parked, checkout fail-closed (see
   [Payments and deposits](#payments-and-deposits)). Un-parking is an owner
   decision with test keys + a settlement source.
3. **3-day view / Team Timeline / standalone Agenda.** Deferred from initial
   Core (2026-11-25), yet implemented on the frontend lane and present in
   `workspace-calendar.tsx`. The deferral-vs-implementation tension is an
   open reconciliation item: keep as Core, gate, or remove — owner decision.
4. **MCP surface.** `apps/mcp-server` + `packages/que-sdk` exist in-tree,
   unverified and unhosted; API v1 is retired (10 stub routes return 410).
   Whether MCP is a supported surface, and its phase, is an owner decision;
   no hosted-access claim is made.
5. **Resources (rooms/equipment).** No resource model exists; whether it is
   a Core extension or a later phase is open (gap G2, architecture §3.2).
6. **One company per owner.** `companies.owner_id` is UNIQUE; branches are
   locations of one company. A franchise/multi-company model would be a
   deliberate tenant-model change — confirm before changing (AR-9).

## The booking loop

The critical loop is:

**Book → Confirm → Remind → Attend** — or **Decline / cancel → Release slot → Offer to waitlist → Refill.**

Concretely: service setup → authoritative slots → serialized booking admission → authorized confirmation → completed, cancelled, or no-show → release and eligible waitlist recovery. Customer management tokens, staff permissions, and expected versions preserve the same authority. **The lifecycle must work with external delivery disabled** — a captured communication intent or a customer token action does not establish that a provider sent anything.

Confirmation is two-step in the sense the product definition requires: a confirmation request at booking, then a reminder/nudge before the deadline. Today both steps are link-based. The SMS *transport* placement (Core vs Phase 03 Expansion) is an open owner decision (see above); the loop itself is Core.

## Roles: Owner, Manager, Staff

The workspace has three business roles. Their status is stated honestly — see the gap table for what each needs.

| Role | Definition | Status today |
|---|---|---|
| **Owner** | Owns the company (`companies.owner_id`, one account owns at most one company). Configures the business, services, staff, settings, plans. Sees the whole business day and all bookings. | **Working.** Owner bootstrap creates the owner membership and role. |
| **Manager** | Scoped delegation: operates bookings inside an assigned scope (location and/or team), manages the scoped schedule/customers/availability reads, admits operator bookings forced to scope. Cannot change owners, plans, or other managers; excluded from every legacy company resolver — acts only through the manager RPCs. May also be bookable, like any staff member. | **Working in production (beta v1).** Scoped Manager membership, schedule/directory/customers/availability, operator admission, and lifecycle mutation (`mutateManagerBooking`, reschedule offered slots) are merged (`20261208110000`–`20261208150000`, `20261212153000`–`20261212161000`, `20261214120000`) and acceptance-proven, incl. location-manager isolation. Manager invitations issue/accept/replay-deny atomically. Live in production since the beta v1 deploy (2026-12-17). |
| **Staff** | Works their assigned schedules, appointments, and permitted customer information. Sees customer identity only for appointments assigned to them (D7 masking, enforced by the backend). | **Working**, within their scope. Staff membership and booking eligibility are independent: a staff row is a person record with a nullable `user_id` and need not be an auth user at all. |

**Role model (authoritative):** `super_admin` (platform operator), `owner`, scoped `manager`, `staff` — plus content-only roles under Standard (`content_editor`, `marketing_manager`). The `admin` enum value is likewise ungranted and unused. Super-admin surfaces are AAL2-gated at the function layer (native MFA); DB-layer AAL2 for direct PostgREST access is deployed (PR #63, `20261216100000`). A single role registry remains the future fix for the scattered vocabularies (see [Architecture](docs/core-mvp-architecture.md)); until then, this table is the definition.

**Owner bookable — Required for current MVP.** The owner may be bookable and manage personal availability and appointments, with no second account and no second owner role: a staff row can carry the owner's own `user_id`. Today there is no UI flow for it — owner bootstrap creates no staff row, onboarding's "First staff" step never says "this is you," and the owner must hand-create an unlabeled staff row, assign services, and set hours. The MVP requires a guided "make me bookable" step. Bookability itself is per-service (`services.assigned_staff_ids` + `assignment_mode`), never by role.

## Branches: the simple branch model

A **branch** is a `locations` record belonging to one company: name, address, phone, timezone, `is_active`. One company, many branches; one owner account owns at most one company (`companies.owner_id` UNIQUE) — branches are locations of one company, not separate companies under one owner.

**What works now (live in production, beta v1):** a business
can create branches (owner-only CRUD), assign a staff member's primary
location and a service's location, and record a booking's location — and
location-scoped scheduling is implemented: `location_business_hours`,
location-scoped `staff_availability` rows, a location-aware evaluator and
admission (`20261215120000`), a public-booking location picker, and
location-hours settings. A solo business never needs to configure a
location at all — locations are optional, and a booking with no location is
the normal valid state. Residuals: waitlist entries carry no location
(refill admits unscoped/derived; released-booking location is not threaded)
and there is no location-change reschedule. Complex multi-branch operations
(branch service catalogs, cross-branch scheduling) remain **future** — see
[Future.md](Future.md).

## Confirmation and SMS

- **Core (MVP):** the two-step confirmation loop, reminders, and the release/waitlist recovery that follows a decline or a missed deadline. Link-based confirmation is the current implementation; intents record `delivery_disabled` where no provider is configured.
- **Channel placement — OPEN owner decision:** the phase taxonomy places SMS confirmation and communications, calling, WhatsApp/Telegram/Discord, and the agent/MCP experience in Phase 03 Expansion; the 2026-11-21 product definition describes the MVP loop as "SMS-first." This refresh preserves that tension rather than settling it. SMS is a *channel* for the Core lifecycle, not a second lifecycle, under either placement.
- **Implementation state (main):** a provider-independent notification router with SMTP / Twilio SMS / Meta WhatsApp / Telegram / Discord adapters is merged; email is enabled and proven live (custom SMTP, 2026-12-17); SMS, WhatsApp, Telegram and Discord ship OFF for beta v1 (beta v2 scope), credential presence enables nothing, and a disabled channel records `suppressed` with zero network calls. No SMS provider is configured, so confirmation remains link-based.
- **Reconciliation note:** the loop shape — two-step confirmation, remind, attend, or decline → release → waitlist → refill — is unchanged and is Core. Settling the channel placement changes this section and the Expansion list; no booking-model change is needed.

## Payments and deposits

**Deferred, by owner decision (2026-11-25).** Deposits and card-on-file are formally deferred; Stripe is parked and checkout fails closed. The columns exist (`bookings.deposit_cents`, `services.payment_mode`) but are never read by admission, the evaluator, or the booking flow, and there are no card-on-file columns at all. The product definition lists deposits as supporting the MVP loop; that part is superseded by the deferral decision. Do not describe deposits, card-on-file, or revenue reporting as MVP capabilities. Revenue reporting stays deferred until a genuine payment settlement source exists — unavailable revenue is reported as unavailable, never as zero.

## What is in the MVP

- Public booking through authoritative slots and serialized admission (one admission path, strict offered-set check, advisory locks, idempotency).
- Services with duration, buffers, capacity (party size), minimum notice, booking horizon, daily/weekly caps, assignment modes.
- Per-staff availability: weekly hours, per-date overrides, time-off, external busy blocks, company holidays, company business hours.
- Booking lifecycle with versioned optimistic concurrency and a full audit trail; cancellation with reason; reschedule against server-offered slots.
- Release and waitlist recovery, including the 5-minute confirm-release sweep.
- Customers, customer accounts, and self-service through the booking token page.
- Owner, scoped-Manager, and staff workspaces (Today, Calendar, Bookings, Customers, Services, Team, Locations) with backend-enforced, tenant-scoped permissions and D7 staff masking.
- Operator booking creation from the workspace (born confirmed, location stamped at admission, blocklist override explicit/audited with reason) and manual waitlist-recovery offers.
- Team invitations (Manager and staff; atomic single-use, replay denied 13/13; raw token returned once to the owner — email delivery not wired).
- Branch records with location-scoped scheduling (see above).
- Guided onboarding that does not require teams, branches, or advanced permissions to start.

## What is out of the MVP

CMS and website authoring, pages, embeds, and SEO are **Standard** (Phase 02). SMS/calling/channels, Agent and MCP, advanced automation, and webhooks are **Expansion** (Phase 03). Advanced role builder and custom roles, granular permission editing, advanced branch-manager administration beyond the scoped Manager, complex multi-branch operations, branch service catalogs, cross-branch scheduling, rooms/equipment/resources, and advanced professional-selection workflows are **future** — see [Future.md](Future.md) and the [architecture roadmap](docs/core-mvp-architecture.md#5-future-roadmap). Native apps, EMR/charting/insurance, marketplace, full CRM, and Quebec/French remain deferred with their triggers in [Future.md](Future.md).

## Gap analysis

Original findings from the 2026-12-07 architecture audit (main `5e237c34`,
182 migrations), refreshed 2026-12-18 against main `3632684f`
(**204 migrations**, production ledger 204, beta v1 deployed 2026-12-17).
"Implemented" below means merged and live in production unless a residual
is named.
Classification: **Existing and working** · **Partially implemented** ·
**Required for current MVP** · **Future extension** · **Defect or
architectural risk**.

| # | Finding (2026-12-07) | Status at main `3632684f` (beta v1 live) | Evidence |
|---|---|---|---|
| G1 | Location-scoped scheduling missing | **Implemented, live** — location hours, location-scoped staff availability, location-aware evaluator/admission, public location picker. Residuals: waitlist entries carry no location; no location-change reschedule | `20261215120000` (`location_business_hours`, `staff_availability.location_id`); contract matrix §11/§14.6 |
| G2 | No resource model (rooms/equipment) | **Future extension — phase decision open** (owner decision 5 above) | No rooms/resources table in the 204-migration chain |
| G3 | Manager role functionally dead | **Implemented, live** — scoped Manager membership/schedule/directory/operator admission/lifecycle, manager-aware permission checks, manager invitations | `20261208110000`–`20261208150000`, `20261214120000`; acceptance role/isolation 30/30 |
| G4 | Owner cannot become bookable through the UI | **Still open — Required for current MVP** if guided owner-bookable is in scope; no guided "make me bookable" flow found on main (manual staff-row sequence only) | Onboarding has no owner-bookable step |
| G5 | No operator booking creation (OP-CREATE) | **Implemented, live** — operator admission RPC + workspace form, born confirmed, location stamped, audited blocklist override | `20261208100000`, `20261215170000`; `createOperatorBooking` |
| G6 | Booking questions brick booking | **Fixed, live** — config selects `booking_questions`, public flow renders and submits answers, server enforces required labels | `booking.functions.ts` select + `u.$slug.book.tsx` rendering |
| G7 | No overlap EXCLUDE / constraint backstop | **Architectural risk** (unchanged) — correctness rests on advisory-lock discipline, now incl. assignment admission inside the serialized transaction | No `EXCLUDE` in the chain; party-sum capacity cannot be expressed as a plain EXCLUDE |
| G8 | "Any available" professional not offered in the public UI | **Implemented, live** — round-robin "Any available" in public and operator flows; collective guarded by `expectedStaffIds` | `20261215170000`; `u.$slug.book.tsx`, `operator-booking-form.tsx` |
| G9 | Grant drift: `anon` holds ALL on five tables in the live DB | **Fixed and live** — restoration migration applied in the beta v1 window; anon grants verified at exactly 5 SELECT-only after apply | `20261215140000` (F4.1); deploy checklist step 7 |
| G10 | Plaintext CalDAV password column | **Fixed and live** — feeds seal credentials into a `v1:` AES-256-GCM envelope, plaintext columns rejected by trigger, safe column projection; calendar encryption key generated server-side in the beta v1 window | `20261215141000` (F4.2) |
| G11 | Two parallel customer session booking-action implementations | **Architectural risk** (unchanged) — session RPCs exist in SQL with no TS caller; retire-or-wire still owed | Contract matrix §14.9 |
| G12 | Round-robin / collective modes with no customer-visible effect | **Implemented, live** — see G8; assignment admission decides selection inside the serialized transaction | `20261215170000` |
| G13 | Operator waitlist panel read-only; `/account/bookings` read-only | **Partially implemented** — manual waitlist offer + recovery actions implemented and live (`20261215160000`, dashboard recovery); account page remains history-only (cancel/reschedule via booking token page) | `offerReleasedSlotToWaitlist`; `account.bookings.tsx` |
| G14 | Invitations backend exists, no invitations UI | **Implemented, live** — team-invite UI issues Manager/staff invitations; acceptance atomic single-use, replay denied 13/13 (PR #66). Residual: email delivery not wired, raw token returned once to the owner | `20261215130000`; `team-invite.tsx` |
| G15 | Deposits / card-on-file inert; API v1 retired (410) | **Deferred** (deposits, owner decision) / **Retired** (API v1) — correction: **10 stub `src/routes/api/v1/` routes exist**, every handler returns HTTP 410 `DEVELOPER_PLATFORM_RETIRED`; there is no live v1 surface | `docs/core-deferrals.md`; `developer-platform-retirement.ts` |

Beta v1 is live (2026-12-17, main `3632684f`, ledger 204, email proven,
non-email channels OFF for beta v2). What remains is the open owner
decisions above, controlled onboarding, and the residual Core items below.
Everything marked **Future extension** stays in [Future.md](Future.md).

## Implementation sequence

The 2026-12-07 build sequence (defects → Manager/operator/invitations →
wire-ups → location architecture → hygiene) has largely landed on main —
see the gap table. What remains, in order:

1. **Owner decisions** (above): SMS placement, deposits, 3-day/Team
   Timeline/Agenda reconciliation, MCP surface, resources, one-company-per-
   owner.
2. **Beta v2:** alert channels (SMS/WhatsApp/Telegram/Discord) + basic
   agent, with provider credentials, explicit enabling, and a proven live
   send per channel before any channel claim ships.
3. **Residual Core items:** guided owner-bookable flow (G4), waitlist
   location threading + location-change reschedule (G1 residuals),
   invitation email delivery (G14), duplicate session-RPC retire-or-wire
   (G11), account-page booking actions (G13).

## Acceptance criteria (Core MVP)

- **Solo owner:** completes the "make me bookable" step; a customer books the owner; the owner sees and confirms it on Today without changing roles; no location step appears and no location configuration is required.
- **Manager:** owner invites a manager, who accepts and is bookable; a customer books the manager; the manager sees only the delegated scope and can confirm/reschedule their own bookings; owner-only actions are refused in the UI and via direct RPC. *(Acceptance-proven; live in beta v1.)*
- **Five-person team:** mixed assignment modes, per-person hours/overrides/time-off, one deactivated and one non-bookable member; two simultaneous attempts on the same staff and time admit exactly one; round-robin resolves server-side; collective is refused when any member is busy; deactivated/non-bookable members offer no slots.
- **Branch:** owner adds a branch, sets location hours and scoped availability; public booking offers the location picker and admits only slots the location-aware evaluator offered; a location-less business is unaffected.
- **Operator booking:** an operator creates a booking from the workspace (e.g. a phone booking) through the operator RPC, born confirmed with location stamped and the operator recorded as the actor — not through the anonymous guest flow.
- **Booking questions:** a service with a required question renders the question in the public flow and accepts the booking when it is answered.
- **Lifecycle and recovery:** confirm → remind → attend and cancel → release → waitlist offer → refill all work with delivery disabled; no double-booking under concurrent admission; version conflicts surface as PT409.
- **Release evidence:** Phase 01 acceptance GO on main (three fresh-stack runs 10/0/0 with DB readbacks, Q1 30/30, role/isolation/responsive 30/30, replay 13/13, qa:sweep 21/21); the release gate green on the pinned deploy SHA; the production smoke suite passes on the deployed build. *(Beta v1 deployed 2026-12-17 at `3632684f`, ledger 204, email proven; onboarding is controlled, not open signup marketing.)*

## Historical record

> The 2026-11-16 planning record that previously filled this file (340 lines: the merged MVP definition, "what is built," launch blockers, Slice 1, launch gates) is superseded and retained in this file's git history — do not cite it as current scope. Its live claims (SMS-first MVP loop with deposits on the loop, CMS/page-builder in the MVP, "not production-ready," staging state, MCP status, secrets and TLS items) are all superseded by [PRODUCT-PHASES.md](PRODUCT-PHASES.md), the 2026-11-25 consolidated decisions, and the beta release of 2026-12-07. The phase labels inside it are historical identifiers.

# QUE Core MVP

The MVP is **PHASE 01 — CORE** under [PRODUCT-PHASES.md](PRODUCT-PHASES.md). Its job is to make the appointment business operational: a reliably filled calendar of attended appointments, run from one workspace.

**Product definition (2026-11-21, conclusive):** QUE is an operating system for booking-led businesses, built to turn customer demand and available capacity into a reliably filled calendar of attended appointments. The appointment is the central object. Every major feature must strengthen the booking lifecycle or a directly connected part of running the business.

**Status (refreshed 2026-12-16 against main `3bd66820`):** Phase 01
closeout is complete on main — independent acceptance **GO**, and the
closeout leftovers are merged (PR #64 SQL contract signatures + semver
audit fix, PR #66 invitation replay 13/13, PR #67 `test:qa:sweep` 21/21,
PR #68 `/admin/permissions` reachable). Production still runs the
2026-12-07 beta `3dc3dd64`; deployment of main is **NO-GO** pending owner
inputs + explicit release approval (19 migrations unapplied; no production
migration ledger; see `docs/phase01-production-deploy-checklist.md` and
`docs/handoffs/contract-matrix.md`). Confirmation is link-based; no SMS
provider is configured; notification channels ship OFF. PR #63 (Codex,
DB-layer AAL2, migration `20261216100000`) is a named remaining dependency,
not merged.

> **Owner review gate:** this document set (PR #46) defines Core MVP scope.
> **Do not merge without owner review.** The refresh below corrects factual
> claims against current main; it does not settle the open owner decisions
> listed next, and merging it is the owner's call.

## Open owner decisions — preserved, not settled by this refresh

1. **SMS placement.** The 2026-11-21 product definition describes the MVP
   loop as SMS-first; the phase taxonomy and the link-based-first decision
   place the SMS *transport* in Phase 03 Expansion (see
   [Confirmation and SMS](#confirmation-and-sms)). That tension is recorded,
   not resolved here: whether SMS transport is Core or Expansion remains an
   owner decision. The loop shape is Core either way; channels ship OFF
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
| **Manager** | Scoped delegation: operates bookings inside an assigned scope (location and/or team), manages the scoped schedule/customers/availability reads, admits operator bookings forced to scope. Cannot change owners, plans, or other managers; excluded from every legacy company resolver — acts only through the manager RPCs. May also be bookable, like any staff member. | **Working on main; not in production.** Scoped Manager membership, schedule/directory/customers/availability, operator admission, and lifecycle mutation (`mutateManagerBooking`, reschedule offered slots) are merged (`20261208110000`–`20261208150000`, `20261212153000`–`20261212161000`, `20261214120000`) and acceptance-proven, incl. location-manager isolation. Manager invitations issue/accept/replay-deny atomically. Absent from the production beta until the 19-migration apply + deploy. |
| **Staff** | Works their assigned schedules, appointments, and permitted customer information. Sees customer identity only for appointments assigned to them (D7 masking, enforced by the backend). | **Working**, within their scope. Staff membership and booking eligibility are independent: a staff row is a person record with a nullable `user_id` and need not be an auth user at all. |

**Role model (authoritative):** `super_admin` (platform operator), `owner`, scoped `manager`, `staff` — plus content-only roles under Standard (`content_editor`, `marketing_manager`). The `admin` enum value is likewise ungranted and unused. Super-admin surfaces are AAL2-gated at the function layer (native MFA); DB-layer AAL2 for direct PostgREST access is PR #63, unmerged. A single role registry remains the future fix for the scattered vocabularies (see [Architecture](docs/core-mvp-architecture.md)); until then, this table is the definition.

**Owner bookable — Required for current MVP.** The owner may be bookable and manage personal availability and appointments, with no second account and no second owner role: a staff row can carry the owner's own `user_id`. Today there is no UI flow for it — owner bootstrap creates no staff row, onboarding's "First staff" step never says "this is you," and the owner must hand-create an unlabeled staff row, assign services, and set hours. The MVP requires a guided "make me bookable" step. Bookability itself is per-service (`services.assigned_staff_ids` + `assignment_mode`), never by role.

## Branches: the simple branch model

A **branch** is a `locations` record belonging to one company: name, address, phone, timezone, `is_active`. One company, many branches; one owner account owns at most one company (`companies.owner_id` UNIQUE) — branches are locations of one company, not separate companies under one owner.

**What works now (on main; production beta lags until deploy):** a business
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
- **Implementation state (main):** a provider-independent notification router with SMTP / Twilio SMS / Meta WhatsApp / Telegram / Discord adapters is merged; every channel ships OFF, credential presence enables nothing, and a disabled channel records `suppressed` with zero network calls. Production has no SMTP values and no SMS provider, so confirmation remains link-based and no live send is proven for any channel.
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
182 migrations), refreshed 2026-12-16 against main `3bd66820`
(**199 migrations**; production beta tree 180, 19 unapplied). "On main"
means merged and acceptance-proven in disposable stacks; it does **not**
mean live in production until the owner-approved apply + deploy.
Classification: **Existing and working** · **Partially implemented** ·
**Required for current MVP** · **Future extension** · **Defect or
architectural risk**.

| # | Finding (2026-12-07) | Status at final main `3bd66820` | Evidence |
|---|---|---|---|
| G1 | Location-scoped scheduling missing | **Implemented on main** — location hours, location-scoped staff availability, location-aware evaluator/admission, public location picker. Residuals: waitlist entries carry no location; no location-change reschedule | `20261215120000` (`location_business_hours`, `staff_availability.location_id`); contract matrix §11/§14.6 |
| G2 | No resource model (rooms/equipment) | **Future extension — phase decision open** (owner decision 5 above) | No rooms/resources table in the 199-migration chain |
| G3 | Manager role functionally dead | **Implemented on main** — scoped Manager membership/schedule/directory/operator admission/lifecycle, manager-aware permission checks, manager invitations | `20261208110000`–`20261208150000`, `20261214120000`; acceptance role/isolation 30/30 |
| G4 | Owner cannot become bookable through the UI | **Still open — Required for current MVP** if guided owner-bookable is in scope; no guided "make me bookable" flow found on main (manual staff-row sequence only) | Onboarding has no owner-bookable step |
| G5 | No operator booking creation (OP-CREATE) | **Implemented on main** — operator admission RPC + workspace form, born confirmed, location stamped, audited blocklist override | `20261208100000`, `20261215170000`; `createOperatorBooking` |
| G6 | Booking questions brick booking | **Fixed on main** — config selects `booking_questions`, public flow renders and submits answers, server enforces required labels | `booking.functions.ts` select + `u.$slug.book.tsx` rendering |
| G7 | No overlap EXCLUDE / constraint backstop | **Architectural risk** (unchanged) — correctness rests on advisory-lock discipline, now incl. assignment admission inside the serialized transaction | No `EXCLUDE` in the chain; party-sum capacity cannot be expressed as a plain EXCLUDE |
| G8 | "Any available" professional not offered in the public UI | **Implemented on main** — round-robin "Any available" in public and operator flows; collective guarded by `expectedStaffIds` | `20261215170000`; `u.$slug.book.tsx`, `operator-booking-form.tsx` |
| G9 | Grant drift: `anon` holds ALL on five tables in the live DB | **Fix on main, drift still live in production** — restoration migration merged; read-only verification 2026-12-16 confirms anon still holds all 7 privileges on the five catalog tables (RLS on) until apply; post-apply ACL re-query is the acceptance check | `20261215140000` (F4.1); deploy checklist step 7 |
| G10 | Plaintext CalDAV password column | **Fixed on main, not yet in production** — feeds seal credentials into a `v1:` AES-256-GCM envelope, plaintext columns rejected by trigger, safe column projection; production still on the pre-envelope schema until apply, with **0 feed rows** so no reconnection/rotation is owed; `CALENDAR_FEED_ENCRYPTION_KEY` required before first use | `20261215141000` (F4.2) |
| G11 | Two parallel customer session booking-action implementations | **Architectural risk** (unchanged) — session RPCs exist in SQL with no TS caller; retire-or-wire still owed | Contract matrix §14.9 |
| G12 | Round-robin / collective modes with no customer-visible effect | **Implemented on main** — see G8; assignment admission decides selection inside the serialized transaction | `20261215170000` |
| G13 | Operator waitlist panel read-only; `/account/bookings` read-only | **Partially implemented** — manual waitlist offer + recovery actions implemented on main (`20261215160000`, dashboard recovery); account page remains history-only (cancel/reschedule via booking token page) | `offerReleasedSlotToWaitlist`; `account.bookings.tsx` |
| G14 | Invitations backend exists, no invitations UI | **Implemented on main** — team-invite UI issues Manager/staff invitations; acceptance atomic single-use, replay denied 13/13 (PR #66). Residual: email delivery not wired, raw token returned once to the owner | `20261215130000`; `team-invite.tsx` |
| G15 | Deposits / card-on-file inert; API v1 retired (410) | **Deferred** (deposits, owner decision) / **Retired** (API v1) — correction: **10 stub `src/routes/api/v1/` routes exist**, every handler returns HTTP 410 `DEVELOPER_PLATFORM_RETIRED`; there is no live v1 surface | `docs/core-deferrals.md`; `developer-platform-retirement.ts` |

What remains before the MVP is *live* (not merely on main): the production
window in `docs/phase01-production-deploy-checklist.md` (owner inputs,
ledger baseline, 19-migration apply, hook/ACL verification, deploy, smoke),
PR #63 (Codex) for DB-layer AAL2, and the open owner decisions above.
Everything marked **Future extension** stays in [Future.md](Future.md).

## Implementation sequence

The 2026-12-07 build sequence (defects → Manager/operator/invitations →
wire-ups → location architecture → hygiene) has largely landed on main —
see the gap table. What remains, in order:

1. **Owner decisions** (above): SMS placement, deposits, 3-day/Team
   Timeline/Agenda reconciliation, MCP surface, resources, one-company-per-
   owner — and this document set's own merge (PR #46, owner review).
2. **PR #63 (Codex)** DB-layer AAL2: merge + gate, or explicitly accept the
   residual until it lands.
3. **Production window** per the deploy checklist: owner inputs (ledger
   baseline, SMTP, channels, calendar key, Google broker, rollback
   trigger), backup + isolated restore verification, apply the 19
   migrations (+ `20261216100000` as 20th if #63 merged), post-apply
   ACL/hook verification, deploy behind healthz, real-session smoke,
   channel proof. No step is authorized by this document.
4. **Residual Core items:** guided owner-bookable flow (G4), waitlist
   location threading + location-change reschedule (G1 residuals),
   invitation email delivery (G14), duplicate session-RPC retire-or-wire
   (G11), account-page booking actions (G13).

## Acceptance criteria (Core MVP)

- **Solo owner:** completes the "make me bookable" step; a customer books the owner; the owner sees and confirms it on Today without changing roles; no location step appears and no location configuration is required.
- **Manager:** owner invites a manager, who accepts and is bookable; a customer books the manager; the manager sees only the delegated scope and can confirm/reschedule their own bookings; owner-only actions are refused in the UI and via direct RPC. *(Acceptance-proven on main; production smoke owed at deploy.)*
- **Five-person team:** mixed assignment modes, per-person hours/overrides/time-off, one deactivated and one non-bookable member; two simultaneous attempts on the same staff and time admit exactly one; round-robin resolves server-side; collective is refused when any member is busy; deactivated/non-bookable members offer no slots.
- **Branch:** owner adds a branch, sets location hours and scoped availability; public booking offers the location picker and admits only slots the location-aware evaluator offered; a location-less business is unaffected.
- **Operator booking:** an operator creates a booking from the workspace (e.g. a phone booking) through the operator RPC, born confirmed with location stamped and the operator recorded as the actor — not through the anonymous guest flow.
- **Booking questions:** a service with a required question renders the question in the public flow and accepts the booking when it is answered.
- **Lifecycle and recovery:** confirm → remind → attend and cancel → release → waitlist offer → refill all work with delivery disabled; no double-booking under concurrent admission; version conflicts surface as PT409.
- **Release evidence:** Phase 01 acceptance GO on main (three fresh-stack runs 10/0/0 with DB readbacks, Q1 30/30, role/isolation/responsive 30/30, replay 13/13, qa:sweep 21/21); the release gate green on the pinned deploy SHA; the production smoke suite passes on the deployed build. *(Production evidence is owed — deployment is NO-GO until owner inputs + release approval.)*

## Historical record

> The 2026-11-16 planning record that previously filled this file (340 lines: the merged MVP definition, "what is built," launch blockers, Slice 1, launch gates) is superseded and retained in this file's git history — do not cite it as current scope. Its live claims (SMS-first MVP loop with deposits on the loop, CMS/page-builder in the MVP, "not production-ready," staging state, MCP status, secrets and TLS items) are all superseded by [PRODUCT-PHASES.md](PRODUCT-PHASES.md), the 2026-11-25 consolidated decisions, and the beta release of 2026-12-07. The phase labels inside it are historical identifiers.

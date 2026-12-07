# QUE product phases

QUE is a booking-led operating system for appointment businesses. Its first promise is a reliable booking loop and a calendar owners can operate. Each phase extends the same application, tenant context, permissions, booking authority and data. Engineering programs and release gates run across these product phases.

## PHASE 01 — CORE

**Current · MVP**

### Booking Operations

The foundation of QUE. Make appointment businesses operational.

- Booking and calendar management
- Availability and scheduling
- Services, customers and team
- Booking lifecycle and cancellation
- Recovery and waitlist
- Core business operations

Core owns the booking state machine, confirmation by authorized operators, cancellation, released capacity and waitlist admission. Its release must work without Phase 03 delivery. A captured communication intent or customer token action does not establish that a provider sent anything. Preserve server-side tenant scope and own-customer visibility.

## PHASE 02 — STANDARD

**Next phase**

### CMS & Business Presence

Give businesses the tools to manage their online presence within QUE.

- CMS and content management
- Website and page builder
- Pages, forms and media
- SEO and domains
- Booking website and embeds
- Business content management

Standard reuses Core's company, service and booking context. Governed authoring, preview and publication need separate authority and evidence. Preserve existing legacy data and rendering compatibility until migration is proven. Advanced marketing automation is outside this phase's baseline.

## PHASE 03 — EXPANSION

**Advanced capabilities**

### AI & Connected Infrastructure

Make QUE an intelligent operating system.

- QUE AI Agent
- MCP server and external AI agents
- Calling infrastructure
- SMS confirmation and communications
- Advanced automation and workflows
- Connected business operations

Expansion consumes the same tenant-owned records and authorized commands. SMS confirmation is a channel for the Core lifecycle. Agent and external clients use the existing admission and mutation authorities. Provider selection, adapter code, intent capture and actual delivery each require their own proof. Actions affecting customers require audited tenant scope, consent where applicable and approval at the appropriate boundary.

## Settled facts (Core, 2026-12-07)

Recorded from the 2026-12-07 architecture audit (findings re-verified against main `5e237c34`) and the owner's decisions. These are the facts the phase taxonomy is built on; a document that contradicts one of them is wrong, not a competing view.

- **Roles:** the functional business roles are owner and staff. A `manager` value exists in the `app_role` enum but is not a functional role: no permission rows are seeded for it, invite acceptance rejects non-`staff` roles, and the UI defines manager as owner-or-super-admin. Minting the manager is Required for the Core MVP (see [MVP.md](MVP.md)); until it lands, delegation is all-or-nothing. `super_admin` is the platform operator role. Content-only roles (`content_editor`, `marketing_manager`) belong to Standard.
- **One company per owner:** `companies.owner_id` is `UNIQUE`. Branches are locations of one company, not separate companies under one owner account.
- **Branches:** `locations` are company-scoped records. Location-scoped scheduling (per-location hours, per-location staff availability, per-location service scoping) is not Core behaviour; its design is settled in [the Core architecture document](docs/core-mvp-architecture.md) so the evaluator does not accumulate company-level assumptions. Complex multi-branch operations are future (see [Future.md](Future.md)).
- **Resources:** no rooms, equipment, or resource model exists in Core. Resources are a future extension (see the architecture document).
- **Operator booking creation:** no operator-create path exists in Core; "New booking" links to the public guest flow. Operator creation is Required for the Core MVP.
- **Confirmation:** the two-step confirmation loop is Core; SMS is the transport, and it is Phase 03 Expansion. The beta ships the loop link-based with no SMS provider configured. The 2026-11-21 product definition's "SMS-first" wording is superseded on channel placement by this taxonomy and the owner's link-based-first decision (2026-11-20); the loop shape is unchanged.
- **Deposits and card-on-file:** deferred by owner decision (2026-11-25); Stripe is parked and checkout fails closed. Not Core until un-parked with a settlement source.
- **API v1:** retired — the auth layer returns 410 and no v1 routes exist. A future public API needs a new versioned contract.
- **Core MVP definition:** [MVP.md](MVP.md). **Core engine requirements and extension points:** [docs/core-mvp-architecture.md](docs/core-mvp-architecture.md).

## Progression and release approval

| Phase | Dependency | Required evidence before approval |
|---|---|---|
| CORE | Tenant identity, authoritative availability and admission, secure deployment and usable owner and staff sessions | Verify parallel booking admission, role and customer privacy, lifecycle and version handling, recovery and waitlist, company-local dates, and responsive browser workflows. Include tenant isolation and rollback evidence. |
| STANDARD | Proven Core booking and tenant foundations | Prove scoped draft, preview, publish, revert and public rendering. Verify media access, form consent and abuse controls, domain ownership and embed origins. Confirm release flags, plan and role access per capability. |
| EXPANSION | Proven Core commands and stable tenant context. Standard publication and form authority apply where consumed. | Verify provider configuration, real test delivery, consent, callback validation, retry and idempotency. Verify Agent/MCP tool scope, human approvals, audit, failure recovery and observed test execution. |

A phase is approved explicitly by the product owner. Source presence, route registration, migration history, unit tests and isolated preview observations support different claims. Report the exact commit, environment, actor, operation and result. Track skipped and blocked checks separately. Review cross-phase stabilization, security, tenant isolation, accessibility, testing and deployment at each release.

## Implementation and exclusions

See the [feature and evidence matrix](docs/product-phase-crosswalk.md), [execution roadmap](ROADMAP.md), [Core MVP](MVP.md), [future scope](Future.md) and [system constitution](SYSTEM.md).

Native mobile apps, EMR/charting/insurance, complete CRM, marketplace expansion, financial reporting without a reconciled ledger, unverified channels, and autonomous consequential actions without approved authority remain deferred or excluded. Platform administration is cross-phase engineering. QBX is a separate product dependency where selected as a provider. This strategy establishes no ship dates or new release approvals.

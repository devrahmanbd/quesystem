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

## Settled facts (Core, refreshed 2026-12-18)

Originally recorded from the 2026-12-07 architecture audit (main
`5e237c34`), refreshed against main `3632684f` (beta v1 deployed and live
in production 2026-12-17, migration ledger 204, email proven, non-email
channels OFF for beta v2, Google sign-in disabled). These are the facts the phase
taxonomy is built on; a document that contradicts one of them is wrong,
not a competing view. Open owner decisions are listed in [MVP.md](MVP.md)
and are not settled here.

- **Roles:** the functional business roles are owner, scoped manager, and staff. The scoped Manager (membership, schedule/directory, operator admission, lifecycle mutation, invitations) is implemented, acceptance-proven, and live in production (beta v1). `super_admin` is the platform operator role, AAL2-gated at the function layer and at the DB layer for direct PostgREST access (PR #63, deployed). Content-only roles (`content_editor`, `marketing_manager`) belong to Standard.
- **One company per owner:** `companies.owner_id` is `UNIQUE`. Branches are locations of one company, not separate companies under one owner account. Confirm before changing (open owner decision).
- **Branches:** `locations` are company-scoped records, and location-scoped scheduling (location hours, location-scoped staff availability, location-aware evaluator/admission, public location picker) is implemented and live (`20261215120000`). Residuals: waitlist entries carry no location; no location-change reschedule. Complex multi-branch operations are future (see [Future.md](Future.md)).
- **Resources:** no rooms, equipment, or resource model exists. Whether resources are a Core extension or a later phase is an open owner decision (see the architecture document §3.2).
- **Operator booking creation:** implemented and live (operator admission RPC + workspace form, born confirmed, location stamped, audited blocklist override).
- **Confirmation:** the two-step confirmation loop is Core. SMS *transport* placement — Core per the 2026-11-21 product definition's "SMS-first" wording, Phase 03 Expansion per this taxonomy and the link-based-first decision (2026-11-20) — is an **open owner decision**, preserved not settled. The notification router/adapters are live with email enabled and proven (2026-12-17) and SMS/WhatsApp/Telegram/Discord OFF for beta v1 (beta v2); confirmation ships link-based with no SMS provider.
- **Deposits and card-on-file:** deferred by owner decision (2026-11-25); Stripe is parked and checkout fails closed. Not Core until un-parked with a settlement source.
- **API v1:** retired — 10 stub `src/routes/api/v1/` routes exist and every handler returns HTTP 410; there is no live v1 surface. A future public API needs a new versioned contract. MCP (`apps/mcp-server` + SDK) exists in-tree, unverified and unhosted; its surface/phase is an open owner decision.
- **3-day / Team Timeline / Agenda:** deferred from initial Core (2026-11-25) yet implemented in the workspace calendar; reconciliation is an open owner decision.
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

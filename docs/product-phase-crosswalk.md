# Product phase crosswalk and consistency audit

[PRODUCT-PHASES.md](../PRODUCT-PHASES.md) is authoritative. This audit uses the business workspace preview baseline `13dedc0c`, existing test evidence and the retained planning ledgers. No provider, deployment or live database checks were run for this documentation change.

| Feature | Product phase | Implementation status | Dependencies | Release evidence |
|---|---|---|---|---|
| Public booking, service questions, group capacity and recurrence creation | CORE | Implemented, unverified end to end | Tenant service, availability and serialized admission | `booking.functions.ts`, `u.$slug.book.tsx`, [admission spec](../specs/booking-admission); verify concurrent actual admission and recurrence outcomes |
| Owner Home, staff Home, identity and attention | CORE | Partially implemented | Owner Decision Deck, staff flow, persona authority | Prior owner/staff preview and responsive browser evidence; manager with scoped grants still unverified |
| Calendar Day, Week, Month and staff lanes | CORE | Partially implemented | Company time, scoped bookings and authoritative availability | `workspace-calendar.tsx`, `today-schedule.server.ts`; existing view switching observed, capped list and parallel schedule sources remain |
| 3-day, Team Timeline, standalone Agenda | CORE | Planned | Shared complete range reader, role masking | No release evidence for these as independent views |
| Availability, hours, overrides, time off, buffers and external busy inputs | CORE | Implemented, unverified end to end | Authoritative slots and admission | `availability-authority.server.ts`, scheduling tests; verify capacity and DST on representative fixtures |
| Services, team, locations, staffing and onboarding | CORE | Implemented, unverified end to end | Company-scoped CRUD, role and location assignments | Existing Services, Team, Locations and Onboarding routes; run scoped workflow checks |
| Customer list, account binding and self-service | CORE | Partially implemented | Assigned-booking privacy and customer ownership | `customers.functions.ts`, `customer.functions.ts`, customer account policies; booking-derived list, no complete CRM |
| Booking lifecycle, operator cancellation and customer token actions | CORE | Implemented, unverified end to end | Versioned RPCs, actor and tenant checks | Lifecycle tests and observed read-only drawers; separately verify mutations and token confirm/cancel/reschedule |
| Recovery, released-slot aggregation and waitlist response | CORE | Partially implemented | Real cancellation, available capacity and offer token | `recovery-queue.functions.ts`, `confirm-release.functions.ts`; read-only recovery and drawer observed, verify offer acceptance/expiry without assuming delivery |
| Raw booking privacy and masked operational read | CORE | Partially implemented | Authenticated tenant scope and RLS | Preview owner/staff masking tested; raw-row policy tested in isolated PostgreSQL, deployment not demonstrated |
| Payment accounts, coupons, wallet, subscription and payout records | CORE business operations | Partially implemented | Payment provider configuration, plan and ledger authority | `payments*.functions.ts`; provider setup and records are not evidence of payment success, refunds or settlement |
| Deposits, card-on-file and revenue reporting | CORE business operations | Blocked or unverified | Provider test credentials, currency, ledger and reconciliation | Stripe and Dodo Payments are selected targets. No test keys, verified aggregate or successful end-to-end payment evidence was supplied |
| Booking presence, public pages and tenant posts | STANDARD | Partially implemented | Core booking links, publish authority, public renderer | Tenant landing, page and blog routes exist; verify published, draft and private visibility |
| Pages, versions, reviews, publishing and rollback | STANDARD | Implemented, unverified end to end | Governed page RPCs and independent editor/publisher grants | `governed-page-publishing.functions.ts`, publishing contract tests; provider/runtime release unproven |
| Governed builder and legacy authoring | STANDARD | Partially implemented | Page authority, legacy compatibility and migration | Governed `/dashboard/pages/*` and legacy `/dashboard/builder/*` both exist; one canonical workflow requires data migration proof |
| Posts, taxonomy, themes, menus and branding | STANDARD | Partially implemented or gated | Capability registry, authoring and publish guards | CMS/editor, menu/theme and branding paths surfaced in source; check family-specific release and audit |
| Forms, submissions, leads, media and gallery | STANDARD | Partially implemented or gated | Consent, abuse controls, file isolation and authoring grants | `forms*`, `media.functions.ts`, `gallery.functions.ts`; form inbox is distinct from messaging |
| SEO, feeds, domains and booking embeds | STANDARD | Partially implemented or gated | Verified domain ownership, publish visibility and origin controls | SEO, sitemap/robots/RSS and governed embed paths; do not infer live registrar or publication state |
| Website analytics | STANDARD | Partially implemented | Tenant event scope and coverage | Seven-day recorded page views observed in preview; no inferred revenue, conversion or retention |
| SMS confirmation, reminders, communication intents and channels | EXPANSION | Contracted or gated | Core lifecycle, consent, provider tests and worker enablement | Intent/adapter and orchestration code exist. Legacy delivery disabled. Verify real send, callback, failure and retry per channel |
| Calling and voice | EXPANSION | Contracted or planned | QBX/Twilio/Telnyx integration and authorization | Voice is not core; no verified QUE calling runtime |
| Calendar and external integrations | EXPANSION | Partially implemented | Tenant provider config, OAuth, safe sync and callbacks | Google/external feed functions and callback routes; verify each direction, Microsoft readiness and failure independently |
| Workflow rules, routing forms, webhooks and advanced automation | EXPANSION | Implemented, unverified or gated | Role checks, scoped public projection, durable workers | `workflows.functions.ts` and governed webhook paths; no production execution claim |
| Owner QUE Agent and support automation | EXPANSION | Contracted or gated | Actor scope, tenant context, tool approval and audit | Owner readiness route and separate support loop exist; support tooling does not establish owner booking authority |
| MCP, SDK, external agents and API v1 | EXPANSION | Implemented, unverified or gated | Hosted transport, scopes and authorized tools | `apps/mcp-server` and `packages/que-sdk` exist; no hosted access or deployment claim |
| Security, privacy, release hardening, observability and recovery of infrastructure | Cross-phase engineering | Verification debt remains | Versioned controls, fixtures and isolated environments | Historical gates, [CHECKLIST](../CHECKLIST.md), [ledger](../TODO-REMAINING.md) and [SYSTEM](../SYSTEM.md) |
| Platform administration, commission policy and support governance | Cross-phase engineering | Partially implemented | Explicit platform authority and auditable ops | Platform routes remain distinct from ordinary tenant operations |

## Historical mapping

| Historical identifier | Current classification |
|---|---|
| Roadmap Phase 0 / Step 0 | Cross-phase stabilization and release readiness |
| Former booking-core phase and booking engineering waves | CORE |
| Former SMS-first slice and Channels program | EXPANSION delivery. CORE retains booking lifecycle, waitlist and release records |
| Former Agent/MCP program | EXPANSION |
| Former Attachments | STANDARD for site/content/embeds. EXPANSION for connected automation. CORE for essential booking operations |
| Expanded MVP A–L, steps 1–200 and U-series UX | STANDARD, with shared security and platform work cross-phase |
| Historical 12-phase program, E0–E4 and RG milestones | Retain identifiers. Booking/availability/lifecycle → CORE. Publishing/embeds → STANDARD. Communications/developer tools → EXPANSION. Tenant protection, QA, disaster recovery, platform and marketing verification → cross-phase |
| TODO historical workstreams and completed waves | Preserve completion as recorded. Reopen only with new evidence or retain as unverified debt |

The active introductions in [ROADMAP](../ROADMAP.md), [MVP](../MVP.md), [Future](../Future.md) and the TODO files supersede prior sequence language. Historical text stays in place with original identifiers and local anchors where possible.

## Unresolved conflicts and change report

- **Preserved:** historical implementation detail, checked and unchecked work, archived assumptions, technical invariants, and runtime behavior. External environments and application files were outside this change.
- **Reclassified:** CMS authoring and business presence now belong to STANDARD. SMS, calls, communications, Agent, MCP and advanced automation now belong to EXPANSION. Core confirmation remains available through authorized lifecycle operations.
- **Superseded:** earlier product phase numbering, SMS-first as an MVP gate, and “Expanded MVP” as present launch scope. Historical figures and dates remain dated evidence.
- **Still blocked or unverified:** release approval, historical stabilization and rotation obligations until reverified, complete launch-gate coverage, present deployed policy state, canonical builder migration and publication proof, provider credentials and delivery, and owner Agent execution. Preview evidence is not production certification.

## Documentation validation

- Tracked Markdown scan found legacy product phase labels in explicitly marked historical records. Third-party skill roadmaps retain their own numbering.
- The relative-path scan across 5,117 tracked Markdown files found 901 pre-existing unresolved references and no new unresolved paths. Existing link debt was left outside this phase migration. Root-relative app routes, external URLs and anchors were outside the automated scan. New phase links use direct repository-relative file paths.
- The branch diff contains Markdown only. No application, database, permissions or deployment changes were made.

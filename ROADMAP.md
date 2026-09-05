# QUE Canonical Product and Delivery Roadmap

**Status:** Canonical planning and rebuild-governance document. It is not a delivery ledger, release approval, or production-readiness claim.

**Updated:** 2026-08-27

**Scope:** QUE is a multi-tenant booking-operations workspace and public booking platform operated by QUBICKLE. This roadmap governs the product rebuild: authenticated workspace capability, public booking, RBAC, communications, content operations, embeds, developer surfaces, tenant hosting, and public-web discovery. It supersedes the sequencing role of QUEsystem2 `PLAN.md`, the previous QUEsystem2 roadmap, and the legacy QUE `roadmap.md` / `roadmap-*.md` corpus; those documents remain historical planning inputs, not delivery evidence.

> **Evidence rule.** A roadmap item is not delivered because it is named here, appears in legacy source, or has an unchecked historical box. It becomes eligible for a customer claim only after a current source surface, authorization decision, tenant boundary, failure model, accessibility behavior, and the required automated or recorded evidence are present.[1] [2]

## 1. Reconciliation with the eight analyzed legacy roadmaps

All eight reachable legacy `roadmap.md` and `roadmap-*.md` files were analyzed in [`docs/legacy-roadmap-complete-analysis-2026-08-24.md`][1]. Their corpus is planning language rather than delivery evidence: every captured checkbox was unchecked, and reachable file-specific history showed no substantive evolution after the shared introduction commit. The legacy records are therefore **principle inputs**, not a feature checklist.

| Legacy roadmap emphasis                            | Safe carry-forward decision for QUE                                                                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `roadmap-phase1-core.md` and `roadmap-core.md`     | Keep authorization, tenant isolation, rate limiting, capacity checks, typed contracts, and deterministic lifecycle boundaries ahead of UI expansion.             |
| `roadmap-phase5-global.md` and `roadmap-stable.md` | Prefer honest degradation, operational observability, resilience, rollback, backup/restore, and recovery evidence over a dense control panel.                    |
| `roadmap-compliance.md`                            | Treat timelines, reminders, follow-ups, and any personal or operational information as governed data with redaction, retention, purpose, and role boundaries.    |
| `roadmap.md`                                       | Use staged delivery and compose verified foundations; avoid parallel speculative features and legacy implementation assumptions.                                 |
| `roadmap-seo.md` and `roadmap-seo-master.md`       | Keep public discovery, metadata, performance, and content quality separate from authenticated booking operations. Public SEO must not drive private-data claims. |

The legacy corpus remains useful for architectural ordering, reliability requirements, and non-functional acceptance criteria. It does **not** establish that a legacy controller, route, role, API, integration, compliance statement, or search page exists safely in the current TanStack/Supabase system.[1]

## 2. Operating principles that govern every track

| Principle                                  | Required decision before a feature is exposed                                                                                                                                                               |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tenant authority first**                 | Identify the company scope, authoritative resource, caller role, and cross-tenant denial behavior. Generic membership is never assumed to be management authority.                                          |
| **One authoritative write boundary**       | Slot availability, lifecycle transitions, external side effects, and capacity checks must converge on a serialized server/database admission path. A UI pre-check is advisory only.                         |
| **Minimum necessary data**                 | Aggregate and redact operational read models. Do not expose customer identity, raw contact routes, provider errors, webhook secrets, task free text, event bodies, or tokens without a named governed need. |
| **Honest degradation**                     | A missing or failed source is unavailable or partial, never silently shown as zero, current, delivered, or complete.                                                                                        |
| **Progressive public claims**              | Documentation, marketing, navigation, and API references may describe only released, supported behavior. Future capabilities are labelled planned or omitted until their release gates pass.                |
| **Evidence before expansion**              | New forms, embeds, domains, manager actions, APIs, or automation require unit, integration, isolation, abuse, accessibility, and recovery evidence appropriate to their risk.                               |
| **Accessibility and responsive integrity** | All new controls require keyboard operation, visible focus, meaningful error text, 44px touch targets, reduced-motion support, and representative viewport validation.                                      |

## 3. Product boundary: the MVP before expansion

> **MVP promise (expanded 2026-09-04, owner decision):** An authorized business owner can configure a bookable operation, publish a tenant-safe booking journey, and run the resulting work from one clear responsive workspace — and can now also build and manage their public site from that workspace with WordPress-class tooling: visual page building, page and post management, and extended SEO. A customer can only see and manage the booking scope explicitly granted to them.

The MVP now includes a governed content platform (owner decision 2026-09-04, sequenced in `TODO.md`): WordPress-class page management, an Elementor-class visual page builder over a closed typed block registry, a Classic-Editor-class post experience, a Rank Math/Yoast-class SEO suite, a media library, navigation menus, and public-site themes. These content capabilities follow the same authority, abuse, accessibility, and evidence rules as booking operations and must not weaken tenant isolation or bypass publication gates. A general-purpose public API platform, SDK/MCP developer platform, standalone custom-form embed, and autonomous calling remain post-MVP expansion tracks. They must not compete with, obscure, or be claimed ahead of the booking-operation and content-operation loops.

| MVP job | Owner or staff outcome | Customer outcome | Required authority boundary |
| --- | --- | --- | --- |
| Establish workspace | The correct owner, membership, and workspace context are resolved or a factual recovery state is shown. | None. | Workspace membership and ownership are server/database-authoritative. |
| Configure supply | Authorized operators manage services, staff, locations, availability, and booking policy. | Only valid supply can become visible publicly. | Tenant scope, capabilities, assignment rules, and shared availability policy. |
| Admit booking | The business sees truthful booking and calendar operations. | The customer can reserve only a currently admissible slot. | Serialized server/database admission and lifecycle write boundary. |
| Run the day | Today, bookings, calendar, and permitted next action are understandable at desktop and mobile widths. | Customer data and booking management remain limited to their own scope. | Capability decision plus customer token/account boundary. |
| Communicate honestly | The business sees factual planned, queued, sent, failed, or unknown communication state. | A customer receives only consented, relevant, policy-governed messages. | Consent, purpose, quota, idempotency, provider result, and audit. |

### 3.1 Dashboard information architecture

The dashboard must expose **usable capability**, not a menu of planned modules or dormant routes. There is one canonical responsive workspace shell; nested feature routes render content inside it and never own a duplicate sidebar or top bar.

| Area | First visible capability | Later gated capability | User job |
| --- | --- | --- | --- |
| **Today** | Today, bookings, calendar, customer-safe booking details. | Manager queues, operational brief, automation review. | Run today’s work. |
| **Configure** | Services, staff, locations, availability, booking policy. | Advanced policy rules, external calendar write-back, payments. | Make the business bookable. |
| **Grow** | Pages, posts, media, navigation menus, page builder, and SEO tools once the TODO.md Phases A–C content foundations pass their gates. | Newsletter campaigns, standalone form embeds. | Publish and capture demand. |
| **Build** | Booking embed maintenance; no generic developer surface in MVP. | API keys, webhooks, integrations, SDK/MCP. | Extend QUE safely. |
| **Workspace** | Profile, team, security, and billing only where authority is verified. | SSO/SCIM, custom domains, compliance controls. | Manage the organization. |

An unready capability is absent, read-only, or clearly marked unavailable to an authorized administrator with its prerequisite. It must never resemble a broken active feature.

### 3.2 RBAC target model — design target, not a current delivery claim

The present implementation must be audited against this model rather than assumed to match it. Stable capabilities—not visibility or route names—decide sensitive actions on the server.

| Role | Scope | Intended capability family | Explicit exclusion by default |
| --- | --- | --- | --- |
| `platform_super_admin` | Platform | Platform safety and governed support/DR reads. | Tenant business changes outside a separate audited support procedure. |
| `workspace_owner` | One workspace | Ownership, billing, roles, publication, integrations, high-risk policy. | Cross-workspace access and bypassing audit/consent. |
| `workspace_admin` | One workspace | Approved operational configuration and membership management. | Ownership transfer, billing, unrestricted security changes. |
| `booking_manager` | One workspace | Authorized booking operations after lifecycle gates pass. | Publication, credentials, role changes, bulk communications. |
| `staff` | One workspace | Assigned calendar/work and limited operational updates. | Workspace export, billing, credentials, role management. |
| `content_editor` | One workspace | Draft content and submit for review. | Publish, inject code, view booking/customer operations. |
| `marketing_manager` | One workspace | Approved form/newsletter draft and segment work. | Booking actions, provider credentials, unrestricted send. |
| `developer` | One workspace | Scoped API/webhook configuration after developer-platform gates. | Broad customer data, secrets, human-role changes. |
| `customer` | Public/customer identity | Only their own booking/token-protected actions. | Workspace dashboard and other customer data. |

The implementation target is a versioned capability registry such as `booking.read`, `booking.cancel`, `content.draft`, `content.publish`, `form.publish`, `communication.send`, `integration.manage`, and `api_key.manage`. Each sensitive route and server function must map to a named capability, tenant scope, allow case, deny case, and audit requirement.

## 4. Current verified delivery ledger

This ledger separates locally evidenced work from unverified source preparation. It does not describe production deployment status.

| Area                                                         | Current state                          | Evidence boundary                                                                                                                                                                                                                                  |
| ------------------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capability governance and dashboard exposure                 | **Locally evidenced**                  | Typed discovery/permission governance and P0 booking workbench records are maintained in current source and the advanced-booking blueprint.[2]                                                                                                     |
| P1 booking operations summary                                | **Locally evidenced**                  | Owner-level aggregate lifecycle, reminder, and follow-up visibility has bounded reads, redaction, role denial, responsive fixture coverage, and disposable local RLS evidence.[2]                                                                  |
| P2 manager actions                                           | **Not started**                        | The persisted role model has no manager/admin role. Customer token cancellation/reschedule flows must not be wrapped as manager actions. A role-schema and audited action contract are prerequisites.[2]                                           |
| P3 authoritative availability                                | **Source prepared; release gate open** | Shared public/API slot evaluation and serialized admission recheck are prepared with a local-only SQL suite. The migration and suite remain unexecuted because the disposable PostgreSQL test environment could not be retained in the sandbox.[2] |
| Standalone custom booking form embed                         | **Blocked**                            | A publication/version/origin/abuse/delivery/kill-switch contract and isolation evidence are still required. The current booking embed does not imply general form embedding is ready.[1]                                                           |
| CMS, pages, posts, newsletter, and public content operations | **Pages: locally evidenced (Phase D, 2026-09-04); posts/CMS: source-visible**  | Dashboard and source modules exist, but typed publication authority, consent, abuse controls, end-to-end evidence, and production release status are not established. They must not imply a complete headless-CMS or automation capability.          |
| Production deployment                                        | **Not assessed by this roadmap**       | Local work is not a production release. Publishing and deployment remain a user-controlled operation after an applicable release gate.                                                                                                             |

### 4.1 Current source inventory — implementation is not a release claim

The following source-visible surfaces were found in the current repository. Their presence corrects neither product quality nor authority gaps. Each remains **unverified for customer release** until its owning track passes the applicable gate in this roadmap.

| Capability family | Current source signal | What is not established by the source inventory |
| --- | --- | --- |
| CMS, posts, documents, and content history | `/dashboard/cms` has editing, publishing, history, audit, media, SEO, and regeneration UI. | Tenant/RBAC matrix, safe publishing authority, moderation, media abuse controls, end-to-end browser evidence, and production release status. |
| Pages, permalinks, typed page builder, and SEO | `/dashboard/pages` has typed block editing, draft/publish/schedule/history flows, media and SEO controls. | Public permalink/redirect authority, preview isolation, render-version rollback, XSS/content-safety proof, and reliable dashboard discoverability. |
| Forms | `/dashboard/forms` has a form list and builder/editor. | Public publication identity, allowed-origin model, consent, anti-spam, quota, delivery evidence, revoke/unpublish, and standalone embedding. |
| Newsletter | `/dashboard/newsletter` has subscriber operations and a basic signup example. | Campaign delivery, consent source, unsubscribe/suppression, segment authority, rate controls, provider truth, retention, and audit. |
| Booking embed | `/dashboard/embed` generates booking embed modes and preview. | A general-purpose form-embed contract; the booking embed must still meet origin/version/revocation and abuse gates. |
| Dashboard content launchpad | `/dashboard/content` exposes posts, pages, newsletter, forms, and booking embed destinations through permissions. | A coherent information architecture, role-correct navigation, feature readiness, and an absence of duplicate/legacy shells. |
| Communications and integrations | Server modules and planned routes exist for reminders, SMS, telephony, and follow-up orchestration. | Permissioned operator controls, consent, provider credential handling, outbound quotas, idempotency, delivery truth, compensation, and human-review boundaries. |

## 5. Product tracks and authority dependencies

### Track A — Platform foundations and governance

This track keeps the tenant system trustworthy while product surface grows. It is the dependency for every authenticated capability.

| Priority | Outcome                                                                            | Required completion evidence                                                                                         |
| -------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A1       | Maintain route/capability/permission parity and explicitly document any exception. | Static parity contracts, route denial tests, and a current authorization map.                                        |
| A2       | Harden public and authenticated abuse boundaries.                                  | Tenant/IP/key limits, denial behavior, non-production abuse tests, and safe rate-limit responses.                    |
| A3       | Establish operational audit and recovery rules for sensitive writes.               | Actor, reason, idempotency, before/after state, compensation result, retention owner, and rollback/runbook evidence. |
| A4       | Make backup, restore, migration, feature-flag, and release practice testable.      | Disposable restore drill, migration rehearsal, controlled rollback, and documented release decision.                 |

### Track B — Booking operations and management

Booking capability is staged to preserve the distinction between visibility, controlled lifecycle change, and schedule authority.

| Stage | Scope                                                                                                           | Status and guardrail                                                                                                                                               |
| ----- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P0    | Booking workbench with factual queue signals, status filters, existing lifecycle actions, and contextual links. | Locally implemented. It must retain tenant scope and existing lifecycle-write boundaries.[2]                                                                       |
| P1    | Read-only redacted lifecycle, reminder, and follow-up operations visibility.                                    | Locally evidenced. Authorization is owner-level because no manager/admin `app_role` exists today.[2]                                                               |
| P2    | Audited manager cancellation, reschedule, and selected task control.                                            | Blocked until role-schema authority, dedicated server functions, idempotency, audit records, notification/calendar compensation, and seeded action evidence exist. |
| P3    | Authoritative availability and policy outcome.                                                                  | Source prepared, not release-complete. Do not ship a policy editor until the database migration and local schedule-authority suite pass.[2]                        |

### Track C — Public booking, domains, embeds, and integrations

Public surfaces carry the highest abuse and expectation risk because they can be invoked outside authenticated workspace controls.

| Priority | Outcome                                            | Minimum release gate                                                                                                                                                                                      |
| -------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1       | Public booking reliability and capacity integrity. | Canonical service/staff/time-zone policy, shared admission rule, race tests, customer-safe errors, and notifications that do not misstate delivery.                                                       |
| C2       | Custom domains and tenant resolution.              | Ownership verification, connection lifecycle, route authority decision, secure fallback, DNS instructions, and rollback/unlink behavior.                                                                  |
| C3       | Booking embed maintenance.                         | Origin policy, versioned snippet, tenant quota, anonymous abuse limits, accessible fallback, and revoke/kill-switch behavior.                                                                             |
| C4       | Standalone custom-form embed closed beta.          | Publication identity, immutable schema version, allowed origins, opaque identifiers, rate limits, spam controls, delivery model, redacted event log, unpublish control, and seeded isolation/abuse proof. |
| C5       | API, webhooks, and future MCP/SDK claims.          | Versioned contract, scoped/revocable keys, idempotency, signature/verification model, retry/dead-letter policy, audit log, truthful documentation, and tenant/abuse tests.                                |

### Track D — Content operations and hosted CMS

QUE’s public site and tenant content systems must use typed content models and governed publication, rather than free-form execution or marketing claims derived from hidden backend code.

| Priority | Outcome                                     | Minimum release gate                                                                                                                                                        |
| -------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1       | Pages, posts, navigation, and SEO metadata. | Draft/published lifecycle, owner authority, preview distinction, slug/redirect policy, canonical metadata, accessible output, and safe revision history.                    |
| D2       | Newsletter and subscriber operations.       | Explicit consent source, unsubscribe/suppression, segmentation boundary, delivery/error truthfulness, retention policy, and audit trail.                                    |
| D3       | Typed page-builder blocks.                  | Closed block registry, schema validation, server-enforced plan gates, versioned rendering, preview isolation, and no arbitrary HTML/JS execution.                           |
| D4       | AI-assisted composition.                    | AI can only create validated block JSON, all writes require review/diff, version recovery exists, and no runtime code generation or raw secret/context exposure is allowed. |

### Track E — Public web, SEO, accessibility, and trust

SEO remains a public-web workstream. It must not expose private booking information or manufacture demand signals.

| Priority | Outcome                                      | Minimum release gate                                                                                                                                    |
| -------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1       | Canonical technical SEO.                     | Accurate title/description/OG/canonical metadata, robots and sitemap ownership, structured data validation, social preview review, and redirect policy. |
| E2       | Accessible, performant public routes.        | Representative keyboard/screen-reader checks, WCAG contrast evidence, responsive review, image/performance budget, and no misleading placeholders.      |
| E3       | High-quality editorial and solution content. | Named audience/intent, factual claims, editorial ownership, non-duplicative content, and no fabricated testimonials, ratings, reviews, or case studies. |

### Track F — Communications, confirmation, and human-assisted operations

Communication is an external side effect, not a dashboard button. SMS, email, and call workflows must never claim a booking was confirmed, declined, rescheduled, or contacted until the authoritative booking transition and provider outcome are both recorded.

| Priority | Outcome | Minimum release gate |
| --- | --- | --- |
| F1 | Transactional email and SMS for booking lifecycle events. | Named purpose and consent/legal basis, template/version ownership, queue/idempotency key, provider response storage, delivery/unknown/failed UI, rate and recipient limits, unsubscribe where applicable, and audited retry/compensation. |
| F2 | Customer confirmation, decline, and reschedule flows. | One server-authoritative lifecycle transition, signed/token-scoped customer authority, replay expiry, time-zone-safe availability recheck, idempotency, calendar compensation, and customer-safe error states. |
| F3 | Internal calling and QBX-assisted operation. | Explicit human initiator, approved recipient and purpose, per-workspace outbound policy, provider credential isolation, recording/retention decision, transcription/redaction model, rate/quota controls, audit trail, emergency stop, and clear non-autonomous default. |
| F4 | Governed AI assistance. | A bounded tool allowlist, reviewed intent/action preview, no direct credential or unrestricted database access, approval for sensitive transitions/outbound contact, trace/audit retention, tenant isolation, and offline abuse/denial tests. |

### Track G — Developer platform, API, SDK, and MCP

Developer access begins only after the same resource and action model used by the dashboard is reliable. MCP and SDK capability are product integrations, not a shortcut around tenancy or human approval.

| Priority | Outcome | Minimum release gate |
| --- | --- | --- |
| G1 | Scoped API-key and service-account model. | Capability-scoped, hashed/revocable keys; creation/download/revocation audit; no client exposure; tenant scope; quotas; expiry; and denial evidence. |
| G2 | Versioned public API. | OpenAPI/typed contract, pagination/filtering limits, idempotency semantics, error taxonomy, resource ownership checks, rate limits, abuse tests, deprecation policy, and redacted logs. |
| G3 | Tenant webhooks. | Event taxonomy, signed payloads, endpoint verification, retry/backoff/dead-letter policy, delivery log with redaction, replay control, disable/kill switch, and subscription authority. |
| G4 | SDK and MCP. | Thin wrappers over G2/G3 only; capability and tenant context passed explicitly; tool risk classification; confirm-before-side-effect behavior; audit trace; documentation that omits unsupported automation claims. |

## 6. Shared release gates

Every scoped capability inherits the following gate template, with stricter evidence for public, financial, privacy-sensitive, or external-side-effect features.

1. **Contract:** Define source of truth, allowed transitions, inputs, outputs, idempotency, versioning, and safe client errors.
2. **Authority:** Define company scope, user role/permission, resource ownership, route discovery rule, and explicit denial cases.
3. **Data safety:** Select minimum fields, redact operational and personal data, define retention and audit needs, and protect secrets.
4. **Abuse and resilience:** Define limits, quotas, replay behavior, timeout/partial semantics, retries, compensation, monitoring, and a kill/rollback path.
5. **UX and accessibility:** Implement loading, empty, partial, denied, and error states; test keyboard, focus, touch target, motion, and representative mobile/desktop paths.
6. **Evidence:** Execute unit/integration/isolation tests on a disposable environment, record limitations, verify documentation/claims, and obtain the designated release decision.

## 7. Rebuild sequence and delivery phases

The rebuild is intentionally sequential. A later phase cannot use a route, role, UI card, or backend fragment as proof that an earlier authority or safety gate is complete.

| Phase | Product outcome | Scope to build or repair | Exit evidence — all required |
| --- | --- | --- | --- |
| **0 — Stabilize the baseline** | A known, reviewable rebuild starting point. | Freeze unsupported claims; inventory routes/functions/schema; remove duplicate dashboard shell ownership; classify every existing module as verified, source-only, blocked, or retired. | Clean baseline commit; current route/function/schema inventory; no inactive feature labeled available; regression and release gate baseline. |
| **1 — Authority and RBAC** | Every dashboard action has a real authority decision. | Implement role-schema migration, workspace membership lifecycle, versioned capability registry, route/server-function enforcement, audit hooks, and deny-by-default discovery. | Owner/admin/manager/staff/editor/marketing/developer/customer allow-and-deny matrix; cross-tenant, direct-route, direct-mutation, stale-role, and support-boundary tests. |
| **2 — Booking core** | An owner can operate a trustworthy bookable business. | Repair workspace resolution; services, staff, locations, availability, booking policy, authoritative slot admission, customer booking and customer self-service. | Disposable migration rehearsal; time-zone/DST/concurrency/capacity evidence; booking lifecycle tests; owner/staff/customer browser journeys; truthful degraded state behavior. |
| **3 — One usable operations workspace** | Operators can run the day without dashboard clutter or duplicate chrome. | Canonical responsive shell; Today, calendar, bookings, customer-safe details, service/location/team configuration, search/filter states, role-aware empty/denied/error states. | Populated and empty fixture review; keyboard/screen-reader/touch checks; 375/768/1024/1440 desktop-mobile browser evidence; no nested sidebar/topbar; data authority unchanged. |
| **4 — Controlled lifecycle operations** | Authorized operators can take only approved booking actions. | Manager action contracts for cancellation/reschedule/selected task controls, calendar and notification compensation, immutable audit records, read-only operational signals. | Role-specific mutation and denial tests; idempotency/replay proof; provider-failure/partial/compensation states; audit and retention verification. |
| **5 — Content and demand operations** | Owners can safely publish tenant content and capture consented demand. | Unify CMS, pages, posts, permalinks, navigation, typed blocks, forms, subscribers, and newsletter operations into one Growth area with draft/review/publish lifecycle. | Content-editor/marketing-manager/owner matrix; typed block/XSS checks; preview versus published separation; slug/redirect/canonical metadata tests; form anti-spam and newsletter consent/suppression evidence. |
| **6 — Embed and public distribution** | A tenant can distribute a safe booking experience. | Formalize booking embeds; add custom-form embedding only after contract and gates; public-domain lifecycle only after authority review. | Origin/version/tenant-isolation/quota/revocation proof; accessible fallback; public abuse tests; DNS/domain ownership and rollback evidence where applicable. |
| **7 — Communications and QBX assistance** | Confirm, decline, and reschedule workflows are governed and truthful. | Transactional email/SMS; customer action links; internal call initiation; later QBX and reviewed AI assistance. | Consent, action authority, provider delivery truth, outbound limits, replay/idempotency, audit, retention, opt-out, failure/compensation, human approval, and kill-switch evidence. |
| **8 — Developer platform** | Controlled extensibility without bypassing the product’s authority model. | API keys, API, webhooks, SDK, and MCP in that order. | Scoped/revocable credentials; signed events; quotas; tenant isolation; action confirmation; dead-letter/retry; audit; docs and integration test suite. |
| **9 — Reliability and release practice** | Each released capability is operationally supportable. | Observability, limits, migration/rollback, backup/restore evidence, incident runbooks, accessible release gate, public claim reconciliation. | Named SLI/SLO and alert owner; disposable restore and migration rehearsal; release candidate SHA; full test results; browser evidence; unresolved operational prerequisites recorded. |

### 7.1 First three implementation slices

The next code work must begin with these slices, not a wholesale rewrite or a new temporary application.

1. **Authority slice:** write the RBAC migration and capability registry; wire it into one canonical route/server-function policy boundary; prove owner, staff, customer, and cross-tenant denials.
2. **Booking-supply slice:** complete authoritative availability migration/rehearsal and expose only the service, staff, location, and policy controls whose data authority is proven.
3. **Dashboard-composition slice:** use the canonical workspace shell to place Today, Bookings, Calendar, Services, Team, and Locations in a clean role-aware navigation; test populated, empty, denied, and mobile states before adding Growth or Build areas.

## 8. Change-control rules

Changes to this roadmap must identify the affected track, authority boundary, required evidence, and public-claim impact. A completed checkbox requires links to the current test, migration, runbook, or implementation record; an unchecked legacy item must not be copied into the current repository merely for numerical completeness. New work that bypasses an earlier gate is a roadmap exception and must document why the risk is controlled.

## 9. References

[1]: docs/legacy-roadmap-complete-analysis-2026-08-24.md "Complete Legacy Roadmap Analysis and Current QUE Reconciliation"
[2]: docs/advanced-booking-management-frontend-blueprint-2026-08-24.md "Advanced Booking Management Frontend Blueprint"
[3]: docs/content-operations-and-custom-form-embed-blueprint-2026-08-24.md "Content Operations and Custom Form Embed Blueprint"

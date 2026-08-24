# QUE Capability Exposure Reconciliation

**Prepared:** 2026-08-24
**Scope:** `quesystem2` current working tree and reachable Git history; `devrahmanbd/que` legacy working tree and reachable Git history.
**Method:** Read-only source, route, permission, Git-history, and Markdown-corpus analysis. No production service, customer data, credentials, database, or deployment was accessed or changed.

> **Decision rule.** A planning document is evidence of intent, not proof of delivery. A controller or route file is evidence of an implementation candidate, not proof of a complete or safe customer workflow. Current rendered route code plus its authorization boundary is the threshold used here for a capability to be called **frontend-ready**. This follows the current system constitution’s rule that source code overrides written system claims.[1]

## Executive conclusion

The concern is materially correct, but it needs a more precise diagnosis. QUE has accumulated a substantial set of booking, publishing, integration, and developer capabilities across its system records and source tree. Until the latest dashboard work, many of the strongest tenant-facing surfaces were either omitted from navigation or buried behind inconsistent route families. The current workspace now exposes CMS, Pages, Forms, Booking Embed, and Newsletter under an authorized **Publish** capability group, and developer keys are available to managers from the account menu. That improves the primary gap, but it does **not** finish the product-surface problem.

The remaining issue is no longer simply “backend hidden with no frontend.” It is a combination of four conditions: several real interfaces are still not discoverable; some workflows are present but not complete enough to make a public product claim; some routes lack an explicit longest-prefix dashboard permission entry and therefore must not be promoted; and parts of the public developer portal describe an SDK-like experience that has not been verified as a released developer package.

The legacy codebase confirms that QUE’s broad feature ambition is not new. It contains administrative controllers for booking, content, forms, domains, workflow, billing, customer, staff, and API-adjacent work. However, the reachable legacy repository begins in **July 2024**, not 2019–2022. The requested 2019–2022 system and planning records are therefore **not present in the reachable Git graph** and cannot be treated as analyzed or migrated without an older archive, remote, branch, or commit reference.[2]

## Evidence coverage and limits

The analysis created a read-only Markdown manifest and redacted evidence extraction across both repositories. The current repository manifest represents **198 unique Markdown paths** and the legacy manifest represents **156 unique Markdown paths**. The evidence scanner processed 185 current working-tree documents plus 246 current historical records, and 17 legacy working-tree documents plus 26 legacy historical records. Historical records are intentionally counted separately because the same logical file may appear in multiple reachable revisions.

| Evidence class                                                |                      Current `quesystem2` | Legacy `que` | How it was used                                    |
| ------------------------------------------------------------- | ----------------------------------------: | -----------: | -------------------------------------------------- |
| Reachable Markdown paths                                      |                                       198 |          156 | Corpus inventory and historical planning discovery |
| First-party working-tree records with capability evidence     |                                       185 |           17 | Current/legacy intention and operational context   |
| First-party historical records with capability evidence       |                                       246 |           26 | Deferred, superseded, or removed plans             |
| Current route modules inspected                               | 37 authenticated dashboard/account routes |          N/A | Actual frontend exposure and route ownership       |
| Current visible primary workspace destinations                |                                        18 |          N/A | Discoverability baseline                           |
| Current authenticated routes without a primary workspace link |                                        21 |          N/A | Not automatically defects; classified below        |

The corpus scan was complete for reachable Markdown text, while the human review focused on first-party system, feature, roadmap, dashboard, authorization, and capability records. Dependency documentation, generated material, and repeated historical copies were not treated as product commitments. The analysis also did **not** infer functionality from route names alone; core routes and selected server endpoints were inspected directly.

## Current capability state

### Verified and now discoverable

| Capability                       | Current evidence                                                                                                                                                                                                                                     | User-facing state                                                  | Governance assessment                                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| **CMS and posts**                | `/dashboard/cms` renders content management for blog, documentation, and legal content with markdown editing, SEO, media, revisions, audit data, and regeneration controls.                                                                          | Available through **Publish** for the required manager capability. | Frontend-ready; preserve `cms.manage` authorization.                                                  |
| **Pages / landing-page builder** | `/dashboard/pages` renders page creation, blocks, SEO, media, draft/publish/schedule, and history controls.                                                                                                                                          | Available through **Publish**.                                     | Frontend-ready; preserve `pages.manage`.                                                              |
| **Custom forms**                 | `/dashboard/forms` provides a real builder with form canvas, inspector/settings, quota and submission concepts. `forms.public.functions.ts` accepts tenant-scoped public submissions, applies published-company checks and monthly quota accounting. | Builder is available through **Publish**.                          | Partially frontend-ready: creation is real, but standalone distribution/embedding remains incomplete. |
| **Booking embed**                | `/dashboard/embed` generates inline, popup, floating, iframe, and link booking integrations. Public embed route modules exist.                                                                                                                       | Available through **Publish**.                                     | Frontend-ready as a booking embed; it must not be represented as a general custom-form embed.         |
| **Newsletter**                   | `/dashboard/newsletter` supports subscriber management, export, state actions, and a subscription snippet.                                                                                                                                           | Available through **Publish**.                                     | Frontend-ready within current feature scope; keep `newsletter.manage`.                                |
| **Core booking operations**      | Calendar, bookings, inbox, meetings, services, staff, locations, leads, and integrations are current workspace destinations.                                                                                                                         | Available under **Run today**, **Build**, and **Connect**.         | These are current operational surfaces, not hidden backend-only features.                             |
| **Developer keys**               | `/account/developers` now renders manager-governed list, usage, create, one-time secret display, and revoke controls using existing protected server functions.                                                                                      | Available in the authorized manager account menu.                  | Frontend-ready for key lifecycle only. It is deliberately not a claim of SDK/MCP availability.        |

The current API is more substantial than the dashboard previously communicated. The code contains authenticated `/api/v1` endpoints for availability, bookings, customers, event types, schedules, identity, and webhooks. The representative bookings endpoint enforces scoped API-key authentication, tenant filtering, validation, pagination controls, and fail-closed endpoint rate limiting.[3]

### Present but underexposed, incomplete, or unsafe to promote

| Area                                                                                          | Evidence                                                                                                                                                                                                      | Classification                   | Required next step                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Custom form distribution**                                                                  | The public submission function is consumed by the CMS renderer and persists submissions. It does not establish a complete independent “copy this embed” delivery experience for a form builder user.          | **Incomplete experience**        | Build and test a first-class form delivery model: public identifier, published-state gate, generated snippet, origin policy, preview, submission success/error UX, abuse controls, and inbox linkage. Do not market it as a Tally-style embed until then. |
| **Domains**                                                                                   | `/dashboard/domains` exists, but the current longest-prefix permissions map has no explicit `/dashboard/domains` entry.                                                                                       | **Unsafe to promote**            | Add a deliberate authorization decision and route test before making it a primary navigation item. The route’s existence is not enough to expose DNS/domain operations.                                                                                   |
| **Developer documentation**                                                                   | The public `/developers` route includes API, embed, and webhook guidance. Its code examples mention `@que/sdk`, but code text does not prove a released package, versioned distribution, or support contract. | **Potentially misleading claim** | Audit each guide against packages, endpoint schemas, auth, and deployable examples. Mark SDK/MCP as planned until a published artifact and CI-tested samples exist.                                                                                       |
| **Tenant webhooks**                                                                           | `/api/v1/webhooks` exists, and server webhook modules are present. No tenant-facing webhook management destination appears in the current dashboard route matrix.                                             | **Underexposed or incomplete**   | Verify create/list/retry/delivery-log lifecycle and authorization. If complete, add it under **Connect** with endpoint health and secret-rotation semantics. If not, retain as an API-only internal capability.                                           |
| **Analytics, branding, gallery, payments, coupons, notifications, reviews, security, wallet** | Several route modules exist but are absent from primary workspace navigation. Some are legitimate secondary settings/detail flows rather than missing headline features.                                      | **Discoverability design gap**   | Add contextual entry points from the appropriate home—not every route belongs in the rail. For example: branding/pages from Publish; coupons/payments from Billing; reviews/forms from Inbox/Leads; security from account/workspace settings.             |
| **Advanced booking automation**                                                               | Core scheduling/booking management is visible. Markdown history and legacy source reference workflows, but the current dashboard route matrix does not show a tenant workflow-builder surface.                | **Not proven frontend-ready**    | Define the exact scope first: routing rules, round robin, buffers, approvals, reminders, follow-ups, and escalation each require their own permissions, audit behavior, limits, and user interface.                                                       |

## Why the legacy system must not be copied forward wholesale

The legacy application’s source inventory includes broad administrative controllers such as `Appointment`, `Blog`, `Form`, `Domain`, `Events`, `Pages`, `Workflow`, `Payment`, `Payouts`, `Reports`, `Services`, `Staff`, and `Users`, alongside an older `admin/api.php` view. That establishes that the legacy product explored a wide control-plane scope. It does **not** establish that every screen has the current system’s tenant isolation, role model, API-key scopes, rate limits, traceability, or responsive accessibility requirements.[2]

The correct migration lesson is therefore architectural rather than visual: retain the user’s clear mental model—manage bookings, publish a presence, capture demand, connect systems, administer workspace—but reimplement it behind current authorization and lifecycle contracts. A legacy controller should be treated as a **migration candidate**, not a feature flag or direct template.

> The legacy history boundary is decisive: the accessible `devrahmanbd/que` graph starts on 2024-07-10 and ends on 2026-06-22. No 2019–2022 commit, branch, tag, or Markdown plan was reachable in this clone. An archived Git remote, bundle, backup, or exact historical revision is required for that period to be included.

## Recommended information architecture

The dashboard should communicate product capability through four durable jobs rather than a flat inventory of every route. This keeps the primary rail focused while making the full system discoverable through task-adjacent launchpads.

| User job      | Primary destination                | Existing capabilities to place there                                    | Honest boundary                                                                                          |
| ------------- | ---------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Run today** | Daily operations                   | Today, Calendar, Bookings, Inbox, Meetings                              | Do not dilute with publishing/setup features.                                                            |
| **Build**     | Booking offer and delivery         | Services, Team, Locations, availability, booking questions              | Expand advanced booking only after an explicit workflow specification exists.                            |
| **Publish**   | Demand and web presence            | CMS, Pages, Forms, Newsletter, Booking Embed, brand assets              | Label general forms accurately; separate custom-form delivery from booking embed.                        |
| **Connect**   | External systems and control plane | Integrations, verified domains, API keys, webhooks                      | Domains and webhooks require authorization/UX verification before prominent placement.                   |
| **Workspace** | Secondary management               | Billing, security, account, notifications, reviews, support, plan/quota | Surface through an account/settings hub and contextual links rather than permanently expanding the rail. |

## Prioritized remediation plan

### P0 — Establish a truthful capability registry

Create one typed product-capability registry that records route, owning role/permission, lifecycle state, navigation home, public claim status, and acceptance test. This must feed the sidebar, account menu, developer portal, documentation, and release audit. The most important early correction is to add and test the dashboard-domain authorization decision before the UI makes domain management more prominent.

### P1 — Finish the publish-and-connect launchpads

Create a **Publish overview** that links CMS, Pages, Forms, Newsletter, and Booking Embed with their actual state and next action; no fake counts or invented analytics. Create a **Connect overview** only after domains and tenant webhooks pass authorization review. Keep developer keys in the manager account menu, but add an honest path from the public developer documentation to authenticated key creation and endpoint documentation.

### P1 — Make the developer offer honest and usable

Treat the v1 API as a real product surface only once each endpoint has versioned documentation, an authentication example, scope table, stable error contract, rate-limit description, and tested curl examples. Remove or label `@que/sdk` and MCP language as planned unless a package, release process, and integration tests exist. Add a developer navigation entry only after this audit, not before.

### P2 — Build standalone custom-form delivery

The form builder should receive its own public lifecycle rather than borrowing the page builder’s renderer implicitly. The delivery feature needs publish/unpublish, generated script and iframe snippets, preview, public schema validation, spam/rate-limit policy, origins, confirmation behavior, submission storage/retention, and a clear handoff into Inbox or Leads. Until that work exists, call it a **page form builder**, not a general embeddable-form platform.

### P2 — Specify advanced booking as a governed product, not a route collection

Write one advanced-booking specification before adding UI: routing conditions, availability composition, round-robin behavior, buffers, lead time, rescheduling/cancellation rules, approvals, reminders, payments, capacity, audit logs, and role permissions. Then expose it incrementally under **Build** and **Run today**, with feature flags and contract tests. This avoids turning a collection of server helpers into unsupported customer-facing promises.

### P3 — Migrate legacy value selectively

Use the legacy administrative map as a backlog seed. For each candidate—workflow, payments, reports, gallery, referrals, POS, multi-language—write an explicit current-system decision: **adopt**, **replace**, **defer**, or **retire**. No controller/view should be ported without a current data model, RLS/authorization review, rate-limit/threat-model review where public, and responsive accessibility acceptance criteria.

## Concrete next batch

The next implementation batch should be deliberately small and security-first:

1. Add an explicit `/dashboard/domains` authorization mapping, route test, and manager-only Connect entry **only if** its server functions use the same verified company-access boundary as the other dashboard routes.
2. Add a manager-only developer navigation bridge from the public developer guide to the existing API-key screen, and replace every unverified SDK/MCP claim with a precise API-v1 statement.
3. Add a Publish overview page that links the existing CMS, Pages, Forms, Newsletter, and Booking Embed experiences without duplicating their data or creating dashboard-card clutter.
4. Write a standalone custom-form embed specification and test plan. Implement it in a later batch only after public submission threat controls and ownership are explicit.
5. Request the actual 2019–2022 repository source (Git bundle, archive, private remote, or commit/tag identifiers) before claiming that earlier system or its plans have been included in the migration analysis.

## References

[1]: https://github.com/devrahmanbd/quesystem2/blob/main/SYSTEM.md "QUE current system constitution (source code prevails over written system claims)"
[2]: https://github.com/devrahmanbd/que "Legacy QUE repository examined as a migration reference"
[3]: https://github.com/devrahmanbd/quesystem2/blob/main/src/routes/api/v1/bookings.ts "Representative current scoped and rate-limited API v1 booking endpoint"

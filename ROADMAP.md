# QUE Canonical Product and Delivery Roadmap

**Status:** Canonical planning and governance document. It is not a delivery ledger.

**Updated:** 2026-08-25

**Scope:** QUE is a multi-tenant booking workspace and public booking platform operated by QUBICKLE. This roadmap governs authenticated workspace capability, public booking, integrations, content operations, tenant hosting, and public-web discovery. It supersedes the high-level sequencing role of `PLAN.md`; `PLAN.md` remains historical architecture context.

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

## 3. Current verified delivery ledger

This ledger separates locally evidenced work from unverified source preparation. It does not describe production deployment status.

| Area                                                         | Current state                          | Evidence boundary                                                                                                                                                                                                                                  |
| ------------------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capability governance and dashboard exposure                 | **Locally evidenced**                  | Typed discovery/permission governance and P0 booking workbench records are maintained in current source and the advanced-booking blueprint.[2]                                                                                                     |
| P1 booking operations summary                                | **Locally evidenced**                  | Owner-level aggregate lifecycle, reminder, and follow-up visibility has bounded reads, redaction, role denial, responsive fixture coverage, and disposable local RLS evidence.[2]                                                                  |
| P2 manager actions                                           | **Not started**                        | The persisted role model has no manager/admin role. Customer token cancellation/reschedule flows must not be wrapped as manager actions. A role-schema and audited action contract are prerequisites.[2]                                           |
| P3 authoritative availability                                | **Source prepared; release gate open** | Shared public/API slot evaluation and serialized admission recheck are prepared with a local-only SQL suite. The migration and suite remain unexecuted because the disposable PostgreSQL test environment could not be retained in the sandbox.[2] |
| Standalone custom booking form embed                         | **Blocked**                            | A publication/version/origin/abuse/delivery/kill-switch contract and isolation evidence are still required. The current booking embed does not imply general form embedding is ready.[1]                                                           |
| CMS, pages, posts, newsletter, and public content operations | **Planned under separate governance**  | These must use typed, permissioned publication contracts and must not imply unavailable headless-CMS or automation capability.                                                                                                                     |
| Production deployment                                        | **Not assessed by this roadmap**       | Local work is not a production release. Publishing and deployment remain a user-controlled operation after an applicable release gate.                                                                                                             |

## 4. Delivery tracks and order of work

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

## 5. Shared release gates

Every scoped capability inherits the following gate template, with stricter evidence for public, financial, privacy-sensitive, or external-side-effect features.

1. **Contract:** Define source of truth, allowed transitions, inputs, outputs, idempotency, versioning, and safe client errors.
2. **Authority:** Define company scope, user role/permission, resource ownership, route discovery rule, and explicit denial cases.
3. **Data safety:** Select minimum fields, redact operational and personal data, define retention and audit needs, and protect secrets.
4. **Abuse and resilience:** Define limits, quotas, replay behavior, timeout/partial semantics, retries, compensation, monitoring, and a kill/rollback path.
5. **UX and accessibility:** Implement loading, empty, partial, denied, and error states; test keyboard, focus, touch target, motion, and representative mobile/desktop paths.
6. **Evidence:** Execute unit/integration/isolation tests on a disposable environment, record limitations, verify documentation/claims, and obtain the designated release decision.

## 6. Immediate ordered backlog

The following work is the active order. It intentionally does not promote every historical planning item into a near-term commitment.

- [ ] **Close P3’s release gate:** apply and test the authoritative availability migration in an explicitly disposable database; execute timezone/DST, override, busy-block, tenant-isolation, and concurrent-admission evidence before exposing a policy editor.[2]
- [ ] **Create manager authority deliberately:** propose a role-schema migration and permission map, then build P2 only with audited, idempotent manager action contracts and calendar/notification compensation outcomes.[2]
- [ ] **Resolve domains authority:** map `/dashboard/domains` to a governed permission and verify owner/non-owner failure modes before increasing product discovery or public claims.[1]
- [ ] **Advance custom-form embedding through gated design:** write the publication, origin, quota, abuse, delivery, and unpublish contracts before adding a generic snippet UI.[1]
- [ ] **Plan content operations separately:** finalize the typed pages/posts/newsletter publication model, revision path, consent/suppression behavior, and owner authority before building a dashboard surface.[3]
- [ ] **Run a release-evidence review:** reconcile this document, `TODO.md`, capability documentation, public navigation, and customer-facing copy so that no unverified work is described as shipped.

## 7. Change-control rules

Changes to this roadmap must identify the affected track, authority boundary, required evidence, and public-claim impact. A completed checkbox requires links to the current test, migration, runbook, or implementation record; an unchecked legacy item must not be copied into the current repository merely for numerical completeness. New work that bypasses an earlier gate is a roadmap exception and must document why the risk is controlled.

## References

[1]: docs/legacy-roadmap-complete-analysis-2026-08-24.md "Complete Legacy Roadmap Analysis and Current QUE Reconciliation"
[2]: docs/advanced-booking-management-frontend-blueprint-2026-08-24.md "Advanced Booking Management Frontend Blueprint"
[3]: docs/content-operations-and-custom-form-embed-blueprint-2026-08-24.md "Content Operations and Custom Form Embed Blueprint"

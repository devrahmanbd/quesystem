# Complete Legacy Roadmap Analysis and Current QUE Reconciliation

**Status:** Analysis only; no roadmap item is accepted for implementation by this document.
**Prepared:** 2026-08-24
**Scope:** Every reachable `roadmap.md` and `roadmap-*.md` file in the current reachable Git graph of [`devrahmanbd/que`][1], reconciled with QUE’s current capability-governance draft.[2]

> **Decision boundary.** A legacy roadmap is evidence of historical intent, not evidence that a feature was delivered, migrated, secure, tenant-safe, accessible, or ready for a customer-facing claim. Current QUE may adopt an item only after it has an owner, a verified source surface, an authorization decision, a lifecycle state, and the required acceptance evidence.[2]

## Executive conclusion

The reachable legacy roadmap corpus is an ambitious architecture and growth backlog, not a reliable delivery ledger. It contains eight roadmap documents totaling **8,597 lines**. The documents contain **3,344 unchecked checklist items** and **zero checked checklist items**. Seven documents were introduced together in legacy commit `1c51fe2d` on 2026-05-12; `roadmap.md` was introduced in that same commit. No roadmap file has a later file-specific change in the reachable history. This makes it inappropriate to count any listed capability as legacy-delivered solely because it appears in a roadmap.[3]

The productive way to use these records is as a source of **non-functional requirements and dependency ordering**. Their strongest enduring themes are tenancy, authorization, rate/abuse control, test contracts, API versioning, observability, data lifecycle, resilience, accessibility, and gradual release. Their feature lists should not be migrated as a promise list, and their CodeIgniter/PHP paths, controller names, and infrastructure assumptions must not be copied into the current TanStack/Supabase system.[3]

The current capability registry already gives QUE the correct decision mechanism. In particular, it correctly keeps standalone custom-form embedding blocked until a publication contract, origin policy, anonymous abuse controls, delivery UX, and seeded isolation evidence exist. The legacy records reinforce those gates; they do not lower them.[2] [4]

## Method and reachability limits

The analysis used a full clone of the referenced public repository obtained through the existing authenticated repository connection. It did **not** use, save, print, configure, or persist a user-supplied personal access token. Every current roadmap path and every reachable file revision was enumerated with Git history before the roadmap structure and checklist state were extracted.

| Check                                | Result                           | Interpretation                                                                                                               |
| ------------------------------------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Matching paths                       | 8 root-level roadmap files       | All reachable `roadmap.md` and `roadmap-*.md` files are covered.                                                             |
| File-specific change history         | One introduction commit per file | The documents were not subsequently maintained as individual progress records in reachable history.                          |
| Earliest reachable repository commit | 2024-07-10                       | The requested 2019–2022 material is **not present in reachable refs**. This is not proof it never existed.                   |
| Roadmap introduction                 | `1c51fe2d`, 2026-05-12           | The corpus is a late planning snapshot within the reachable repository.                                                      |
| Formal checklist signals             | 3,344 unchecked; 0 checked       | Unchecked items are backlog, not completed behavior. Zero checkmarks does not prove source code never changed independently. |

To include 2019–2022 material, a Git bundle, archive, prior remote, tag, branch, or specific commit reachable from that period is required. A future analysis should add that source as a separately labelled historical corpus; it must not fill the gap with inference.[1]

## Complete roadmap inventory

The counts below use only literal Markdown checklist markers. Documents without checklist syntax may still contain priorities or implementation instructions; their zero value is therefore **not** a completion claim.

| Record                     | Lines | Unchecked | Checked | What it is                                                    | Current interpretation                                                                             |
| -------------------------- | ----: | --------: | ------: | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `roadmap.md`               |   416 |         0 |       0 | Product/design, migration, and staged execution guide         | Useful for design/migration context; not a feature delivery record.                                |
| `roadmap-core.md`          |   857 |       470 |       0 | Core architecture phases 1–2                                  | A foundational backend backlog, not proof of current APIs or controls.                             |
| `roadmap-phase1-core.md`   | 1,612 |       906 |       0 | Expanded/overlapping core foundation plan                     | Retain dependency ideas; do not count duplicate scope twice.                                       |
| `roadmap-stable.md`        | 1,658 |         0 |       0 | Stability phases 3–4 plan                                     | Formal delivery, reliability, release, and test aspirations without checklist completion evidence. |
| `roadmap-compliance.md`    | 1,368 |        19 |       0 | Compliance, accessibility, OWASP, privacy and operations plan | A controls backlog requiring current-law and current-stack review.                                 |
| `roadmap-phase5-global.md` | 1,742 |     1,268 |       0 | Expanded global/compliance phases 5–6 plan                    | Broad duplicate/extension of compliance, scaling, DR, and internationalisation goals.              |
| `roadmap-seo-master.md`    |   533 |       400 |       0 | Legacy technical and programmatic SEO master list             | Public-web roadmap; separate from dashboard exposure.                                              |
| `roadmap-seo.md`           |   411 |       281 |       0 | Overlapping SEO/programmatic SEO plan                         | Treat as overlapping backlog, not a second 281-item delivery commitment.                           |

## What each roadmap contributes

### Product, design, and migration intent

`roadmap.md` is primarily a directional record. It discusses visual and page-system improvements, a design system, public-page work, content areas, a potential Go migration boundary, and staged execution. Its value is in maintaining a coherent product system while current QUE evolves. It does not establish that any named platform subsystem was delivered or that its legacy implementation is safe to retain.[5]

### Core platform foundation: phases 1–2

`roadmap-core.md` and `roadmap-phase1-core.md` set out service/repository layering, standardized API responses, logging, configuration, caching, session security, validation, documentation, authentication, tenant management, booking, calendar, notifications, webhooks, typed contracts, API versioning, pagination, and rate-limit headers. The latter is a substantially expanded and overlapping list, with P0/P1 sizing and forward-looking Go/PostgreSQL/Redis preparation. These records are valuable because they place tenant isolation and contract discipline before feature expansion. They are not evidence that a present route has those properties.[6] [7]

### Stability, release, and reliability: phases 3–4

`roadmap-stable.md` covers transactions, migrations, indexes and query tuning, caching, validation/error handling, resilience, connections and Redis, queues/events, webhooks, OpenAPI, logging/profiling, tests, CI/CD, deployment, secret handling, backup, monitoring, incident response, blue-green/canary release, and feature flags. These are operational requirements. They should inform the release checklist for custom-form embedding, API expansion, and domain connection, but they should not be exposed as customer features merely because the legacy roadmap names them.[8]

### Compliance and global operations: phases 5–6

`roadmap-compliance.md` and `roadmap-phase5-global.md` cover GDPR/CCPA, WCAG 2.1 AA, OWASP controls, API authentication and rate limiting, consent, retention and erasure, portability, certifications, performance/scaling, high availability and disaster recovery, observability, real-time systems, internationalisation, and global infrastructure. The two files overlap substantially. The right current use is to turn relevant portions into testable, owner-assigned controls for each launch, not to claim compliance or enterprise readiness globally without legal and operational evidence.[9] [10]

### Technical and programmatic SEO

`roadmap-seo-master.md` and `roadmap-seo.md` set out meta/OG/canonical tags, sitemap and robots policy, structured data, Core Web Vitals, mobile ergonomics, URL and redirect discipline, content hierarchy, images, programmatic location/service/industry/comparison pages, dynamic metadata, and content-audit tooling. Their detailed CodeIgniter references are legacy-specific and must not be ported mechanically. The enduring principles—accurate metadata, canonicalization, accessible semantic structure, performant media, and measured search pages—belong to the public-site SEO backlog, not the dashboard capability registry.[11] [12]

## Reconciliation with current QUE capability governance

Current QUE should preserve the legacy roadmap’s **ordering discipline** but replace its unbounded feature lists with a governed capability model. The draft registry requires a lifecycle, authority domain, permission, discovery rule, public-claim state, owner guard, dependencies, and evidence. It explicitly separates the available booking embed from the blocked future form embed.[2]

| Legacy theme                        | Current QUE position                                         | Adopt now                                                                                                                  | Do not infer or copy                                                           |
| ----------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Tenant management and authorization | Presently a first-class route/server concern                 | Route-to-permission registry contract, manager decisions, seeded tenant isolation tests                                    | Legacy PHP roles/controllers as authorization proof                            |
| API versioning and rate limits      | Current `/api/v1` and key lifecycle require release evidence | Versioned API policy, scoped keys, revocation, rate/abuse tests, documentation truth checks                                | Claiming a general SDK/MCP because a roadmap mentions integrations/webhooks    |
| Forms and embeds                    | Booking embed is available; standalone form embed is blocked | Form publication model, opaque IDs, immutable schema version, origin policy, quotas, abuse controls, unpublish/kill switch | Copying booking embed or exposing generic copy code from a submission function |
| Webhooks, queues, and events        | Potential integration infrastructure                         | Contract-first delivery, retries/idempotency, event logs and operational runbook before marketing                          | Marketing “automation” based on background source alone                        |
| Domains and custom branding         | Product-ready only after access governance is clear          | Explicit `dashboard/domains` permission decision, manager test, connection/verification lifecycle                          | Promoting a dashboard route lacking a recorded authorization map entry         |
| Privacy, retention, and compliance  | Operational/legal control area                               | Purpose limitation, retention/erasure design, auditability, DPA/legal review, accessibility release evidence               | Declaring GDPR/CCPA/WCAG/certification compliance from an unchecked roadmap    |
| Observability, DR, releases         | Cross-cutting reliability domain                             | Error budget/alerts, rollback, tested backup/restore, non-production abuse and isolation fixtures                          | Presenting architectural aspirations as completed resilience                   |
| SEO/programmatic content            | Public-web domain                                            | Canonical/metadata/schema/robots/sitemap ownership, search-quality review, real content governance                         | Automated page volume, keyword density targets, or fabricated reviews/content  |

## Safe portfolio priorities

The next sequence should increase trustworthy customer capability rather than merely make more routes visible.

| Priority | Work                                                                                     | Why it comes now                                                                                                   | Completion evidence                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| **P0**   | Implement the typed capability registry and its parity tests against `ROUTE_PERMISSIONS` | Prevents a route becoming discoverable before its guard, lifecycle, and claim are known                            | Unit contract for every dashboard capability; explicit documented exceptions only                                      |
| **P0**   | Resolve `/dashboard/domains` authority, permission, and failure state                    | It is an existing source surface with an identified governance gap                                                 | Permission mapping, manager/non-manager route tests, ownership/audit handling                                          |
| **P0**   | Establish form-embed Gates 0–2                                                           | Creates the protected contract before a public interface makes the current builder appear more complete than it is | Publication identity, immutable version, origin policy, tenant/IP/form limits, redacted events, unpublish kill switch  |
| **P1**   | Deliver form-embed Gates 3–4 as a closed beta                                            | Lets customer UX follow—not precede—security and delivery proof                                                    | Accessible embed/preview, snippet copy/revoke, Inbox/Leads handoff, seeded isolation and abuse tests, rollback runbook |
| **P1**   | Audit developer API documentation and integration claims                                 | The key UI and API route are useful only when documentation is exact                                               | Endpoint contract, scope table, error/rate policy, revocation behavior, release ownership; no unverified SDK/MCP claim |
| **P1**   | Define an operations and recovery test package for public publication systems            | Page/CMS/form/domain capabilities become customer commitments once published                                       | Restore test, incident workflow, audit logs, alert ownership, rollback rehearsal                                       |
| **P2**   | Convert selected SEO principles into current public-site acceptance checks               | Avoids legacy stack assumptions while preserving discovery quality                                                 | Route metadata/schema/canonical/sitemap tests and content-review workflow                                              |

## Explicit non-adoption decisions

The following legacy ideas are not current QUE commitments without separate designs and evidence:

| Do not adopt directly                                               | Reason                                                                                                                           |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Legacy controller, model, helper, view, or CodeIgniter file paths   | They are implementation-specific and incompatible with the current architecture.                                                 |
| Checklist volume as a delivery metric                               | The roadmap documents overlap and contain zero checked items; item count is not customer value or implementation evidence.       |
| “Global,” “enterprise,” “compliant,” or “highly available” branding | These are operational/legal claims requiring current proof, not historical planning language.                                    |
| Programmatic SEO at scale                                           | It needs current quality, duplication, localization, canonical, measurement, and editorial governance—not simply generated URLs. |
| SDK, MCP, generic automation, or public webhook promises            | They require a separately documented developer contract, tenant-safe credential model, lifecycle UX, and test evidence.          |

## Recommended follow-up artefacts

The existing typed capability registry is the starting point, not a parallel document. The next implementation batch should add `src/lib/capability-registry.ts`, a parity test against current route permissions, and an evidence-driven workflow for each lifecycle transition. Custom-form embedding should not leave `blocked` until its Gate 0–4 evidence is attached.

The remaining legacy-roadmap material should be kept as a historical reference under this analysis rather than copied into current TODO items wholesale. Each accepted item should cite the specific current customer outcome and test evidence that justifies it. This maintains continuity with the original system ambitions while keeping the present product truthful and secure.

## References

[1]: https://github.com/devrahmanbd/que "devrahmanbd/que legacy repository"
[2]: ./dashboard-capability-registry-and-form-embed-governance-2026-08-24.md "Current QUE dashboard capability registry and form-embed governance"
[3]: https://github.com/devrahmanbd/que/commit/1c51fe2d "Legacy roadmap introduction commit"
[4]: https://github.com/devrahmanbd/que/blob/main/roadmap-phase1-core.md "Legacy phase 1 core roadmap"
[5]: https://github.com/devrahmanbd/que/blob/main/roadmap.md "Legacy product and migration roadmap"
[6]: https://github.com/devrahmanbd/que/blob/main/roadmap-core.md "Legacy core roadmap"
[7]: https://github.com/devrahmanbd/que/blob/main/roadmap-phase1-core.md "Legacy expanded core roadmap"
[8]: https://github.com/devrahmanbd/que/blob/main/roadmap-stable.md "Legacy stability roadmap"
[9]: https://github.com/devrahmanbd/que/blob/main/roadmap-compliance.md "Legacy compliance roadmap"
[10]: https://github.com/devrahmanbd/que/blob/main/roadmap-phase5-global.md "Legacy global operations roadmap"
[11]: https://github.com/devrahmanbd/que/blob/main/roadmap-seo-master.md "Legacy SEO master roadmap"
[12]: https://github.com/devrahmanbd/que/blob/main/roadmap-seo.md "Legacy SEO roadmap"

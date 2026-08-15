# QUE Repository Markdown Analysis

**Prepared by:** Manus AI
**Scope:** All 27 Markdown files present before this report was created, comprising **4,099 lines**. The corpus includes 26 authored documentation/planning files and one generated Playwright error artifact. This is a documentation analysis only: it does **not** independently validate the running service, infrastructure, source code, credentials, or historical test/audit findings.

> **Executive conclusion:** The repository describes an ambitious multi-tenant booking, CMS, and page-builder SaaS with unusually extensive operational planning. Its central weakness is not a lack of documented intent; it is an unresolved boundary between **planned**, **historically observed**, **remediated**, and **currently verified** states. Security, scale, release readiness, and feature-completeness documents make materially different claims without consistently identifying their environment, commit, verification date, or owner.

## 1. Corpus inventory and purpose

The documentation corpus is broad and covers product strategy, implementation conventions, operational deployment, security assessment, QA, growth, and release controls. The generated test artifact is intentionally separated from authored documentation because it records a single failed run rather than a normative project decision.

| Documentation group | Files reviewed | Primary role in the corpus | Assessment |
|---|---:|---|---|
| Product, architecture, and provenance | `README.md`, `PLAN.md`, `THIRD_PARTY.md`, `.lovable/plan.md` | Define the SaaS vision, stack, upstream relationship, and implementation roadmap. | Strong strategic framing, but feature status is inconsistent across documents. [1] [2] [3] [4] |
| Deployment and operations | `DEPLOYMENT.md`, `GUIDE.md`, `ops/README.md`, `ops/edge/README.md`, `scripts/README.md`, `ops/grafana/dashboards/exporters.md` | Describe self-hosting, dual runtimes, edge TLS, monitoring, scripts, and hardening. | Detailed and actionable, but mixes baseline problems with post-remediation claims. [5] [6] [7] [8] [9] [10] |
| Security and risk analysis | `ATTACK.md`, `ANALYSIS.md`, `IMPROVEMENT.md`, `SCALABILITY.md` | Record offensive, defensive, cross-functional, and scale assessments. | High-value evidence and prioritization; must be versioned to avoid treating historical findings as current. [11] [12] [13] [14] |
| Release, quality, and recovery | `LAUNCH_CHECKLIST.md`, `SHIPPING_CHECKLIST.md`, `MANUAL_QA_CHECKLIST.md`, `BACKUPS.md`, `BUG.md`, `BUGS.md` | Define gates, QA scenarios, recovery procedures, route observations, and defect history. | Good process coverage, but several checklists are aspirational or incomplete. [15] [16] [17] [18] [19] [20] |
| Role-oriented guidance | `docs/DEVELOPER_GUIDE.md`, `docs/SUPER_ADMIN_GUIDE.md`, `docs/MARKETER_GUIDE.md`, `AGENTS.md`, `src/routes/README.md` | Set contributor, operator, marketer, Git-history, and routing conventions. | Clear audience targeting and useful guardrails. [21] [22] [23] [24] [25] |
| Test output | `tests/.artifacts/.../error-context.md` | Records a timeout in an owner sign-in E2E scenario. | Evidence of a failed run, not product documentation or a current product-state assertion. [26] |

## 2. Documented product and technical model

QUE is consistently positioned as a **multi-tenant booking platform** augmented by hosted CMS, visual page-building, embeddable booking, payments, calendar integrations, RBAC, enterprise identity features, feature gates, and observability. The intended market spans booking-oriented businesses such as clinics, consultants, education providers, and service businesses. The platform’s core design principle is a typed block registry shared by SSR, the manual builder, and an AI composer rather than arbitrary runtime component generation. [1] [2]

The primary documented application stack is **TanStack Start / React / Vite / Tailwind** over **Supabase** for Postgres, authentication, storage, and realtime. The deployment documentation then extends this into a dual-target design: a worker-oriented deployment and a Node self-hosted deployment, optionally fronted by an OpenResty edge tier for tenant-domain TLS and Redis-backed allow-listing. [1] [5] [8]

| Architectural layer | Documented responsibility | Main concerns raised elsewhere in the corpus |
|---|---|---|
| Browser and UI | Tenant sites, booking flows, dashboards, CMS/builder, query caching, embeds. | Mobile navigation, accessibility labeling, bundle size, unsafe custom styling, and direct client data access are identified as quality/security risks. [13] [14] |
| Application runtime | TanStack server functions, public routes, authenticated operations, API/webhook/cron handling. | Documentation calls for protected server functions and input validation, while risk reports identify high blast radius around privileged service-role access. [13] [21] |
| Supabase services | Postgres, Auth, Realtime, Storage, PostgREST/Kong, and edge functions. | Historical reports flag public gateway/pooler exposure, configuration drift, rate-limiting failure modes, and edge-function JWT configuration. [11] [12] [13] [14] |
| Edge and operations | TLS, tenant-domain verification, metrics, logging, backups, releases, and rollback. | The intended edge model is fail-closed, but the historical host assessments show why verification against the live host is necessary. [5] [6] [7] [8] |

The architectural documentation has a valuable property: it recognizes that domains, TLS, tenant routing, monitoring, and rollback are first-class SaaS concerns rather than afterthoughts. For example, the edge-tier design describes allowing only verified domains, reconciling the app’s database state with Redis, and keeping only HTTP/HTTPS public. [8] The repository also documents domain verification audits, certificate metrics, scheduled rechecks, and a dedicated TLS sweep. [5]

## 3. What the documentation does well

The corpus is unusually candid about risk. The security assessments do not merely list generic best practices; they trace defects to components, articulate blast radius, and supply ordered remediation. The most consequential themes are repeated across red-team, blue-team, DevOps, and scalability perspectives, which makes the prioritization more credible as documentation even though the current state must still be verified. [11] [12] [13] [14]

The operating procedures are also well considered. Deployment and script documentation describes health-gated releases, backups, restoration, monitoring, environment separation, and role-specific routines. The super-admin, developer, and marketer guides translate broad product goals into practical recurring responsibilities. [5] [9] [21] [22] [23]

Finally, the manual QA document is a useful feature inventory. It makes the intended multi-persona surface visible across visitors, guests, customers, tenant owners, staff, super administrators, embed consumers, API clients, and cross-tenant security tests. Even where the scenarios are not yet proved complete, they provide a concrete acceptance-test backbone. [17]

## 4. Material risks documented in the corpus

The following table records the **documentation-level risk posture**. It does not assert that each item remains live; several later documents claim remediation. The priority arises because the source set either labels the issue critical/high or shows a direct conflict in current-state claims.

| Priority | Documentation evidence | Why it matters | Required interpretation |
|---|---|---|---|
| P0 | Historical security reports describe direct exposure of internal Supabase/Kong/database services, insecure secret-file handling, unauthenticated monitoring, broad CORS, and disabled edge-function JWT verification. [11] [12] [13] | These conditions could permit unauthorized access, configuration bypass, or severe data exposure if still present. | Treat as historical findings until a dated, environment-specific verification is attached to the report. |
| P0 | Rate limiting is described as absent in one assessment and fail-open under database failure in another. Later operations documents state that nginx limits and a fail-closed remediation have been applied. [12] [13] [6] [7] | A fail-open or absent limiter undermines abuse, credential-stuffing, and availability controls exactly under stress. | Reconcile implementation, deployment, and live verification; distinguish edge, Kong, and application limits. |
| P0 | Booking creation and quota enforcement are both documented as vulnerable to time-of-check/time-of-use races. The bug ledger still lists quota enforcement as open. [14] [20] | Concurrent requests can overbook finite capacity or overshoot plan limits, directly affecting revenue and tenant trust. | This is an open application-correctness issue unless the underlying transaction/locking change has been merged and tested. |
| P0 | The documents contain shared seeded test-account credentials, and the generated test artifact reproduces the same test password in a page snapshot. [27] [26] | This is acceptable only for disposable, private environments; accidental publication or environment reuse would create avoidable account risk. | Keep test-only credentials isolated, rotate them outside local fixtures, and exclude generated artifacts from production documentation and public distribution. |
| P1 | The scalability assessment identifies synchronous external side effects, no cache/queue, a small connection pool, local storage, and a single-server topology. [14] | Booking latency and availability can collapse under moderate concurrency; one infrastructure failure can affect the whole platform. | Treat the stated 100k-user target as aspirational pending performance and failure testing. |
| P1 | Backup/recovery documentation exists, but historical analysis says drills and host-level infrastructure recovery were missing. Checklists require a quarterly restore drill, while the super-admin guide lists a monthly restore test. [12] [15] [18] [22] | Backups without tested recovery, retention, and infrastructure-state coverage are insufficient for operational resilience. | Define one RPO/RTO policy and a single owned drill schedule. |
| P1 | The risk reports identify potential XSS/CSP, privileged access, CSRF, RLS/client-query, webhook idempotency, and logging gaps. The bug ledger documents partial fixes in several adjacent areas. [11] [13] [14] [20] | These issues span confidentiality, integrity, and incident-response capability. | Track each finding by code reference, owner, disposition, test evidence, and release version. |
| P2 | Product trust defects include inconsistent pricing, incomplete rebranding, placeholder social proof, and dead or absent marketing routes. [13] [19] [23] | These dilute conversion, brand credibility, and customer expectations even when the core booking workflow works. | Consolidate brand, pricing, social, and route decisions into a release-owned marketing source of truth. |

## 5. Documentation contradictions and drift

The largest operational concern is **state ambiguity**, not simply missing content. Several documents may be describing different environments or points in time, but they do not reliably say so. A reader cannot infer whether a security report reflects a pre-remediation baseline, a currently deployed host, a local self-hosted stack, or a Cloud deployment.

| Topic | Earlier/baseline claim | Later/current-style claim | Analysis and resolution needed |
|---|---|---|---|
| Public service exposure | Pen-test and blue-team reports describe Kong, database/pooler, and related surfaces as publicly reachable. [11] [12] | The operations guide and templates say services are rebound to loopback and only nginx is internet-facing. [6] [7] | Add a `verified_at`, `environment`, `release`, and machine-readable result from the security-verification script. Do not mark historical findings “resolved” solely from a script’s intended behavior. |
| Rate limiting | The security reports describe absent or fail-open controls. [12] [13] | The hardening guide records nginx zones and says the fail-open design is remediated. [6] [13] | Separate application, proxy, and gateway control status. A live negative test should confirm 429 behavior and degraded-database behavior. |
| Recovery strategy | One assessment says there is no adequate backup strategy or DR test schedule. [13] | The repository has snapshot/export guidance, backup scripts, recovery steps, and a quarterly-drill launch requirement. [15] [18] | The documents mix Lovable Cloud and self-hosted operations. Publish separate recovery runbooks with explicit RPO/RTO and evidence of the latest drill. |
| Test maturity | Developer, launch, and README materials describe unit tests, CI, and large E2E coverage. [1] [15] [21] | The shipping gate says there are no unit tests and records 468 pre-existing ESLint errors. [16] | Make the shipping checklist the release truth or update it. Report exact test counts from CI, not unversioned “102+” or “164+” claims. |
| Feature readiness | The QA matrix assumes extensive pages, integrations, billing, SSO, and admin operations. [17] | The route audit records several expected marketing routes as 404, and the third-party status table marks major subsystems as pending. [19] [3] | Classify QA scenarios as `implemented`, `planned`, `blocked`, or `not applicable`; create a customer-facing feature matrix separate from aspiration. |
| Pricing and brand | The product plan proposes free/pro/premium/enterprise gating. [2] | The improvement plan reports divergent price tables and an incomplete Qubickle-to-QUE rebrand. [13] | Select one canonical pricing data source and complete the brand migration before public marketing. |
| Deployment model | README and backup guidance include Lovable/Cloudflare-style workflows, while deployment and operations files document Node/Docker/hosted Supabase. [1] [5] [18] | Both models can be valid, but audience and supported capability are unclear. | Publish an edition matrix: “managed/Lovable” versus “self-hosted,” with supported features, ownership, backup responsibilities, and release paths. |

The documentation should therefore be treated as a **portfolio of proposals and audit records**, rather than a single current runbook. The most important editorial change is to introduce explicit document metadata: owner, environment, code release/commit, status (`draft`, `historical`, `implemented`, `verified`, or `superseded`), last verification date, and successor document.

## 6. Product and QA maturity assessment

The documented product surface is large: tenant-branded public sites, booking, availability, staff, payments, subscriptions, CMS/blog, forms, campaigns, customer accounts, webhooks, calendar sync, embeds, SSO/SCIM, and platform administration. [1] [2] [17] This breadth is a strength in the roadmap but makes blanket readiness claims unsafe without a traceable release matrix.

The manual QA file is best read as an **acceptance inventory**, not proof of completion. Its unchecked boxes span many routes and workflows; the independent route audit found several currently missing or intentionally deferred public pages. [17] [19] The bug ledger provides stronger evidence of realized changes because it records specific issue identifiers, affected areas, and remaining blockers, including a still-open quota race and a pending database permission cleanup. [20]

A pragmatic status model would be:

| Status class | Recommended source of truth | Examples from the corpus |
|---|---|---|
| Implemented and tested | CI report plus linked automated test and release tag | Tenant access hardening or webhook ownership fixes recorded in `BUGS.md`. [20] |
| Implemented but not production-verified | Pull request/commit plus staged test evidence | Domain-adapter and dual-runtime work marked done in `.lovable/plan.md`. [4] |
| Planned or aspirational | `PLAN.md`, product roadmap, or unchecked QA scenario | AI composer, enterprise features, and broad QA coverage. [2] [17] |
| Historical risk | Dated audit/pentest with a remediation ticket | Network exposure, weak defaults, and service configuration findings. [11] [12] [13] |
| Operationally verified | Time-stamped command/test output attached to a release/environment | TLS, port exposure, recovery, rate-limit, and monitoring checks. [5] [6] [7] |

## 7. Scalability and reliability implications

The scalability analysis makes the most technically important reliability argument in the corpus: the booking path is not only a data write; it chains capacity checks, quotas, notifications, webhooks, calendar work, and other remote dependencies. The document reports no transactional isolation, locks, idempotency keys, cache, or queue for this path. [14] The separate issue ledger confirms that quota enforcement still has a concurrent count-then-insert weakness. [20]

This leads to a clear sequencing principle. Before pursuing large-scale infrastructure, the platform must make the booking and payment paths **correct under contention**: atomic booking capacity, transactional plan limits, idempotent payment/webhook handling, bounded timeouts, and asynchronous side effects. Only then do caching, pools, replicas, and multi-instance deployment produce reliable scale instead of faster failure. [14]

| Sequence | Outcome to establish | Supporting documentation |
|---|---|---|
| 1. Correctness | No double booking, no quota overshoot, no duplicate financial ledger effects. | `SCALABILITY.md`, `BUGS.md` [14] [20] |
| 2. Abuse resistance | Limits remain effective during database or downstream failure; sensitive services are not directly exposed. | `ANALYSIS.md`, `IMPROVEMENT.md`, `GUIDE.md` [12] [13] [6] |
| 3. Resilience | Recovery is tested, secrets are managed, logs and alerts enable triage, and deployment rollback covers data migrations. | `BACKUPS.md`, `LAUNCH_CHECKLIST.md`, `GUIDE.md` [18] [15] [6] |
| 4. Throughput | Queues, cache, tuned Postgres, object storage, and replicated app/database tiers. | `SCALABILITY.md`, `DEPLOYMENT.md` [14] [5] |
| 5. Growth | Canonical pricing, real proof points, route hygiene, SEO, and evidence-based experimentation. | `MARKETER_GUIDE.md`, `IMPROVEMENT.md`, `BUG.md` [23] [13] [19] |

## 8. Recommended documentation and execution priorities

The recommended first action is an **evidence reconciliation pass**, not another large planning document. For each critical historical finding, record the target environment, code release, remediation owner, test command, timestamp, result, and exception/risk acceptance. This will resolve whether the operational guides supersede the security reports or merely describe intended remediation.

| Time horizon | Priority | Completion evidence |
|---|---|---|
| First 48 hours | Create a single live-security baseline: external port exposure, gateway access controls, edge JWT enforcement, monitoring authentication, rate-limit behavior, secret-file permissions, and current secret rotation status. | A dated verification artifact linked from the security register; no secret values in Markdown. [6] [7] [11] [12] [13] |
| First 48 hours | Establish a release truth source for test status, lint status, migrations, QA completion, and a rollback-safe data-migration policy. | CI run URL/artifact plus a corrected `SHIPPING_CHECKLIST.md` and release tag. [15] [16] [21] |
| First week | Fix or close the booking/quota concurrency issues and verify payment/webhook idempotency under concurrent tests. | Database migration, focused automated tests, and a load/concurrency test result. [14] [20] |
| First week | Separate managed and self-hosted operating models; include ownership boundaries for release, secrets, backup, monitoring, and restores. | An edition matrix linked from `README.md`, `DEPLOYMENT.md`, and `BACKUPS.md`. [1] [5] [18] |
| First sprint | Introduce a security-and-risk register that links `ATTACK.md`, `ANALYSIS.md`, `IMPROVEMENT.md`, and `BUGS.md` findings to a common ID and disposition. | One source of truth with `open`, `mitigated`, `verified`, `accepted`, and `superseded` states. [11] [12] [13] [20] |
| First sprint | Align the public story: one pricing source, one brand name, real social proof, and an explicit decision for each missing marketing route. | Marketing release checklist and route audit with no unresolved public-facing placeholders. [13] [19] [23] |
| Ongoing | Convert broad QA checklists into automated, tagged acceptance suites and run a scheduled restore/incident drill. | Test coverage map, latest drill record, named operator, and RPO/RTO result. [17] [18] [22] |

## 9. Bottom line

The Markdown corpus demonstrates **strong ambition, sound awareness of SaaS operational concerns, and unusually frank risk analysis**. It is particularly strong in identifying what would be required for a credible multi-tenant, custom-domain, self-hosted booking platform. [1] [5] [8] [14]

However, the documents currently overstate certainty because they use the same tone for plans, historical findings, scripts that intend to make changes, and independently verified production outcomes. The immediate goal should be to make the documentation **auditable**: every critical statement should answer “which environment?”, “which release?”, “when tested?”, and “where is the evidence?” Once that is done, the product team can sequence work rationally around security exposure, transactional booking correctness, recovery, and then growth.

## References

[1]: ./README.md "QUE README"
[2]: ./PLAN.md "QUE SaaS Rebuild Roadmap"
[3]: ./THIRD_PARTY.md "Third-Party Attributions"
[4]: ./.lovable/plan.md "Implementation Plan"
[5]: ./DEPLOYMENT.md "Self-Host & Docker Deployment"
[6]: ./GUIDE.md "Operations & Deployment Guide"
[7]: ./ops/README.md "Ops Templates"
[8]: ./ops/edge/README.md "OpenResty Edge Tier"
[9]: ./scripts/README.md "Operational Scripts Index"
[10]: ./ops/grafana/dashboards/exporters.md "Exporter Dashboards"
[11]: ./ATTACK.md "Penetration Test Report"
[12]: ./ANALYSIS.md "Blue Team / Defense Analysis"
[13]: ./IMPROVEMENT.md "Comprehensive Improvement Plan"
[14]: ./SCALABILITY.md "Scalability Analysis"
[15]: ./LAUNCH_CHECKLIST.md "Production Launch Checklist"
[16]: ./SHIPPING_CHECKLIST.md "Shipping Checklist"
[17]: ./MANUAL_QA_CHECKLIST.md "Manual QA Checklist"
[18]: ./BACKUPS.md "Backups & Disaster Recovery"
[19]: ./BUG.md "404 Audit"
[20]: ./BUGS.md "Known Bugs & Issues"
[21]: ./docs/DEVELOPER_GUIDE.md "Developer Guide"
[22]: ./docs/SUPER_ADMIN_GUIDE.md "Super Admin Guide"
[23]: ./docs/MARKETER_GUIDE.md "Marketer Guide"
[24]: ./AGENTS.md "Repository Collaboration Guidance"
[25]: ./src/routes/README.md "Route Conventions"
[26]: ./tests/.artifacts/results/e2e-auth-owner-can-sign-in-and-reach-dashboard-chromium/error-context.md "Generated Playwright Error Context"
[27]: ./CREDS.md "Seeded Test Credentials"

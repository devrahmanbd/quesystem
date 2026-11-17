# QUE Evidence and Claim Ledger

**Phase:** 0 — Foundation
**Status:** Initial baseline
**Owner:** Product Marketing with Engineering review
**Rule:** A public claim is publishable only when its evidence reference, exposure class, and approval state are complete.

## Evidence statuses

| Status | Definition | Publication treatment |
|---|---|---|
| `verified` | The claim is supported by current code and a passing relevant test or reproducible seeded capture. | Direct copy is allowed. |
| `conditional` | The claim depends on deployment configuration, provider credentials, role, tenant setup, or feature availability. | Copy must name the condition. |
| `contracted` | The behavior is governed by a source-of-truth contract but the page-specific implementation proof is not attached. | Use design-oriented language until proof is attached. |
| `planned` | The behavior is recorded for future work only. | Exclude from current-product copy. |
| `blocked` | The claim is unsupported, misleading, legally sensitive, privacy-sensitive, or contradicted by the product record. | Reject in copy, visuals, metadata, schema, and sales materials. |

## Claim register

| ID | Claim or statement family | Status | Required evidence | Owner | Notes |
|---|---|---|---|---|---|
| C-001 | QUE is the operating system for time-based teams. | `verified` brand positioning | `src/lib/brand.ts`, public narrative contract | Product | Category language, not a certification or market-size claim. |
| C-002 | QUE connects a public booking path with internal operational work. | `verified` with route evidence | Public routes, authenticated dashboard routes, seeded capture | Product + Engineering | Explain the mechanism, not a blanket promise of automation. |
| C-003 | Teams can manage bookings, staff, services, calendars, leads, notifications, and related operations from authenticated surfaces. | `conditional` | Route-level captures and role matrix | Engineering | Availability varies by role, tenant configuration, and provider setup. |
| C-004 | Public tenant pages can be branded. | `verified` route-dependent | Builder, theme, branding, public tenant route capture | Design + Engineering | Avoid “fully custom” unless editor boundaries are documented. |
| C-005 | QUE supports five official themes. | `conditional` | Current theme registry and approved theme names | Design | Names must be verified before appearing in page copy. |
| C-006 | Calendar integrations are supported. | `conditional` | Provider-specific integration tests and credential runbook | Engineering | State exact providers only after Phase 1 confirmation. |
| C-007 | QUE includes SSRF protection for outbound calendar URL handling. | `verified` security control | `src/lib/server-url-policy.ts`, unit/security tests | Security | Technical audience only; do not imply complete security. |
| C-008 | Tenant data is isolated with database-level controls. | `verified` subject to deployment | Supabase RLS policies, cross-tenant and RLS suites | Security + Engineering | Never phrase as invulnerability or compliance certification. |
| C-009 | QUE includes role-aware operational access. | `verified` subject to configured roles | RBAC tests, persona context contracts, shell evidence | Engineering | Describe least-privilege behavior, not a specific legal standard. |
| C-010 | QUE has self-hosted observability guidance. | `conditional` | `SYSTEM.md`, ops manifests, provisioned dashboard evidence | Platform | Name Grafana, Sentry, Prometheus, Loki, Promtail, and Alertmanager only when deployment documentation is current. |
| C-011 | QUE uses release security and E2E gates. | `verified` for covered suites | `.github/workflows/security-pr.yml`, QA reports | Engineering | Test coverage is not a zero-defect guarantee. |
| C-012 | QUE can send reminders or notifications. | `conditional` | Notification route/provider test and delivery runbook | Product + Engineering | Do not promise delivery, timing, or channel without configuration evidence. |
| C-013 | QUE can call customers or appointees by phone. | `blocked` for current product | Future calling project context only | Product | Explicitly future; do not include as current functionality. |
| C-014 | QUE includes internal voice, chat, or conference calling. | `blocked` for current product | No current product evidence | Product | Future readiness is not current capability. |
| C-015 | QUE guarantees booking conversion, revenue uplift, time saved, uptime, or response time. | `blocked` | Approved customer study or contractual SLO | Legal + Product | No numbers without source, cohort, method, and approval. |
| C-016 | QUE is “enterprise-grade,” “secure by default,” or “the best.” | `blocked` unless qualified | Legal and security review | Legal + Security | Replace vague superlatives with specific controls and boundaries. |
| C-017 | Customer logos, testimonials, and outcome metrics are available. | `blocked` until supplied | Written permission and source record | Growth | Never invent social proof. |
| C-018 | Pricing, refund, and commercial guarantees. | `blocked` until approved | Versioned commercial source and legal approval | Product + Legal | The pricing page must consume one approved source. |
| C-019 | QUE guarantees search rankings or lead volume. | `blocked` | None acceptable | SEO + Legal | Explain discoverability practices, never ranking guarantees. |
| C-020 | Public content can be indexed with governed metadata and canonical URLs. | `verified` contract-level | `src/lib/public-seo.ts`, route metadata tests | SEO + Engineering | Indexability remains route-specific. |
| C-021 | QUE includes a native MCP server or a hosted MCP endpoint. | `blocked` for current product | MCP server builds, tests pass, handlers reach API v1, hosted endpoint serves traffic; ledger updated first | Engineering | Implementation exists in `apps/mcp-server` (19-tool registry), unverified and unhosted. No public MCP claim until proof; see `docs/claim-ledger.md` row 10. |

## Page evidence requirements

| Page | Minimum evidence package | Primary claims |
|---|---|---|
| Home | Product walkthrough, public-to-internal flow, three safe UI captures, audience-specific outcomes, CTA path | C-001, C-002, C-003, C-004 |
| Features | Role-based route map, feature matrix, loading/error/empty states, provider boundaries | C-003, C-006, C-009, C-012 |
| Why QUE | Problem decomposition, before/after workflow, verified design principles, no unsupported market claims | C-001, C-002, C-008, C-011 |
| Solutions | At least one supported workflow per solution segment, qualification notes, limitations | C-002, C-003, C-004 |
| Pricing | Approved plan matrix, billing terms, inclusions/exclusions, refund reference, contact route | C-018 |
| Documentation | Deployment architecture, environment boundaries, security controls, operator runbooks | C-006, C-007, C-008, C-010 |
| Resources | Practical guides tied to product behavior, glossary, templates, links to docs | Verified documentation evidence only |
| Blog | Editorial review record, author identity, references, update date, product claims linked to ledger IDs | Claim-level traceability |
| Contact | Consent language, data handling, response expectations, abuse controls | C-012 and privacy boundaries |
| Legal | Approved policy text, version, effective date, jurisdiction and contact details | C-018 and policy source |
| Refund Policy | Approved terms, eligibility, process, exclusions, support route | C-018 |

## Evidence manifest fields

Every visual or proof item must record: `evidence_id`, `claim_ids`, `route`, `persona`, `viewport`, `source_environment`, `seed_revision`, `capture_date`, `exposure_class`, `source_file`, `alt_text`, `privacy_review`, `security_review`, `product_approval`, and `publication_status`.

`exposure_class` must be one of `public-safe`, `internal-only`, `sensitive-redacted`, or `blocked`. Public-safe evidence may be published after approval. Internal-only evidence may inform copy but cannot be embedded. Sensitive-redacted evidence must be re-reviewed after every seed change. Blocked evidence is never a marketing asset.

## Review protocol

The writer submits a claim with one or more ledger IDs. Engineering checks whether the linked implementation and test still exist. Product checks whether the wording describes the actual customer outcome rather than an internal implementation detail. Security checks whether the statement exposes sensitive architecture or overstates protection. Legal reviews regulated, commercial, comparative, privacy, refund, guarantee, and testimonial language. Design checks that the visual does not imply a capability the copy does not support.

A claim with a missing owner, missing evidence, ambiguous status, or stale source is automatically held. A claim does not become verified because it appears in a screenshot, a design file, or an older document. The current repository and approved deployment evidence remain the source of truth.

## Change log

| Date | Change | Reviewer |
|---|---|---|
| 2026-08-17 | Initial claim register and page-level evidence requirements created for Phase 0. | Product + Engineering pending stakeholder sign-off |

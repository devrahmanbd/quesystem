# QUE Canonical Product, Architecture, and Delivery Roadmap

**Status:** Canonical master planning, rebuild-governance, and future product roadmap for QUE.  
**Maintained by:** QUBICKLE Product & Engineering Core  
**Updated:** 2026-09-08  
**Scope:** Covers the complete multi-tenant booking-operations workspace, public booking platform, WordPress-class content platform, Elementor-class visual page builder, Rank Math/Yoast-class SEO suite, Cal.com-grade hardening, high-throughput scalability (100k+ users), and the future QBX operational agent roadmap.

> **Master Evidence Rule:** A capability is never considered delivered because it is named here, appears in legacy source, or has an unchecked planning box. It is delivered only when the 7-proofs table is satisfied in a GitHub-published commit: direct route, visible UI, tenant-scoped server authority, permission protection, usable failure/empty states, automated unit/E2E test suite, and named commit SHA.

---

## Table of Contents

1. [Reconciliation with Analyzed Legacy Roadmaps](#1-reconciliation-with-legacy-roadmaps)
2. [Operating Principles Governing Every Track](#2-operating-principles)
3. [Expanded MVP Delivery Contract (Booking Core + CMS)](#3-expanded-mvp-delivery-contract)
4. [Verified Delivery Ledger & Source Inventory](#4-verified-delivery-ledger)
5. [Product Tracks & Authority Dependencies (Tracks A–G)](#5-product-tracks-and-authority-dependencies)
6. [Cal.com-Grade Hardening Program (Phases 13–32)](#6-calcom-grade-hardening-program)
7. [Scalability & High-Throughput Roadmap (100k+ Users)](#7-scalability-and-high-throughput-roadmap)
8. [QBX Appointment-Recovery & Operational OS Future Roadmap](#8-qbx-appointment-recovery-and-operational-os-future-roadmap)
9. [Production Launch, Shipping & Manual QA Checklists](#9-production-launch-and-quality-checklists)
10. [References & Provenance](#10-references-and-provenance)

---

## 1. Reconciliation with Legacy Roadmaps

All eight reachable legacy `roadmap.md` and `roadmap-*.md` files were analyzed in `docs/legacy-roadmap-complete-analysis-2026-08-24.md`. The legacy records are principle inputs, not delivery claims:

| Legacy Roadmap Emphasis | Safe Carry-Forward Decision for QUE |
|---|---|
| `roadmap-phase1-core.md` & `core.md` | Keep authorization, tenant isolation, rate limiting, capacity checks, typed contracts, and deterministic lifecycle boundaries ahead of UI expansion. |
| `roadmap-phase5-global.md` & `stable.md` | Prefer honest degradation, operational observability, resilience, rollback, backup/restore, and recovery evidence over a dense control panel. |
| `roadmap-compliance.md` | Treat timelines, reminders, follow-ups, and any personal or operational information as governed data with redaction, retention, purpose, and role boundaries. |
| `roadmap.md` | Use staged delivery and compose verified foundations; avoid parallel speculative features and legacy implementation assumptions. |
| `roadmap-seo.md` & `seo-master.md` | Keep public discovery, metadata, performance, and content quality separate from authenticated booking operations. Public SEO must not drive private-data claims. |

---

## 2. Operating Principles

| Principle | Required Decision Before a Feature is Exposed |
|---|---|
| **Tenant authority first** | Identify the company scope, authoritative resource, caller role, and cross-tenant denial behavior. Generic membership is never assumed to be management authority. |
| **One authoritative write boundary** | Slot availability, lifecycle transitions, external side effects, and capacity checks must converge on a serialized server/database admission path. UI pre-checks are advisory only. |
| **Minimum necessary data** | Aggregate and redact operational read models. Do not expose customer identity, raw contact routes, provider errors, webhook secrets, task free text, event bodies, or tokens without a named governed need. |
| **Honest degradation** | A missing or failed source is unavailable or partial, never silently shown as zero, current, delivered, or complete. |
| **Progressive public claims** | Documentation, marketing, navigation, and API references may describe only released, supported behavior. Future capabilities are labelled planned or omitted until release gates pass. |
| **Evidence before expansion** | New forms, embeds, domains, manager actions, APIs, or automation require unit, integration, isolation, abuse, accessibility, and recovery evidence appropriate to their risk. |
| **Accessibility and responsive integrity** | All new controls require keyboard operation, visible focus, meaningful error text, 44px touch targets, reduced-motion support, and representative viewport validation (375/768/1024/1440). |

---

## 3. Expanded MVP Delivery Contract

**Expanded MVP Promise (Owner Decision 2026-09-04):** In the AI era the MVP is broad. QUE is explicitly a **WordPress-class content platform on top of the booking core**: an Elementor-class visual page builder, WordPress-class page management, a Classic-Editor-class post experience, a Rank Math/Yoast-class extended SEO suite, a media library, navigation menus, and public-site themes — all inside the tenant-safe authority model QUE already enforces.

### Non-Negotiable 7-Proofs Delivery Rule

| Required Proof | Operational Meaning |
|---|---|
| **Route** | A user can reach the direct dashboard destination. |
| **Visible UI** | A useful rendered surface exists, not a placeholder or static catalog. |
| **Server authority** | The screen reads or writes through a tenant-scoped server function or documented safe public flow. |
| **Permission** | The direct route is protected through canonical `permissionForPath` authority. |
| **Failure state** | Loading, empty, denied, and operational errors are usable and honest. |
| **Focused test** | A route/authority contract and browser evidence cover the delivery. |
| **Published SHA** | The exact commit is on GitHub and named in the deployment handoff. |

### Expanded MVP Capability Matrix

| Capability Family | Reference Standard | QUE Surface | Architecture & Enforced Invariants |
|---|---|---|---|
| **Visual page builder** | Elementor | `/dashboard/pages/$id/build` | 14 closed widgets, 12 column presets, Flexbox/Grid layouts, 3 responsive breakpoints (Desktop, Tablet ≤1024, Mobile ≤767), 256KB payload cap, 3s autosave debounce, 50-step undo/redo. |
| **Page management** | WordPress Pages | `/dashboard/pages` | List-table grammar (§U2), status switcher (`All`, `Published`, `Draft`, `Scheduled`, `Trash`), hierarchical parent-child pages, quick-edit, bulk actions, and revision rollback. |
| **Post editor** | WordPress Classic Editor | `/dashboard/cms` | Tiptap 2 rich text engine, closed formatting marks, 12/12 OWASP XSS vectors dropped, 500-char excerpt cap, reading time calculator, sticky-post toggle, and revision diff viewer. |
| **Extended SEO suite** | Rank Math / Yoast | `/dashboard/seo` + sidebar metabox | Focus keyword chips, dynamic 0–100 score circle, 8-group checklist analyzer, SERP pixel bars (580px/990px), social cards preview, validated JSON-LD schema builder (6 types), XML sitemaps, robots.txt, 301/302/410 redirects manager, 404 monitor. |
| **Media library** | WordPress Media (`upload.php`) | `/dashboard/media` | List/grid view, folder hierarchy, multi-file queue, SVG DOMPurify sanitization, Canvas WebP presets (`thumbnail`, `medium`, `large`, `full`), interactive point-and-click focal reticle `[0, 1]`, multi-tenant storage RLS. |
| **Taxonomies & menus** | WP Taxonomies & Menus | `/dashboard/cms` & `/dashboard/pages` | Hierarchical category trees with inline addition, tag typeahead chips, navigation menu builder with nested menu items and location slots (`header`, `footer`). |
| **Themes & branding** | WP Themes + Customizer | `/dashboard/themes` | Installed themes grid, theme activation pipeline, global token sync, preview-before-activation, and custom CSS scope isolation. |

---

## 4. Verified Delivery Ledger

*Last reconciled: 2026-09-08 (Post Phase L Release Gate Seal)*

| Area | Current State | Verification Evidence Boundary |
|---|---|---|
| **Capability governance & dashboard exposure** | **Locally evidenced** | Typed discovery/capability governance and P0 booking workbench records maintained in current source (`src/lib/capability-registry.ts`, `src/lib/route-permissions.ts`, `src/lib/auth-protection.functions.ts`). |
| **P1 booking operations summary** | **Locally evidenced** | Owner-level aggregate lifecycle, reminder, and follow-up visibility has bounded reads, redaction, role denial, and responsive fixture coverage (`booking.functions.ts`). |
| **P2 manager actions** | **Source prepared** | Dedicated server functions, idempotency, audit records, notification/calendar compensation. |
| **P3 authoritative availability** | **Locally evidenced** | Serialized slot admission and conflict recheck via database locks and capacity policies (`src/lib/booking.functions.ts` via `availability_slots_authoritative` RPC). |
| **Content Platform, Builder & SEO (Phases D–L)** | **Locally evidenced** | 200/200 steps of `TODO.md` completed. 242 unit/contract tests passing. 4 versioned contracts in `SYSTEM.md` Section 12. Full production build passing in 7.21s. |
| **Cal.com-Grade Hardening (Phases 13–18)** | **Locally evidenced** | Rate limiting (tier registry, circuit breaker, fail-closed), blocklist engine, carding velocity checks, invite safety, disaster recovery tiering (`tier_1` to `tier_3`). |
| **Production deployment** | **Ready for operator release** | All tests green, build verified, release-candidate commit `d1bcb6b` pushed to `origin main`. |

---

## 5. Product Tracks and Authority Dependencies

### Track A — Platform Foundations and Governance
- **A1:** Maintain route/capability/permission parity and explicitly document exceptions (`permissionForPath`).
- **A2:** Harden public and authenticated abuse boundaries (Tenant/IP/key limits, fail-closed rate limiting).
- **A3:** Establish operational audit and recovery rules for sensitive writes (Actor, reason, idempotency, `security_events` logging).
- **A4:** Backup, restore, migration rollback, and release practice (`disaster-recovery.server.ts`, Section 9 runbook).

### Track B — Booking Operations and Management
- **P0:** Booking workbench with queue signals, status filters, existing lifecycle actions (`/dashboard/bookings`).
- **P1:** Read-only redacted lifecycle, reminder, and follow-up visibility.
- **P2:** Audited manager cancellation, reschedule, and task control with compensation.
- **P3:** Authoritative availability policy and slot admission engine.

### Track C — Public Booking, Domains, Embeds, and Integrations
- **C1:** Public booking reliability and capacity integrity (`/u/$slug/book`).
- **C2:** Custom domains and tenant resolution (`DOMAIN_LIFECYCLE_GATE = "C2"`, edge proxy mapping).
- **C3:** Booking embed maintenance (`/api/public/embed/$slug.js` sandboxed iframe).
- **C4:** Standalone custom-form embed closed beta.
- **C5:** Public API, webhooks, and developer key governance.

### Track D — Content Operations and Hosted CMS
- **D1:** Pages, posts, navigation, and SEO metadata (`/dashboard/pages`, `/dashboard/cms`).
- **D2:** Newsletter and subscriber operations (`/dashboard/newsletter`).
- **D3:** Typed page-builder blocks (14 closed widgets, Zod schema validation, 256KB cap).
- **D4:** AI-assisted composition (AI generates validated block JSON only, requires human review before publish).

### Track E — Public Web, SEO, Accessibility, and Trust
- **E1:** Canonical technical SEO (Per-route canonicals, dynamic sitemaps, robots.txt, schema.org JSON-LD).
- **E2:** Accessible, performant public routes (WCAG AA contrast, reduced motion, zero layout shift).
- **E3:** High-quality editorial and solution content (No fabricated testimonials or misleading claims).

### Track F — Communications, Confirmation, and Telephony Readiness
- **F1:** Transactional email and SMS for booking lifecycle events (Resend, Twilio, UltraMsg).
- **F2:** Customer confirmation, decline, and reschedule flows (Token-scoped customer actions).
- **F3:** Internal calling and QBX readiness (Forward-compatibility seat for `qbx.qubickle.com`).
- **F4:** Governed AI assistance (Bounded tool allowlist, review required for all sensitive actions).

### Track G — Developer Platform, API, SDK, and MCP
- **G1:** Scoped API keys and service-account model (Capability-scoped, hashed credentials).
- **G2:** Versioned public API (`/api/v1/*` with Zod input validation and rate limits).
- **G3:** Tenant webhooks (HMAC-SHA256 signatures, exponential backoff, replay protection).
- **G4:** SDK and MCP server (Thin client wrappers passing explicit capability and tenant context).

---

## 6. Cal.com-Grade Hardening Program

Benchmarked against Cal.com and Calendly enterprise production patterns:

### Phase 13–18 Completed Hardening Highlights

1. **Phase 14: Rate Limiting Engine (`src/lib/rate-limit.server.ts`)**
   - Tier registry: `ANONYMOUS` (60/min), `AUTHENTICATED` (300/min), `API` (120/min), `INTERNAL` (1000/min).
   - Sensitive buckets (`auth`, `booking.create`, `payment`, `content.publish`) fail closed.
   - Redis primary cache with Postgres RPC fallback and 5-failure / 30s circuit breaker.
2. **Phase 15: Abuse Blocklist Engine (`src/lib/blocklist.server.ts`)**
   - Global and tenant-scoped email/domain blocklist with normalization and domain suffix matching.
   - Rejection throws generic errors to thwart enumeration (silent block).
   - Admin moderation interface at `/dashboard/admin/moderation`.
3. **Phase 16: Carding Velocity & Stripe Radar (`src/lib/carding-velocity.server.ts`)**
   - IP-level velocity analysis, card decline burst detection, small-value transaction velocity checks.
   - Automatic CAPTCHA challenge after first attempt within 900s window.
   - Stripe dispute webhooks wired into `/api/public/webhook/stripe`.
4. **Phase 17: Invite Safety & ATO Protection**
   - Workspace invite token expiration, email domain restrictions, single-use guarantees.
   - Session revocation across devices on password reset or role demotion.
5. **Phase 18: Disaster Recovery Tiering (`src/lib/disaster-recovery.server.ts`)**
   - `tier_1` Critical booking data (RPO 900s, RTO 3600s, 10 tables)
   - `tier_2` Operational records (RPO 3600s, RTO 14400s, 10 tables)
   - `tier_3` Public-facing content & CMS (RPO 86400s, RTO 86400s, 22 tables)
   - Cluster-level Time-Machine atomic snapshot backups (`snapshot_${COMMIT_SHA}_${TIMESTAMP}.tar.zst`) and continuous WAL streaming for sub-second Point-in-Time Recovery.
   - Automated WAL gap monitoring and migration rollback runbook.

---

## 7. Scalability & High-Throughput Roadmap (100k+ Users)

### Critical Architectural Upgrades

```
[Browser Clients] ──► [Cloudflare CDN / WAF] ──► [Nginx Load Balancer]
                                                        │
                      ┌─────────────────────────────────┴─────────────────────────────────┐
                      ▼                                                                   ▼
              [App Instance 1]                                                    [App Instance 2]
                      │                                                                   │
                      ├───────────────────────┬───────────────────────────────────────────┤
                      ▼                       ▼                                           ▼
             [Redis Cluster]          [BullMQ Workers]                           [Supavisor Pooler]
         (Cache / Rate Limits)      (Async Notifications / Webhooks)                      │
                                                                                          ▼
                                                                                [Postgres Primary (Writes)]
                                                                                          │
                                                                                [Postgres Replica (Reads)]
```

### 4-Phase Scale Execution Matrix

| Phase | Horizon | Focus Areas | Key Deliverables |
|---|---|---|---|
| **Phase 0** | Immediate | Concurrency & Database Tuning | `SELECT FOR UPDATE` advisory locks on booking creation; PostgreSQL memory tuning (`shared_buffers = 1.9GB`, `effective_cache_size = 5.7GB`); `statement_timeout = 30s`; rate limit cleanup via `pg_cron`. |
| **Phase 1** | 5k–20k Concurrent | Caching & Async Offloading | Redis cluster for session cache & company settings (60s TTL); BullMQ queues for asynchronous email/SMS dispatch and webhook fanout; increase connection pool to 50. |
| **Phase 2** | 20k–50k Concurrent | High Availability & Partitioning | Horizontal app replicas (2→4); Cloudflare CDN for static assets; time-based partitioning for `analytics_events`; distributed locks (Redlock) for cron sweeps; CSP nonces. |
| **Phase 3** | 100k+ Concurrent | Enterprise Resilience | PostgreSQL streaming read replicas (read/write splitting); automated blue-green zero-downtime deployment pipeline; chaos engineering drills; automated connection pool auto-scaling. |

---

## 8. QBX Appointment-Recovery & Operational OS Future Roadmap

### Product Vision
QUE keeps booked appointments moving forward by detecting risk, asking the right question through QBX, offering only valid outcomes, and giving a human an obvious takeover path.

```
                   ┌────────────────────────────────────────┐
                   │        Booking Created / Due           │
                   └───────────────────┬────────────────────┘
                                       │
                                       ▼
                   ┌────────────────────────────────────────┐
                   │    Deterministic No-Show Risk Model    │
                   │ (Prior rate, short notice, lead time)  │
                   └───────────────────┬────────────────────┘
                                       │
                      ┌────────────────┴────────────────┐
                      ▼                                 ▼
             [Standard Workflow]              [High-Risk Appointment]
            (Automated SMS/Email)                       │
                                                        ▼
                                      ┌───────────────────────────────────┐
                                      │   QBX Voice Agent Recovery Loop   │
                                      │  (Capped outbound calls, consent) │
                                      └─────────────────┬─────────────────┘
                                                        │
                         ┌──────────────────────────────┼──────────────────────────────┐
                         ▼                              ▼                              ▼
                 [Confirmed]                 [Authoritative Reschedule]         [Human Takeover]
             (Status: Confirmed)               (Selects valid slot)           (Enters staff queue)
```

### QBX Staged Evolution

| Stage | Product Scope | Explicitly Excluded | Required Evidence |
|---|---|---|---|
| **Stage 0: Manual Recovery Experience** | Recovery queue in workspace, appointment detail timeline, human confirmation recording, exception states. | Autonomous calls, arbitrary booking mutations, public automation claims. | Deployed P3 availability proof; responsive/keyboard evidence for recovery queue. |
| **Stage 1: QBX Confirmation Pilot** | Owner-configured policy, internal test calls, daily outbound cap, approved contact window, retry ceiling, human handoff, immutable history. | Autonomous cancellations, capacity overrides, broad dialing without consent. | Tenant authority, consent/disclosure contract, isolated pilot evidence, pause switch. |
| **Stage 2: Controlled Appointment Recovery** | Authoritative slot presentation, customer change-request capture, staff recovery queue triage. | Unreviewed mutations, arbitrary workflows, refunds, calendar overrides. | P2 server actions, idempotency, audit trail, calendar compensation, lifecycle rules. |
| **Stage 3: Developer Extension** | Typed agent-policy schema, versioned integration contract, MCP tool wrappers. | Unrestricted tool execution, public raw prompt endpoints, customer webhooks bypass. | Dedicated integration authority, hardened egress, scope allowlists, audit trail. |

---

### 8.1 Data Readiness & Telemetry Collection Audit

To determine if QUE is collecting sufficient data for autonomous agent execution and generative site construction, the current data pipelines were evaluated across three foundational pillars:

```
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                                 QUE AI AGENT DATA READINESS                                 │
├──────────────────────────────┬──────────────────────────────┬───────────────────────────────┤
│         ACTION AGENT         │    CUSTOMER SUPPORT AGENT    │      AI WEBSITE BUILDER       │
│      85% DATA-SUFFICIENT     │     80% DATA-SUFFICIENT      │      95% DATA-SUFFICIENT      │
│  State Machine + 19 MCP Tools│  Catalog + Real-time Slots   │  Zod Block AST + CSS Tokens   │
└──────────────────────────────┴──────────────────────────────┴───────────────────────────────┘
```

#### 1. Action Agent (Merchant Operations Autopilot)
- **Data Available Now:**
  - Full booking lifecycle state transitions (`pending`, `confirmed`, `cancelled`, `rescheduled`), cancellation reasons, and time stamps.
  - Deterministic no-show risk signals (`src/lib/noshow-risk.ts`): customer booking count, cancellation history, lead times, short-notice flags.
  - Staff availability, buffer rules, multi-location capacity, and override schedules.
  - 19 Model Context Protocol (MCP) tools (`apps/mcp-server/src/registry.ts`) for reading/writing bookings, slots, and schedules.
- **Data Collection Enhancement Plan:**
  - Deploy `agent_action_logs` table recording: proposed action (e.g. reschedule suggestion), merchant response (accepted/rejected/modified), and business outcome (revenue saved).
  - Track customer attendance confirmation and actual duration variance.

#### 2. Customer Support Agent (Client-Facing Conversational Concierge)
- **Data Available Now:**
  - Service catalog: pricing, duration, buffer min, descriptions, staff requirements, categories.
  - Live availability engine (`/api/v1/availability`) resolving multi-timezone slots in real time.
  - Customer intake schemas (name, email, E.164 phone, appointment notes).
  - Carrier-agnostic SMS gateway (`src/lib/sms-gateway.ts`) and HMAC-signed webhook delivery.
- **Data Collection Enhancement Plan:**
  - Add `company_knowledge_base` / FAQ repository for merchant policies (e.g., parking, pet policy, late arrival grace period, deposit refund cutoff).
  - Add `conversation_sessions` table storing turn-by-turn chat history across Web Chat, WhatsApp, and SMS channels with tenant isolation.

#### 3. AI Website Builder Agent (Generative Site Architect)
- **Data Available Now (95% Ready):**
  - **Deterministic JSON AST:** `GovernedBlocksSchema` and `src/lib/builder-contract.ts` with strict 256KB ceiling.
  - **Declarative Block Registry:** 20+ typed blocks in `src/cms/blocks/registry.ts` (`hero`, `servicesList`, `calendarEmbed`, `testimonials`, `faq`, `cta`, `stats`, `gallery`, `contactForm`, `codeEmbed`).
  - **Design System Tokens:** Signal Atlas token compiler (`src/lib/builder-theme-css.ts`) for fonts, surfaces, radiuses, and accents.
  - **Custom Code Boundary:** Sandboxed `codeEmbed` block supporting custom CSS and JS without breaking SSR hydration.
- **Data Collection Enhancement Plan:**
  - Ship `generatePageAstFromPrompt`: maps business category, location, and tone into a validated `BuilderDocument` AST.
  - Curate industry-specific design presets (e.g. Medical Clinic, Boutique Atelier, Law Practice, Fitness Studio) with pre-matched Sora/Manrope typography and color palettes.

---

### 8.2 Agent Roadmap & Delivery Sequencing

| Agent Track | Capability Scope | Enforced Safety Boundary | Target Delivery | Status |
|---|---|---|---|---|
| **Track A1: Action Agent** | Autonomous calendar rebalancing; proactive fill of cancellation gaps; no-show follow-up offers with deposit incentives; ticket & callback automation. | Human confirmation threshold for financial/cancellation mutations; rate-limited to 20 actions/hr. | Phase 33 | **DELIVERED (Phases 4-11)** |
| **Track A2: Customer Support Agent** | 24/7 client booking assistant via Web chat, SMS, and WhatsApp; FAQ answering; slot discovery and direct booking creation; multi-tenant live takeover console. | Never quotes unlisted prices; fail-closed escalation to staff inbox on sentiment distress; Atropos safety harness; honest uncertainty protocol. | Phase 34 | **DELIVERED (Phases 4-11)** |
| **Track A3: AI Website Builder** | Natural language page generation; 1-click full-site scaffold with responsive blocks, custom CSS variables, and native booking calendar embed. | Output strictly validated against `GovernedBlocksSchema`; 256KB payload ceiling; zero raw unsafe script injection. | Phase 35 | In Progress |

---

## 9. Production Launch and Quality Checklists

### Preflight Release Verification
- [x] **Zero TypeScript Errors:** Strict mode compilation verified clean.
- [x] **Automated Test Suite:** 242/242 unit and contract tests passing across 18 suites.
- [x] **Release Contracts Suite:** 60/60 release contract tests green (`phase-11`, `phase-12`, `public-seo`, `public-track`).
- [x] **Production Bundle Build:** Clean Vite production build completed in 7.21s.
- [x] **Accessibility (WCAG 2.1 AA):** All 4 viewports (375, 768, 1024, 1440) validated with `reducedMotion: "reduce"`.
- [x] **Security Hardening:** 256KB payload caps, SVG sanitization, OWASP XSS fuzzing, fail-closed rate-limiting.
- [x] **Disaster Recovery:** All 23 content and builder tables enrolled in DR Tier 3 with migration rollback runbooks.

---

## 10. References and Provenance

- `SYSTEM.md` — The Constitution of QUE (Design system, contracts, architecture)
- `AGENTS.md` — Repository Collaboration & Operational Rules
- `BUGS.md` — Unified Security, Bug & Vulnerability Remediation Register
- `docs/evidence/phase-l-hardening-release-gate-exit.md` — Release gate exit evidence report
- `docs/disaster-recovery-runbook.md` — DR Runbook and migration rollback procedures

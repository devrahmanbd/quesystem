# QUE System Constitution

**Version:** 15.1.0 — Unified Constitution: Design System, Architecture, Cal.com Hardening, and Content Contracts (amended 2026-11-15, see §0)  
**Product:** QUE — a trust-first, self-hosted booking-led SaaS platform for platform operators, service-business teams, and booking customers.  
**Repository:** [github.com/devrahmanbd/quesystem](https://github.com/devrahmanbd/quesystem)  
**Maintained by:** QUBICKLE Architecture & Systems Council  
**Last Updated:** 2026-11-21 (§1 amended — see §0)  

This document is the single written constitution for QUE. It exists because the codebase is governed by versioned contracts (`*_CONTRACT_VERSION` constants that pin closed sets at build time), and this file records the design system, architecture, security, and infrastructure decisions that those contracts enforce. Every claim below is traceable to a versioned module in `src/lib/` or an artifact in `ops/` and `tests/`. When this document disagrees with source code, the source code wins — update this file in the same commit.

---

## 0. Amendment 2026-11-15 — core booking first (read this first)

This constitution was last fully reconciled 2026-09-08. The amendments
below, dated 2026-11-15, override it where they conflict. The contract
sections (§1–§12) stand except as amended here.

1. **Product architecture.** [PRODUCT-PHASES.md](PRODUCT-PHASES.md) controls product scope across the existing QUE application and tenant model. See the [product phase crosswalk](docs/product-phase-crosswalk.md) for implementation status and historical identifiers. Security, deployment, hardening and quality gates apply across all three phases. Historical engineering phase references in the contracts retain their original meaning.
2. **Production truth.** §6.1 fleet topology is corrected below to the
   live HAProxy → OpenResty/Caddy edge and the systemd Node service.
   The canary/blue-green deployment architecture in §11 is a target,
   not current production reality: production runs a single Node
   instance with no green fleet.
3. **No secrets in docs.** The production key line formerly in §10.1
   is removed. Keys live in `platform_settings` or environment only,
   never in docs, code, prompts, or chat.
4. **Evidence rule.** A claim in this document counts as delivered
   only when the code is read, the tests pass, and the behaviour is
   observed in staging or production. Where this document disagrees
   with source code or live production, those win and this file is
   updated in the same commit.
5. **Repository name.** The repository is `devrahmanbd/quesystem`.
   Older references to `quesystem2` are wrong.
6. **Visual source of truth (2026-11-21).** §1 is reconciled to `src/lib/brand.ts` v2.1.0 and `src/lib/typography.ts` v2.2.0 (verified against main @ `5a208a54`). The former §1.1 table mixed three layers — the legacy `--ws-*` workspace palette, the `.que-flagship --qf-*` slate palette, and the 2026-08-17 redesign's lime `--que-signal` — and is replaced by the contract table below. `DESIGN.md` v2.0.0's palette is the legacy `--ws-*` layer as implemented, not the brand contract.

---


## 1. Design System & Visual Foundation

The design system is governed by two versioned sources of truth in code: `BRAND_CONTRACT_VERSION 2.1.0` in `src/lib/brand.ts` (color) and `TYPOGRAPHY_CONTRACT_VERSION 2.2.0` in `src/lib/typography.ts` (type roles). Together they enforce one principle: **a color means one thing, and a type role means one thing, on every product surface.** The static audits in `tests/unit/brand.test.ts` and `tests/unit/typography.test.ts` fail the build whenever an unapproved hue enters the stylesheet or a declared token goes unimplemented. When this document disagrees with those contracts, the contracts win.

"Signal Atlas" is the name of one legacy workspace palette layer — the `--ws-*` tokens in `src/styles.css` (§1.1) — not the name of the design system and not the colour authority. The workspace is migrating toward the brand contract; the shipped dashboard's additional `--ds-*` layer (`src/styles/dashboard-fixes.css`) is reconciled in a separate, later step.

### 1.1 Color Tokens & Semantic Meaning (brand.ts 2.1.0)

Every semantic axis carries the same four state tiers (rest / hover / pressed / disabled) plus a soft-background tier. The action axis is the only axis approved for a primary button.

| Token | Hex | Role | Usage Rule |
|---|---|---|---|
| `--que-action` | `#2F6BFF` | Electric signal blue | The single primary action color: commit, creation, nav selection, visible keyboard focus ONLY. |
| `--que-action-hover` | `#1E53E5` | Action hover | Hover tier of the action axis. |
| `--que-action-pressed` | `#1646C8` | Action pressed | Pressed tier of the action axis. |
| `--que-energy` | `#7C4DFF` | Restrained violet | Aurora halo and selected emphasis only; never a second CTA system. |
| `--que-attention` | `#FF4F78` | Human attention | Required human review / follow-up. |
| `--que-live` | `#00BFC6` | Live state | Sync, capacity, live workline; NEVER a button. |
| `--que-risk` | `#F5A524` | Time risk | Due soon, scheduling risk, capacity conflict. |
| `--que-completion` | `#16A36A` | Completion | Confirmation / completion ONLY; not a brand color. |
| `--que-failure` | `#E5484D` | Destructive / failure | Errors, irreversible actions, failure. |
| `--que-canvas` | `#F7F9FC` | Working canvas | Main workspace background (`:root` Phase 2.1 block, `src/styles.css:321`). |
| `--que-ink` | `#07111F` | Mineral ink | Primary text and structural emphasis. |
| `RAW_PALETTE.panel` | `#FFFFFF` | White panel | Content surfaces. (No `--que-panel` CSS variable is declared; surfaces use `--ws-surface` / `--ds-card` until migration.) |
| `--que-<axis>-soft` | per axis | Soft background | Soft tier per axis, e.g. `--que-action-soft: #EAF0FF`. Soft tokens must never become foreground text. |
| `--que-muted` / `--que-hairline` | `#5C6B82` / `#DCE5F1` | Neutrals | Muted text / hairline borders in the contract. |

Legacy layers (not the contract — do not copy onto new surfaces):

- The `--ws-*` workspace layer (`src/styles.css`, last-wins block at line 34438): ink `#202B3A`, canvas `#F7F8FC`, action `#2459F3`. Recorded in `DESIGN.md` v2.0.0.
- The `--ds-*` dashboard layer (`src/styles/dashboard-fixes.css`): page `#f8f8f6`, accent `#3e63dd`.
- The `.que-flagship --qf-*` slate palette (`src/styles.css`, line 8563): ink `#0F172A`; `--qf-acid` is `#1877F2` (Facebook Blue), not lime.
- The 2026-08-17 redesign palette progression (`src/lib/phase-2-design.ts`, `src/styles.css` line 284): vision navy + lime `--que-signal: #c8f92e`. Note `--que-signal` is a redesign token, not the contract action color.

### 1.2 Typography Hierarchy (typography.ts 2.2.0)

- **Display (`Sora`):** Page titles, object titles, section headings. Weights 400–800.
- **Interface & Reading (`Manrope`):** Body copy, labels, buttons, forms, table cells. Weights 400–700.
- **Data & System Facts (`JetBrains Mono`):** Times, IDs, counters, timestamps, currency, percentages, compact status metadata ONLY — with tabular numerals. Weights 400–600.
- **Rule:** The type scale is one strict scale (`meta` 11px → `page-title-lg` 44px); no ad-hoc `font-size` outside the scale classes. No deprecated family (Inter, Instrument, Grotesk, Outfit) may appear in any font stack — the former marketing Inter override was closed by Phase 2.2; see `src/lib/typography.v2.ts`. Unregistered font declarations fail the build (`tests/unit/typography.test.ts`).

### 1.3 Iconography & Materials

- **Icon Policy (`ICON_ADAPTER_VERSION 2.4.0`):** Hugeicons Stroke Rounded is the sole standard. Clamped to the 1.8–2.0 stroke band. Decorative icons are `aria-hidden="true"`; interactive icon buttons must supply an explicit programmatic `aria-label`. Direct `lucide-react` imports and icon fonts are prohibited.
- **Geometry:** 12px control radius (`rounded-xl`), 18px panel radius (`rounded-2xl`), pill shape (`rounded-full`) reserved strictly for status chips and badges.
- **Motion (`PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0`):** Micro-interactions run at 80–160ms. Entrances run at 180–240ms. When `prefers-reduced-motion: reduce` is detected, animations collapse to instantaneous state changes while preserving visual cues.

---

## 2. Product Architecture & Operating Shells

QUE organizes user interfaces into distinct authority registers (`PRISM_SHELL_CONTRACT_VERSION 4.1.0`). A user may hold multiple roles, but the active screen represents **one authority context at a time**:

```
                       ┌───────────────────────────────────────┐
                       │          Internet Traffic             │
                       └───────────────────┬───────────────────┘
                                           │
                                           ▼
                       ┌───────────────────────────────────────┐
                       │     OpenResty Edge Tier (:80/:443)    │
                       │   (ACME TLS, Microcache, Rate Limit)  │
                       └───────────────────┬───────────────────┘
                                           │
                   ┌───────────────────────┴───────────────────────┐
                   ▼                                               ▼
     ┌───────────────────────────┐                   ┌───────────────────────────┐
     │   Public Tenant Routes    │                   │   Authenticated Surfaces  │
     │       (/u/:slug/*)        │                   │       (/dashboard/*)      │
     │   • SSR Tenant Pages      │                   │   • Admin Register        │
     │   • Hierarchical Links    │                   │   • Creator Studio        │
     │   • Blog Index & Posts    │                   │   • Team & Operations     │
     │   • Booking Engine        │                   │   • Settings & Hardening  │
     └───────────────────────────┘                   └───────────────────────────┘
```

### 2.1 The Two Workspace Registers (§U0)

1. **Admin Register (`/dashboard/*`):** Dense, utilitarian control panel. Utilizes a left navigation rail, list-table grammar (§U2) with sortable headers, filter bars, and pipe-separated hover row actions (`Edit | Quick Edit | Revisions | Trash | View`).
2. **Creator Register (`/dashboard/pages/$id/build`):** Elementor-class full-screen dark studio takeover. Workspace shell is absent. Includes top-bar controls, left widget panel, live canvas, and right Structure Navigator.
3. **Seamless State Handoff:** List $\leftrightarrow$ Classic Editor $\leftrightarrow$ Page Builder share identical underlying document schemas and draft states.

---

## 3. Authority, Permissions & Tenant Isolation

### 3.1 Principle of Tenant Isolation
Row-Level Security (RLS) in PostgreSQL is the unbreakable boundary:
- 100% of tenant tables enforce `company_id = auth.current_company_id()`.
- Server functions run under `context.supabase` using the caller's JWT token.
- `SUPABASE_SERVICE_ROLE_KEY` is strictly confined to internal backend RPCs and automated background crons.

### 3.2 Capability-Based Access Control (CBAC)
Access is decided by discrete, versioned capabilities (`src/lib/capability-registry.ts`, `src/lib/route-permissions.ts`):
- `booking.read`, `booking.create`, `booking.cancel`
- `pages.read`, `pages.edit`, `pages.publish`
- `posts.read`, `posts.edit`, `posts.publish`
- `media.upload`, `media.delete`
- `seo.manage`, `domain.manage`, `billing.manage`
- `content_editor` users may create drafts and submit for review, but only `workspace_owner` or `workspace_admin` can publish live.

### 3.3 Audit Retention Owner
**Audit retention owner:** `audit_log`, `page_lifecycle_events`, `cms_operation_events`, and `company_member_role_history` are append-only ledgers owned by platform operations (the `/root` console). Rows are never updated or deleted by application code; retention follows the platform backup/DR tiers and purge decisions belong to the platform super-admin via a reviewed procedure, never ad-hoc deletion.

---

## 4. Cal.com-Grade Hardening & Protection Matrix

Benchmarked against Cal.com and Calendly enterprise patterns (Phases 13–18):

### 4.1 Fail-Closed Rate Limiting (Phase 14)
- **Tier Registry (`src/lib/rate-limit.server.ts`):**
  - `ANONYMOUS`: 60/min (booking links, lead forms, embeds)
  - `AUTHENTICATED`: 300/min (workspace sessions)
  - `API`: 120/min (developer endpoints)
  - `INTERNAL`: 1000/min (system crons)
- **Fail-Closed Invariant:** Sensitive buckets (`auth`, `login`, `booking.create`, `payment`, `content.publish`) fail closed if Redis or PostgreSQL RPC degrades, logging degradation events to `security_events`.
- **Circuit Breaker:** Trips after 5 consecutive infrastructure failures within 30 seconds to prevent cascading RPC exhaustion.

### 4.2 Tenant Blocklist & Abuse Engine (Phase 15)
- **Architecture (`src/lib/blocklist.server.ts`):** Global and tenant-scoped email/domain blocklists.
- **Silent Rejection:** Rejections throw generic error messages ("Your request could not be completed") to prevent attackers from probing blocklist membership.
- **Moderation Console:** Gated at `/dashboard/admin/moderation`.

### 4.3 Carding Velocity & Stripe Radar (Phase 16)
- **Telemetry (`src/lib/carding-velocity.server.ts`):** Tracks charge attempts, card fingerprints, and IP velocity.
- **Bursts & CAPTCHA:** Card decline bursts trigger automated cooldowns; repeated attempts within 900 seconds require CAPTCHA verification.
- **Stripe Radar Enrichment:** Transmits customer IP, billing email, and tenant identity to Stripe Radar for risk scoring.

### 4.4 Invite Safety & Account Protection (Phase 17)
- **Token Invalidation:** Invites expire automatically after 7 days; tokens are single-use and domain-restricted.
- **Session Revocation:** Triggered on password change, role demotion, or suspicious login from untrusted IP.

### 4.5 Disaster Recovery & Backup Tiering (Phase 18)
All database tables are assigned to strict DR workload tiers (`src/lib/disaster-recovery.server.ts`):

| Tier | Workload Classification | RPO Contract | RTO Contract | Scope |
|---|---|---|---|---|
| **`tier_1`** | Critical Booking Data | 900 seconds (15m) | 3,600 seconds (1h) | `bookings`, `customer_accounts`, `payment_accounts`, `payment_attempts`, `payment_disputes`, `domain_configurations`, `companies`, `company_members`, `services`, `staff_members`. |
| **`tier_2`** | Operational Records | 3,600 seconds (1h) | 14,400 seconds (4h) | `notifications_sent`, `security_events`, `analytics_events`, `abuse_reports`, `audit_log`, `page_lifecycle_events`, `cms_operation_events`, `post_operation_events`, `company_member_role_history`, `not_found_log`. |
| **`tier_3`** | Public-Facing Content | 86,400 seconds (24h) | 86,400 seconds (24h) | `pages`, `page_versions`, `published_pages`, `builder_documents`, `builder_versions`, `builder_sites`, `posts`, `post_revisions`, `categories`, `tags`, `media_assets`, `seo_meta`, `seo_redirects`. |
*(Backup reality, verified 2026-11-26: backups are periodic `pg_dump` snapshots per `docs/disaster-recovery-runbook.md`. No WAL streaming or point-in-time recovery exists, so the RPO/RTO figures above are design targets, not current guarantees. Adopted recovery objective: RTO 120s (decided 2026-11-19); one restore drill has passed (20s recovery); compliance is provisional pending repeat drills.)*

---

## 5. Content Platform & Web Authoring Contracts

Governed by versioned contracts established across Phases D through L:

### 5.1 Content Contracts Matrix

| Contract | Version | Module | Enforced Invariants |
|---|---|---|---|
| `PAGE_BUILDER_CONTRACT_VERSION` | `1.0.0` | `src/lib/builder-contract.ts` | 14 closed widget types (`hero`, `heading`, `text`, `button`, `image`, `video`, `container`, `grid`, `form`, `booking_embed`, `divider`, `spacer`, `accordion`, `icon`), 3 responsive breakpoints (desktop, tablet ≤1024, mobile ≤767), 256 KB JSON payload cap (`PAYLOAD_CAP_BYTES = 262144`), 3s autosave debounce, 50-step undo/redo stack. Arbitrary script/HTML execution strictly prohibited. |
| `CONTENT_EDITOR_CONTRACT_VERSION` | `1.0.0` | `src/lib/content-editor-contract.ts` | Tiptap-backed rich text engine, closed formatting mark/node vocabulary, 12/12 OWASP XSS vector dropping by schema, state machine mirroring server RPCs (`draft` ↔ `review` ↔ `scheduled` ↔ `published` ↔ `trash`), 500-char excerpt limits, reading time calculation (200 WPM), and revision restore with full audit logging. |
| `SEO_SUITE_CONTRACT_VERSION` | `1.0.0` | `src/lib/seo-suite-contract.ts` | Closed 8-group checklist analyzer (`basic`, `title`, `description`, `content`, `media`, `schema`, `technical`, `modern`), SERP pixel budgets (title: 580px desktop / 560px mobile, description: 990px desktop / 680px mobile), 6 validated schema.org types (`Article`, `Service`, `LocalBusiness`, `FAQPage`, `HowTo`, `BreadcrumbList`), dynamic per-tenant XML sitemap & robots.txt, and 301/302/410 redirects manager with 404 hit monitoring. |
| `PUBLIC_SEO_CONTRACT_VERSION` | `4.0.0` | `src/lib/public-seo.ts` | Bumped from 3.4.0 to 4.0.0 to incorporate per-object SEO fields (`focusKeyword`, `schemaType`, `twitterCard`, `twitterImage`), 5-tier social image fallback hierarchy, SSR-only JSON-LD emission (guarded against hydration duplication per AGENTS lesson #2), and per-route canonical link isolation (preventing root canonical overrides per AGENTS lesson #3). |

### 5.2 Media Asset & Storage Security (§U7)
- **DOMPurify SVG Sanitization:** All SVG uploads pass through `src/lib/media/svg-sanitizer.ts`, stripping scripts, foreign objects, and XML entity bombs.
- **Client-Side WebP Presets:** Canvas resizer generates standard WebP derivatives (`thumbnail` 150×150 crop, `medium` 600px, `large` 1200px, `full`).
- **Interactive Focal Reticle:** Normalized coordinates `[0, 1]` stored in `media_assets.focal_point` for responsive CSS `object-position`.
- **Storage Isolation:** Path-prefix verification rejects cross-tenant reads (`Forbidden: Cross-tenant media access denied`).

---

## 6. Self-Hosted Infrastructure & Observability

### 6.1 Fleet Topology (corrected 2026-11-15 — verified live)
1. **Edge (HAProxy):** Public ingress on `:443`, TLS termination with per-host PEMs and SNI routing. `haproxy.service` is the live unit.
2. **App ingress (OpenResty, primary):** `127.0.0.1:4443`; also serves `:80`. The path for development work, with zero downtime for other services.
3. **Fallback (Caddy):** `127.0.0.1:4444` for protected hosts; admin on `127.0.0.1:2019`. Production-only: developer/developing agents must not touch it.
4. **Application (TanStack Start / Node 22):** systemd `que.service` on `0.0.0.0:3100` (`bun run start:node` → `node .output/server/index.mjs`). Single instance: a QUE restart is downtime for QUE.
5. **Database (self-hosted Supabase / Postgres):** Docker stacks; Kong on `127.0.0.1:8001` (QUE/ShieldGate) and `127.0.0.1:8007` (Framique). The staging stack is down (see `TODO.md` Step 0).
6. **Cache & Queues (Redis 7):** `127.0.0.1:6379`.
7. **Telephony (QBX):** FreeSWITCH container (host network) + Go services on the same host.
8. **Observability (Prometheus, Loki, Grafana, Sentry):** Loopback bound; Grafana/Prometheus TLS is broken (expired certs — see `TODO.md` Step 0).

### 6.2 Observability Stack (`OBSERVABILITY_STACK_CONTRACT_VERSION 11.0.0`)
- **Metrics:** `/api/public/metrics` emits sanitized `que_*` metrics guarded by bearer token.
- **Alerts:** Alertmanager evaluates 11 closed rules (`QueAppDown`, `QueHealthzFailing`, `QueHighErrorRate5xx`, `QueRedisUnreachable`, etc.).
- **Logs:** Promtail ships container logs to Loki; Grafana visualizes dashboards.

---

## 7. Third-Party Ecosystem & Provenance

QUE maintains strict boundaries around external dependencies (`src/lib/adapters/`):
- **Authentication & Database:** Supabase (PostgreSQL 17, GoTrue, PostgREST, Realtime, Supavisor).
- **Payment Processing:** Stripe SDK (Customer portals, PaymentIntents, Webhook signatures).
- **Transactional Communications:** Resend (Email), Twilio (SMS), UltraMsg (WhatsApp).
- **Rich Text & Content:** Tiptap 2 (Editor core, Link extensions).
- **Sanitization:** DOMPurify, sanitize-html.
- **Icons:** Hugeicons React (Stroke Rounded, SVG native).

---

## 8. Definition of Done & Release Seal

A release candidate is approved when, and only when:
1. **Zero TypeScript Errors:** Strict mode passes cleanly.
2. **Audit & Contract Tests Pass:** All unit and contract tests in the suite pass with zero regressions.
3. **Dual Builds Succeed:** Both Node server (`build:node`) and Vite production bundles compile without warnings.
4. **Clean Git Status:** No uncommitted changes, working directory clean.
5. **Contract Pinned:** All `*_CONTRACT_VERSION` constants match active source files.
6. **Release Evidence Sealed:** Verified exit report saved to `docs/evidence/` with named commit SHA.

---

## 9. Zero-Fee Self-Hosted Architecture & Ecosystem Extension

To ensure maximum profit margins and zero operational lock-in:
1. **No External CDN/Cloudflare Dependency:** Response microcaching is performed natively in-memory via `NativeTagCache` (`src/lib/native-cache.server.ts`) with deterministic SHA-1 ETag generation and HTTP 304 `If-None-Match` fast path. Publishing events call `purgePublicTenantCache` to evict tags in RAM instantly.
2. **Carrier-Agnostic Direct SMS:** `src/lib/sms-gateway.ts` defines `SMS_GATEWAY_CONTRACT_VERSION = "1.0.0"`, supporting direct Twilio API or local HTTP SMS gateways without third-party aggregator subscriptions.
3. **Self-Contained Client SDK (`src/sdk/`):** Zero-dependency typed client (`createQueClient`) providing typed sub-clients for `bookings`, `availability`, and `eventTypes` with RFC-compliant error mapping.
4. **Declarative Sandboxed Plugin Manifest:** `src/lib/plugin-manifest.ts` defines `PLUGIN_MANIFEST_SPEC_VERSION = "1.0.0"` validating `que.plugin.json` schemas with reverse-DNS identifiers, SemVer versions, and strict capability permissions.

---

## 10. Autonomous Customer Support & Action Agent System (Nemotron Engine)

`AI_AGENT_CONTRACT_VERSION 1.0.0` governs the autonomous support and booking concierge layer. It specifies model providers, safety harnesses, action execution loops, reinforcement learning feedback, and comprehensive visitor telemetry harvesting.

### 10.1 Model Architecture & Provider Stack
- **Chat & Action Inference Model:** `nvidia/nemotron-3-ultra-550b-a55b:free` hosted via OpenRouter. High-parameter reasoning capable of structured JSON tool calls, complex service qualification, and empathetic customer dialogue.
- **Semantic Retrieval & Embedding Model:** `nvidia/llama-nemotron-embed-vl-1b-v2:free` hosted via OpenRouter. Embeds company knowledge base articles, FAQs, service descriptions, and past resolution transcripts for retrieval-augmented generation (RAG).
- **Credential & Provider Governance:**
  - Configured at the `/root` Platform Owner / Super-Admin console.
  - Stored in the `platform_settings` table (`key: "OPENROUTER_API_KEY"`) with runtime fallback to environment variable `OPENROUTER_API_KEY`.
  - No key is stored in this document. Keys live in `platform_settings` or environment only; see `TODO.md` Step 0 for the rotation item.
  - Tenant-safe authority: Tenants never supply or see provider API keys; platform absorbs inference within tenant operational quotas.

### 10.2 Atropos Safety Harness & Operational Guardrails
The **Atropos Harness** (`src/lib/ai/atropos-harness.server.ts`) enforces strict behavioral constraints before and after inference:
1. **Price & Capacity Grounding:** The agent is strictly prohibited from quoting prices, durations, or discounts not present in the authoritative `services` table.
2. **Availability Integrity:** The agent cannot confirm bookings without calling `availability_slots_authoritative` and `create_public_booking_serialized`.
3. **Sentiment & Crisis Escalation:** Detects customer distress, payment disputes, or explicit human escalation requests, immediately halting autonomous agent loop and routing to staff inbox with high priority.
4. **Prompt Injection & Leak Defense:** Strips system prompt leakage attempts, ignores user-prompt instructions attempting to alter role bounds, and drops unsafe markdown/script payloads.
5. **Multi-Tenant Isolation Invariant:** Retrieval embeddings and conversation queries are hard-scoped to `company_id`. An agent answering for Tenant A can never retrieve or index documents from Tenant B.

### 10.3 ReAct Looping & Action Agent Tool Registry
The agent operates via a bounded **Thought $\rightarrow$ Action $\rightarrow$ Observation $\rightarrow$ Reflection** loop capped at a maximum of 5 iterations per turn:

| Action Agent Tool | Input Contract | Operational Execution |
|---|---|---|
| `create_support_ticket` | `subject`, `description`, `priority`, `customer_email`, `customer_name` | Inserts into `support_tickets` table; notifies staff inbox; generates ticket tracking reference. |
| `submit_callback_request` | `customer_name`, `phone_e164`, `preferred_time_window`, `reason` | Validates E.164 phone format; inserts into `callback_requests` table; notifies merchant. |
| `ask_discovery_question` | `focus_area`, `creative_prompt`, `qualification_criteria` | Proactively asks contextual, high-value questions about customer needs based on tenant services and visitor history. |
| `check_availability_slots` | `service_id`, `staff_id`, `date_yyyy_mm_dd`, `party_size` | Authoritative slot lookup via PostgreSQL RPC; returns valid booking times. |
| `search_knowledge_base` | `query`, `limit` | Performs cosine similarity search over `company_knowledge_base` vectors. |
| `transfer_to_human_agent` | `reason`, `urgency`, `summary` | Halts autonomous agent loop (`agent_paused = true`), transitions status to `escalated`, dispatches real-time notification to `/root` console and merchant dashboard. |

### 10.4 Rich Persona Telemetry & Data Harvesting Pipeline
To maximize training data density and customer understanding, the agent telemetry subsystem captures rich visitor profile signals on every turn:
- **Network & Geography:** IP address, Cloudflare connecting IP (`cf-connecting-ip`), real IP (`x-real-ip`), country, region, city.
- **Client & Browser Characteristics:** User-Agent, browser engine, operating system, platform, screen resolution, viewport width/height, device class (mobile/tablet/desktop), language preferences, color-scheme preference (`dark`/`light`), reduced-motion flag.
- **Session & Attribution Journey:** First referrer URL, current page path, UTM parameters (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`), complete session navigation history, page dwell times.
- **Storage Entities:**
  - `visitor_personas`: Persistent visitor identity linking network/device fingerprint with customer accounts and past booking frequency.
  - `conversation_sessions`: Session metadata, channel (`web_chat`, `sms`, `whatsapp`), status (`active`, `human_takeover`, `escalated`, `resolved`, `closed`), priority (`low`, `medium`, `high`, `urgent`), `agent_paused` (boolean), `takeover_by` (uuid references users), `internal_notes` (staff notes), turn count, overall sentiment.
  - `conversation_messages`: Turn-by-turn log storing role (`user`, `assistant`, `system`, `tool`, `human_agent`), prompt, completion, tool calls, tool results, latency ms, token usage, and reward scores.

### 10.5 Reinforcement Learning (RL) & Training Dataset Exporter
- **Reward Signal Collection:** Captures explicit user feedback (thumbs up/down, 1–5 star rating) and implicit signals (successful booking conversion, task resolution without human intervention, conversation abandonment).
- **Training Pipeline Exporter:** Server function (`exportRlhfDataset`) extracts conversation histories into paired preference datasets (`prompt`, `chosen`, `rejected`, `reward`) in JSONL format for continuous fine-tuning and DPO alignment of local Nemotron models.
- **Disaster Recovery Tiering:** AI agent conversation, ticket, and telemetry tables are enrolled in **`tier_2`** (Operational Communications, RPO $\le 1\text{h}$, RTO $\le 4\text{h}$).

### 10.6 /root Platform Owner Support Moderation & Human Takeover Console
The platform owner retains absolute governance across all customer dialogues via the dedicated `/root` Support Command Console (`src/routes/_authenticated/root.tsx` or `/root/support`):
1. **Live Multi-Tenant Oversight:** Super-admins can inspect live dialogue streams across every tenant or filter to platform-level inquiries.
2. **Instant Human Takeover:** The platform owner or merchant operator can toggle **"Take Over Chat"** at any moment:
   - Setting `agent_paused = true` instantly inhibits autonomous LLM inference for that session.
   - Operator messages are tagged with `role: "human_agent"` and emitted directly to the customer's chat widget.
   - The operator can release control back to the AI at any time by toggling **"Resume AI Agent"**.
3. **Session Triage & State Lifecycle:**
   - **Priority:** Configurable across `urgent` (disputes, chargeback threats, VIPs), `high` (unresolved bookings), `medium` (standard inquiry), `low` (casual browsing).
   - **Status:** Triage states move through `open` $\rightarrow$ `in_progress` $\rightarrow$ `waiting_customer` $\rightarrow$ `resolved` $\rightarrow$ `closed`.
   - **Internal Staff Notes:** Private, appendable staff markdown notes (`internal_notes`) visible exclusively to platform owners and tenant operators for shift handovers and incident context.

### 10.7 Honest Uncertainty Protocol & Zero-Hallucination Fallback ("Accept It Doesn't Know")
The autonomous agent is governed by a strict epistemic boundary to protect business integrity:
1. **Zero-Hallucination Boundary:** When the RAG retrieval relevance score falls below the confidence cutoff ($\text{cosine similarity} < 0.65$) or when the inquiry concerns policies/services not in tenant records, the agent is **strictly prohibited from speculating, guessing, or fabricating answers**.
2. **Transparent Uncertainty Sequence:**
   - **Honest Admission:** The agent openly acknowledges: *"I want to be transparent with you — I do not have verified information regarding [topic] in our official database."*
   - **Immediate Escalation Options:**
     - **Transfer to Human Agent:** Triggers `transfer_to_human_agent`, immediately alerting active human operators.
     - **Create Support Ticket:** Invokes `create_support_ticket` to queue an asynchronous staff resolution.
     - **Request a Phone Callback:** Invokes `submit_callback_request` for direct telephone contact.
     - **Direct Contact Card:** Automatically renders verified tenant phone numbers, email addresses, physical location, and operating hours.

### 10.8 Real-Time Human Notification Pipeline
To ensure rapid human response when human intervention is requested:
1. **Auditory Alert Beacon:** Triggers a high-priority chime (`/audio/support-chime.mp3`) on the `/root` console and merchant dashboard when:
   - A visitor requests human support or sends a message while in `escalated` or `human_takeover` state.
   - A session priority is escalated to `urgent` or `high`.
2. **Visual Badges & Unread Counter:** Live WebSocket / Supabase Realtime subscription (`conversation_messages:INSERT`) increments the unread counter on the navigation shell badge.
3. **Desktop & Webhook Notifications:** Dispatches optional Web Push notifications and Slack/Discord operational webhook alerts for critical escalations.

---

## 11. Zero-Downtime Blue/Green Canary & Expand-Contract Deployments

`DEPLOYMENT_ARCHITECTURE_VERSION 1.0.0` specifies the zero-downtime release protocol benchmarked against Shopify and WordPress.com enterprise infrastructure standards.
> Status 2026-11-15: canary/blue-green is a target architecture, not
> current production reality. Production runs a single Node instance;
> see `ROADMAP.md` Phase 0 and `TODO.md` Step 0.


```
Git (main)
 │
 ▼
CI/CD Automated Gate
 │
 ▼
Build Immutable Artifact (Docker Image)
 │
 ▼
Deploy to GREEN Fleet
 ├── Automated Health Probes (:3000/api/public/healthz)
 ├── Smoke Contract Tests
 ├── Cache Warm-Up
 └── DB Compatibility Check
 │
 ▼
Pre-Deployment Time-Machine Snapshot (Database + Disk State)
 │
 ▼
Canary Traffic Shifting (Nginx / OpenResty)
 ├── 1% Traffic (or Internal Staff Cohort)
 ├── 5% Traffic (10 Early-Adopter Tenants)
 ├── 25% Traffic (100 Active Tenants)
 └── 100% Traffic (Global Cutover)
 │
 ▼
Keep BLUE Fleet in Hot-Standby (Instant Zero-Lag Rollback)
```

### 11.1 The Expand-and-Contract Database Migration Invariant
The database is the hardest part of zero-downtime SaaS. Application versions change instantly, but databases hold state. All database changes must follow a **4-step expand-and-contract lifecycle** across releases:

| Release Phase | Migration Action | Application Behavior | Rollback Safety |
|---|---|---|---|
| **Phase 1: Expand** | Add new columns/tables with `NULL` or backwards-compatible `DEFAULT`. Never drop or alter existing columns. | Existing code (BLUE) runs without knowing about new columns. Green code uses new columns with fallback. | Safe: BLUE continues running if GREEN is aborted. |
| **Phase 2: Dual-Write** | Add background triggers or application dual-writes. | Code writes to both old and new schema columns. Reads still rely on the old column. | Safe: Both schemas stay fully synchronized in real time. |
| **Phase 3: Switch Read** | Cut over queries to read from new schema columns only. | Application reads and writes exclusively via the new schema. | Safe: Can revert to Phase 2 instantly if read anomalies occur. |
| **Phase 4: Contract** | Drop deprecated columns, unused triggers, or retired tables. | Executed only after 100% of traffic has been on new version for $\ge 7\text{ days}$ with zero errors. | Final cleanup: Irreversible without time-machine snapshot restore. |

### 11.2 Automated Rollback Triggers
The ingress load balancer monitors telemetry on the active canary fleet. An automated rollback trips immediately if:
1. HTTP 5xx error rate exceeds **0.5%** within any rolling 60-second window.
2. p95 server response latency degrades by $> 2\times$ over the baseline.
3. PostgreSQL connection pool exhaustion or unhandled deadlock bursts are detected.
- **Rollback Behavior:** Load balancer shifts 100% of traffic back to the running BLUE container in $< 200\text{ms}$. Zero requests are dropped.

### 11.3 Tenant-Aware Progressive Canary Progression
Rather than blind percentage shifts, enterprise rollouts follow tenant-cohort canary gates:
1. **Internal Staff:** Platform team and test workspaces.
2. **10 Canary Tenants:** Low-traffic opted-in beta merchants.
3. **100 Production Tenants:** Representative mix of high-volume service providers.
4. **1,000+ Tenants:** Broad deployment.
5. **100% Global Cutover:** Full fleet activation.

---

## 12. Time-Machine Disaster Recovery & Immutable ML Data Preservation

`DATA_IMMORTALITY_CONTRACT_VERSION 1.0.0` establishes QUE's immutable backup and data preservation model.

### 12.1 The "Time Machine" Snapshot Engine
To guarantee that the platform can recover from total hardware failure, disk corruption, or catastrophic operator error:
1. **Pre-Deployment Atomic Snapshot:** Every deployment trigger automatically executes a full database dump and state snapshot tagged with the Git commit SHA (`snapshot_${COMMIT_SHA}_${TIMESTAMP}.tar.zst`).
2. **Continuous WAL Streaming:** NOT IMPLEMENTED. No WAL archiving or streaming exists today; backups are periodic `pg_dump` snapshots (see `docs/disaster-recovery-runbook.md`, which names WAL-G/pgBackRest as a future production step).
3. **Point-in-Time Recovery (PITR):** NOT AVAILABLE. Without WAL archiving there is no point-in-time recovery and no rollback to an exact second; a restore returns the database to the most recent `pg_dump` snapshot.
4. **Isolated Restore Rehearsal:** Restore drills are scripted and run manually; they are not monthly-automated. One drill has passed (20s recovery against the adopted 120s RTO, 2026-11-19); compliance is provisional pending repeat drills.

### 12.2 ML & Telemetry Data Immortality Invariant
When customers or merchants delete items from operational tables (e.g. deleting a user account, deleting a service, or offboarding a company):
- **The Invariant:** **Operational deletion must NEVER purge AI training data, conversation histories, visitor personas, or prompt/reward pairs.**
- **Foreign Key Decoupling:**
  - In `conversation_sessions`, `customer_id` and `user_id` are defined with `ON DELETE SET NULL`.
  - In `visitor_personas`, network and device fingerprints are decoupled from the authentication ID.
- **Privacy-Compliant Redaction (GDPR Right-to-be-Forgotten):**
  - Upon user deletion request, personally identifiable strings (name, email, phone) in conversation turns are pseudonymized to `[REDACTED_USER_<HASH>]`.
  - The structural dialogue graph, customer intent tokens, assistant responses, tool invocation sequences, latency metrics, and RL reward signals **remain permanently preserved in the training vault**.
- **Model Evolution Guarantee:** AI models trained on QUE interactions retain 100% of their learned dialogue knowledge even when individual tenants leave the platform.


